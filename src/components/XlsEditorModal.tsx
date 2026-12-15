import React, { useEffect, useMemo, useRef, useState } from "react";
import * as XLSX from "xlsx";
import {
  AlertTriangle,
  Check,
  Download,
  FileSpreadsheet,
  Lock,
  Plus,
  RefreshCw,
  Save,
  ShieldCheck,
  Unlock,
  X,
} from "lucide-react";
import type { TranslationBundle } from "../i18n";
import type { FieldReport } from "../types";
import {
  createPmajayCollectorWorkbook,
  evaluateCell,
  exportWorkbookModelToBinary,
  loadWorkbookForEditing,
  type EditableWorkbookModel,
} from "../utils/xlsSheetEditor";
import {
  detectSheetColumns,
  type CellAccessRule,
  type SavedXlsTemplate,
} from "../utils/xlsTemplates";

interface XlsEditorModalProps {
  template: SavedXlsTemplate;
  reports: FieldReport[];
  t: TranslationBundle;
  onSave: (updated: SavedXlsTemplate) => Promise<void>;
  onClose: () => void;
  onNotify: (msg: string) => void;
}

export const XlsEditorModal: React.FC<XlsEditorModalProps> = ({
  template,
  reports,
  t,
  onSave,
  onClose,
  onNotify,
}) => {
  const baseBinaryRef = useRef<ArrayBuffer>(template.binary);
  const [name, setName] = useState(template.name);
  const [model, setModel] = useState<EditableWorkbookModel>(() =>
    loadWorkbookForEditing(template.binary)
  );
  const [cellRules, setCellRules] = useState<
    Record<string, Record<string, CellAccessRule>>
  >(() => template.cellRules ?? {});
  const [strictRequiredLock, setStrictRequiredLock] = useState<boolean>(
    Boolean(template.strictRequiredLock)
  );
  const [allowFormulaEdit, setAllowFormulaEdit] = useState(false);

  const [activeSheet, setActiveSheet] = useState<string>(() =>
    model.sheetOrder.includes(template.targetSheet)
      ? template.targetSheet
      : model.sheetOrder[0] || "Sheet1"
  );
  const [selectedCell, setSelectedCell] = useState<{ r: number; c: number }>({
    r: 0,
    c: 0,
  });
  const [editingInline, setEditingInline] = useState(false);
  const [inlineDraft, setInlineDraft] = useState("");
  const [lockNotice, setLockNotice] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);

  const inlineInputRef = useRef<HTMLInputElement | null>(null);
  const gridContainerRef = useRef<HTMLDivElement | null>(null);
  const lockTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (editingInline && inlineInputRef.current) {
      inlineInputRef.current.focus();
    }
  }, [editingInline]);

  useEffect(() => {
    return () => {
      if (lockTimerRef.current) {
        window.clearTimeout(lockTimerRef.current);
      }
    };
  }, []);

  const flashLockedNotice = () => {
    setLockNotice(t.editorLockedNotice);
    if (lockTimerRef.current) {
      window.clearTimeout(lockTimerRef.current);
    }
    lockTimerRef.current = window.setTimeout(() => {
      setLockNotice(null);
    }, 2200);
  };

  const currentGrid = model.sheets[activeSheet];
  const mergeLayout = useMemo(() => {
    const origins = new Map<string, { rowSpan: number; colSpan: number }>();
    const covered = new Set<string>();
    const merges = currentGrid?.merges ?? [];
    for (const m of merges) {
      const r1 = Math.min(m.s.r, m.e.r);
      const r2 = Math.max(m.s.r, m.e.r);
      const c1 = Math.min(m.s.c, m.e.c);
      const c2 = Math.max(m.s.c, m.e.c);
      origins.set(`${r1}:${c1}`, {
        rowSpan: r2 - r1 + 1,
        colSpan: c2 - c1 + 1,
      });
      for (let rr = r1; rr <= r2; rr++) {
        for (let cc = c1; cc <= c2; cc++) {
          if (rr !== r1 || cc !== c1) {
            covered.add(`${rr}:${cc}`);
          }
        }
      }
    }
    return { origins, covered };
  }, [currentGrid]);

  const selectedKey = `${selectedCell.r}:${selectedCell.c}`;
  const selectedCellRaw = currentGrid?.cells[selectedKey]?.raw ?? "";
  const selectedAddr = XLSX.utils.encode_cell(selectedCell);

  const getCellAccess = (
    sheetName: string,
    r: number,
    c: number
  ): {
    isFormula: boolean;
    rule: CellAccessRule | undefined;
    isLocked: boolean;
    lockReason: "formula" | "manual" | "strict" | null;
    isRequired: boolean;
  } => {
    const raw = model.sheets[sheetName]?.cells[`${r}:${c}`]?.raw ?? "";
    const trimmed = raw.trim();
    const isFormula = trimmed.startsWith("=") && trimmed.length > 1;
    const rule = cellRules[sheetName]?.[`${r}:${c}`];

    if (isFormula && !allowFormulaEdit) {
      return {
        isFormula: true,
        rule,
        isLocked: true,
        lockReason: "formula",
        isRequired: false,
      };
    }

    if (rule === "locked") {
      return {
        isFormula,
        rule,
        isLocked: true,
        lockReason: "manual",
        isRequired: false,
      };
    }

    const isRequired = !isFormula && rule === "required";
    if (strictRequiredLock && !isRequired) {
      return {
        isFormula,
        rule,
        isLocked: true,
        lockReason: "strict",
        isRequired: false,
      };
    }

    return {
      isFormula,
      rule,
      isLocked: false,
      lockReason: null,
      isRequired,
    };
  };

  const selectedAccess = getCellAccess(
    activeSheet,
    selectedCell.r,
    selectedCell.c
  );

  const selectedEval = useMemo(
    () => evaluateCell(model, activeSheet, selectedCell.r, selectedCell.c),
    [model, activeSheet, selectedCell.r, selectedCell.c]
  );

  const liveFormulaCount = useMemo(() => {
    let count = 0;
    for (const sheetName of model.sheetOrder) {
      const sheet = model.sheets[sheetName];
      if (!sheet) continue;
      for (const cell of Object.values(sheet.cells)) {
        const trimmed = cell.raw.trim();
        if (trimmed.startsWith("=") && trimmed.length > 1) {
          count += 1;
        }
      }
    }
    return count;
  }, [model]);

  const missingRequiredCount = useMemo(() => {
    let missing = 0;
    for (const sheetName of model.sheetOrder) {
      const rules = cellRules[sheetName];
      const sheet = model.sheets[sheetName];
      if (!rules || !sheet) continue;
      for (const [key, rule] of Object.entries(rules)) {
        if (rule !== "required") continue;
        const raw = sheet.cells[key]?.raw ?? "";
        if (raw.trim() === "") {
          missing += 1;
        }
      }
    }
    return missing;
  }, [cellRules, model]);

  const setCellRawValue = (r: number, c: number, newRaw: string) => {
    const access = getCellAccess(activeSheet, r, c);
    if (access.isLocked) {
      flashLockedNotice();
      return;
    }

    setDirty(true);
    setModel((prev) => {
      const sheet = prev.sheets[activeSheet];
      if (!sheet) return prev;
      const key = `${r}:${c}`;
      const existing = sheet.cells[key];
      const nextCells = { ...sheet.cells };
      if (newRaw === "" && !existing?.numFmt && !existing?.style) {
        delete nextCells[key];
      } else {
        nextCells[key] = {
          ...existing,
          raw: newRaw,
        };
      }
      return {
        ...prev,
        sheets: {
          ...prev.sheets,
          [activeSheet]: {
            ...sheet,
            cells: nextCells,
          },
        },
      };
    });
  };

  const setSelectedCellRule = (targetRule: CellAccessRule | null) => {
    if (selectedAccess.isFormula && !allowFormulaEdit) {
      flashLockedNotice();
      return;
    }

    setDirty(true);
    setCellRules((prev) => {
      const sheetMap = { ...(prev[activeSheet] ?? {}) };
      if (!targetRule || sheetMap[selectedKey] === targetRule) {
        delete sheetMap[selectedKey];
      } else {
        sheetMap[selectedKey] = targetRule;
      }
      return {
        ...prev,
        [activeSheet]: sheetMap,
      };
    });
  };

  const commitInlineEdit = () => {
    if (!editingInline) return;
    setCellRawValue(selectedCell.r, selectedCell.c, inlineDraft);
    setEditingInline(false);
  };

  const selectCell = (r: number, c: number) => {
    if (editingInline) {
      setCellRawValue(selectedCell.r, selectedCell.c, inlineDraft);
      setEditingInline(false);
    }
    setSelectedCell({ r, c });
  };

  const startInlineEdit = (r: number, c: number, initialValue?: string) => {
    const access = getCellAccess(activeSheet, r, c);
    if (access.isLocked) {
      setSelectedCell({ r, c });
      flashLockedNotice();
      return;
    }

    const key = `${r}:${c}`;
    const existingRaw = currentGrid?.cells[key]?.raw ?? "";
    setSelectedCell({ r, c });
    setInlineDraft(initialValue !== undefined ? initialValue : existingRaw);
    setEditingInline(true);
  };

  const handleGridKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (editingInline) return;
    if (!currentGrid) return;

    const targetTag = (e.target as HTMLElement)?.tagName;
    if (targetTag === "INPUT" || targetTag === "SELECT" || targetTag === "TEXTAREA") {
      return;
    }

    if (e.key === "ArrowUp") {
      e.preventDefault();
      setSelectedCell((prev) => ({ r: Math.max(0, prev.r - 1), c: prev.c }));
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      setSelectedCell((prev) => ({
        r: Math.min(currentGrid.rowCount - 1, prev.r + 1),
        c: prev.c,
      }));
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      setSelectedCell((prev) => ({ r: prev.r, c: Math.max(0, prev.c - 1) }));
    } else if (e.key === "ArrowRight" || e.key === "Tab") {
      e.preventDefault();
      setSelectedCell((prev) => ({
        r: prev.r,
        c: Math.min(currentGrid.colCount - 1, prev.c + 1),
      }));
    } else if (e.key === "Enter" || e.key === "F2") {
      e.preventDefault();
      startInlineEdit(selectedCell.r, selectedCell.c);
    } else if (e.key === "Backspace" || e.key === "Delete") {
      e.preventDefault();
      setCellRawValue(selectedCell.r, selectedCell.c, "");
    } else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      startInlineEdit(selectedCell.r, selectedCell.c, e.key);
    }
  };

  const handleAddRow = () => {
    if (!currentGrid) return;
    setDirty(true);
    setModel((prev) => {
      const sheet = prev.sheets[activeSheet];
      if (!sheet) return prev;
      return {
        ...prev,
        sheets: {
          ...prev.sheets,
          [activeSheet]: {
            ...sheet,
            rowCount: Math.min(sheet.rowCount + 5, 500),
          },
        },
      };
    });
  };

  const handleAddCol = () => {
    if (!currentGrid) return;
    setDirty(true);
    setModel((prev) => {
      const sheet = prev.sheets[activeSheet];
      if (!sheet) return prev;
      return {
        ...prev,
        sheets: {
          ...prev.sheets,
          [activeSheet]: {
            ...sheet,
            colCount: Math.min(sheet.colCount + 2, 40),
          },
        },
      };
    });
  };

  const handleAddSheet = () => {
    let idx = model.sheetOrder.length + 1;
    let candidate = `${t.editorNewSheetDefault}${idx}`;
    while (model.sheets[candidate]) {
      idx += 1;
      candidate = `${t.editorNewSheetDefault}${idx}`;
    }
    setDirty(true);
    setModel((prev) => ({
      sheetOrder: [...prev.sheetOrder, candidate],
      sheets: {
        ...prev.sheets,
        [candidate]: {
          name: candidate,
          rowCount: 25,
          colCount: 11,
          cells: {},
        },
      },
    }));
    setActiveSheet(candidate);
    setSelectedCell({ r: 0, c: 0 });
  };

  const handleExtractSectionsIntoSheet = () => {
    const {
      binary,
      cellRules: pmajayRules,
      extractedRowCount,
    } = createPmajayCollectorWorkbook(reports);
    const freshModel = loadWorkbookForEditing(binary);
    const pmajayGrid = freshModel.sheets["PMAJAY_Review"];
    if (!pmajayGrid) return;

    baseBinaryRef.current = binary;
    setEditingInline(false);
    setModel((prev) => ({
      sheetOrder: prev.sheetOrder.includes("PMAJAY_Review")
        ? prev.sheetOrder
        : ["PMAJAY_Review", ...prev.sheetOrder],
      sheets: {
        ...prev.sheets,
        PMAJAY_Review: pmajayGrid,
      },
    }));
    setCellRules((prev) => ({
      ...prev,
      PMAJAY_Review: pmajayRules["PMAJAY_Review"] ?? {},
    }));
    setActiveSheet("PMAJAY_Review");
    setSelectedCell({ r: 5, c: 1 });
    setDirty(true);
    onNotify(t.toastPmajayExtracted(extractedRowCount));
  };

  const buildUpdatedTemplate = (): SavedXlsTemplate => {
    if (editingInline && !selectedAccess.isLocked) {
      const sheet = model.sheets[activeSheet];
      if (sheet) {
        const key = `${selectedCell.r}:${selectedCell.c}`;
        const existing = sheet.cells[key];
        sheet.cells[key] = { ...existing, raw: inlineDraft };
      }
    }

    const { binary, formulaCount } = exportWorkbookModelToBinary(
      baseBinaryRef.current,
      model
    );
    const nextTargetSheet = model.sheetOrder.includes(template.targetSheet)
      ? template.targetSheet
      : model.sheetOrder[0];
    const { columns, detectedHeaderRow } = detectSheetColumns(
      binary,
      nextTargetSheet,
      template.headerRow
    );

    const trimmedName = name.trim().slice(0, 60) || template.name;

    return {
      ...template,
      name: trimmedName,
      sizeBytes: binary.byteLength,
      sheetNames: [...model.sheetOrder],
      targetSheet: nextTargetSheet,
      headerRow: detectedHeaderRow,
      startRow: Math.max(template.startRow, detectedHeaderRow + 1),
      formulaCount,
      columns: columns.length > 0 ? columns : template.columns,
      cellRules,
      strictRequiredLock,
      updatedAt: new Date().toISOString(),
      binary,
    };
  };

  const handleSaveOnly = async () => {
    setSaving(true);
    try {
      const updated = buildUpdatedTemplate();
      await onSave(updated);
      setDirty(false);
      onNotify(t.editorSavedToast);
    } finally {
      setSaving(false);
    }
  };

  const handleSaveAndDownload = async () => {
    setSaving(true);
    try {
      const updated = buildUpdatedTemplate();
      await onSave(updated);
      setDirty(false);

      const wb = XLSX.read(updated.binary.slice(0), {
        type: "array",
        cellFormula: true,
        cellNF: true,
        cellStyles: true,
      });
      const safeSlug =
        updated.name
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-+|-+$/g, "") || "edited-register";
      const datePart = new Date().toISOString().slice(0, 10);
      XLSX.writeFile(wb, `${safeSlug}-${datePart}.xlsx`, {
        bookType: "xlsx",
        cellStyles: true,
      });
      onNotify(t.editorSavedToast);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[2px] flex items-center justify-center p-2 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={template.name}
    >
      <div className="w-full max-w-6xl h-[92vh] bg-white border border-slate-200 rounded-2xl shadow-2xl flex flex-col overflow-hidden">
        {/* Top Editor Header */}
        <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            <FileSpreadsheet className="w-5 h-5 text-emerald-700 shrink-0" />
            <input
              type="text"
              value={name}
              maxLength={60}
              onChange={(e) => {
                setName(e.target.value);
                setDirty(true);
              }}
              className="min-h-[36px] px-2.5 py-1 rounded-lg border border-slate-300 bg-white text-sm font-semibold text-slate-900 w-44 sm:w-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"
            />
            <span className="hidden md:inline-block px-2 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-medium tabular-nums whitespace-nowrap">
              {t.tplFormulasBadge(liveFormulaCount)}
            </span>
            {missingRequiredCount > 0 && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-medium tabular-nums whitespace-nowrap">
                <AlertTriangle className="w-3 h-3 shrink-0" />
                {t.editorMissingRequiredWarn(missingRequiredCount)}
              </span>
            )}
            {dirty && (
              <span className="text-[11px] font-medium text-amber-700 whitespace-nowrap">
                · {t.editorUnsavedNotice}
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
            {model.sheetOrder.includes("PMAJAY_Review") && (
              <button
                type="button"
                disabled={reports.length === 0}
                onClick={handleExtractSectionsIntoSheet}
                className="min-h-[36px] px-2.5 py-1.5 rounded-lg border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 disabled:opacity-45 text-xs font-semibold text-emerald-900 inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
              >
                <RefreshCw className="w-3.5 h-3.5 shrink-0" />
                <span>{t.editorExtractSectionsBtn}</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleAddRow}
              className="min-h-[36px] px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-medium text-slate-700 whitespace-nowrap transition-colors"
            >
              {t.editorAddRowBtn}
            </button>
            <button
              type="button"
              onClick={handleAddCol}
              className="min-h-[36px] px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-medium text-slate-700 whitespace-nowrap transition-colors"
            >
              {t.editorAddColBtn}
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={handleSaveOnly}
              className="min-h-[36px] px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 disabled:opacity-50 text-xs font-semibold text-slate-800 inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
            >
              {dirty ? (
                <Save className="w-3.5 h-3.5 text-indigo-700" />
              ) : (
                <Check className="w-3.5 h-3.5 text-emerald-700" />
              )}
              <span>{t.editorSaveBtn}</span>
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={handleSaveAndDownload}
              className="min-h-[36px] px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{t.editorSaveDownloadBtn}</span>
            </button>
            <button
              type="button"
              aria-label={t.assistantCloseBtn}
              onClick={onClose}
              className="min-h-[36px] min-w-[36px] rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-600 inline-flex items-center justify-center transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Cell Lock & Required Rules Toolbar */}
        <div className="px-4 py-2 border-b border-slate-200 bg-slate-50/60 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              disabled={selectedAccess.isFormula && !allowFormulaEdit}
              onClick={() =>
                setSelectedCellRule(
                  selectedAccess.rule === "locked" ? null : "locked"
                )
              }
              className={`min-h-[32px] px-2.5 py-1 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 transition-colors disabled:opacity-45 ${
                selectedAccess.rule === "locked"
                  ? "bg-slate-800 text-white border-slate-800"
                  : "bg-white text-slate-700 border-slate-300 hover:bg-slate-100"
              }`}
            >
              {selectedAccess.rule === "locked" ? (
                <>
                  <Unlock className="w-3.5 h-3.5" />
                  <span>{t.editorUnlockCellBtn}</span>
                </>
              ) : (
                <>
                  <Lock className="w-3.5 h-3.5" />
                  <span>{t.editorLockCellBtn}</span>
                </>
              )}
            </button>

            <button
              type="button"
              disabled={selectedAccess.isFormula}
              onClick={() =>
                setSelectedCellRule(
                  selectedAccess.rule === "required" ? null : "required"
                )
              }
              className={`min-h-[32px] px-2.5 py-1 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 transition-colors disabled:opacity-45 ${
                selectedAccess.isRequired
                  ? "bg-amber-600 text-white border-amber-600"
                  : "bg-white text-slate-700 border-slate-300 hover:bg-slate-100"
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>{t.editorRequiredCellBtn}</span>
            </button>

            {lockNotice && (
              <span className="px-2 py-1 rounded bg-rose-50 border border-rose-200 text-rose-700 text-[11px] font-medium">
                {lockNotice}
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={strictRequiredLock}
                onChange={(e) => {
                  setStrictRequiredLock(e.target.checked);
                  setDirty(true);
                }}
                className="w-3.5 h-3.5 rounded border-slate-300 text-indigo-700 focus:ring-indigo-600"
              />
              <span>{t.editorStrictLockLabel}</span>
            </label>

            <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 cursor-pointer">
              <input
                type="checkbox"
                checked={allowFormulaEdit}
                onChange={(e) => setAllowFormulaEdit(e.target.checked)}
                className="w-3.5 h-3.5 rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
              />
              <span>{t.editorUnlockFormulasBtn}</span>
            </label>
          </div>
        </div>

        {/* Formula Bar */}
        <div className="px-4 py-2 border-b border-slate-200 bg-white flex flex-wrap items-center gap-2">
          <span className="px-2 py-1 rounded bg-slate-100 border border-slate-200 text-xs font-mono font-semibold text-slate-800 min-w-[46px] text-center">
            {selectedAddr}
          </span>
          <span className="text-xs font-mono font-bold text-indigo-700 italic px-1">
            fx
          </span>
          <input
            type="text"
            readOnly={selectedAccess.isLocked}
            value={editingInline ? inlineDraft : selectedCellRaw}
            onChange={(e) => {
              if (selectedAccess.isLocked) {
                flashLockedNotice();
                return;
              }
              const val = e.target.value;
              if (editingInline) {
                setInlineDraft(val);
              } else {
                setCellRawValue(selectedCell.r, selectedCell.c, val);
              }
            }}
            placeholder={
              selectedAccess.isLocked ? t.editorLockedNotice : t.editorFormulaHint
            }
            className={`flex-1 min-w-[200px] min-h-[34px] px-2.5 py-1 rounded-lg border text-xs font-mono focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 ${
              selectedAccess.isLocked
                ? "border-slate-200 bg-slate-100 text-slate-500 cursor-not-allowed"
                : "border-slate-300 bg-white text-slate-900"
            }`}
          />
          {selectedAccess.isLocked && (
            <span className="inline-flex items-center gap-1 px-2 py-1 rounded bg-slate-100 border border-slate-300 text-slate-700 text-[11px] font-semibold whitespace-nowrap">
              <Lock className="w-3 h-3" />
              {selectedAccess.lockReason === "formula"
                ? t.editorLockedFormulaBadge
                : t.editorLockedCellBadge}
            </span>
          )}
          {!selectedAccess.isLocked && selectedAccess.isRequired && (
            <span className="inline-flex items-center gap-1 px-2 py-1 rounded bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-semibold whitespace-nowrap">
              {t.editorRequiredBadge}
            </span>
          )}
          {selectedEval.isFormula && (
            <span
              className={`px-2 py-1 rounded text-xs font-mono font-semibold whitespace-nowrap ${
                selectedEval.isError
                  ? "bg-rose-50 text-rose-700 border border-rose-200"
                  : "bg-emerald-50 text-emerald-800 border border-emerald-200"
              }`}
            >
              = {selectedEval.display}
            </span>
          )}
        </div>

        {/* Spreadsheet Grid */}
        <div
          ref={gridContainerRef}
          tabIndex={0}
          onKeyDown={handleGridKeyDown}
          className="flex-1 overflow-auto bg-slate-100 focus:outline-none"
        >
          {currentGrid && (
            <table className="border-collapse table-fixed bg-white text-xs select-none">
              <thead className="sticky top-0 z-20 bg-slate-100">
                <tr>
                  <th className="w-11 min-w-[44px] h-7 border border-slate-300 bg-slate-200/80 text-[11px] font-mono text-slate-500 sticky left-0 z-30" />
                  {Array.from({ length: currentGrid.colCount }, (_, c) => {
                    const isSelectedCol = selectedCell.c === c;
                    return (
                      <th
                        key={c}
                        className={`min-w-[130px] h-7 px-2 border border-slate-300 text-[11px] font-mono font-semibold text-center ${
                          isSelectedCol
                            ? "bg-indigo-100 text-indigo-900"
                            : "bg-slate-100 text-slate-600"
                        }`}
                      >
                        {XLSX.utils.encode_col(c)}
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody>
                {Array.from({ length: currentGrid.rowCount }, (_, r) => {
                  const isSelectedRow = selectedCell.r === r;
                  return (
                    <tr key={r}>
                      <td
                        className={`h-8 px-1.5 border border-slate-300 text-[11px] font-mono text-center sticky left-0 z-10 ${
                          isSelectedRow
                            ? "bg-indigo-100 text-indigo-900 font-semibold"
                            : "bg-slate-100 text-slate-500"
                        }`}
                      >
                        {r + 1}
                      </td>
                      {Array.from({ length: currentGrid.colCount }, (_, c) => {
                        const cellKeyStr = `${r}:${c}`;
                        if (mergeLayout.covered.has(cellKeyStr)) {
                          return null;
                        }
                        const mergeSpan = mergeLayout.origins.get(cellKeyStr);
                        const isMergedCell = Boolean(
                          mergeSpan &&
                            (mergeSpan.colSpan > 1 || mergeSpan.rowSpan > 1)
                        );
                        const isSelected =
                          selectedCell.r === r && selectedCell.c === c;
                        const isCellEditing = isSelected && editingInline;
                        const access = getCellAccess(activeSheet, r, c);
                        const evalRes = evaluateCell(model, activeSheet, r, c);
                        const isNum =
                          typeof evalRes.value === "number" &&
                          evalRes.display !== "";
                        const isEmptyRequired =
                          access.isRequired && evalRes.display.trim() === "";

                        let cellBg = "bg-white text-slate-900";
                        if (evalRes.isError) {
                          cellBg = "bg-rose-50 text-rose-700";
                        } else if (access.isLocked && access.lockReason === "formula") {
                          cellBg = "bg-emerald-50/55 text-emerald-950";
                        } else if (access.isLocked) {
                          cellBg = "bg-slate-100/90 text-slate-600";
                        } else if (isEmptyRequired) {
                          cellBg = "bg-amber-50/75 text-slate-900";
                        } else if (access.isRequired) {
                          cellBg = "bg-indigo-50/35 text-slate-900";
                        } else if (evalRes.isFormula) {
                          cellBg = "bg-emerald-50/45 text-emerald-950";
                        }

                        return (
                          <td
                            key={c}
                            rowSpan={mergeSpan?.rowSpan}
                            colSpan={mergeSpan?.colSpan}
                            onClick={() => selectCell(r, c)}
                            onDoubleClick={() => startInlineEdit(r, c)}
                            className={`min-h-[32px] ${
                              isMergedCell ? "h-auto" : "h-8 max-w-[260px]"
                            } min-w-[130px] border border-slate-200 p-0 relative ${
                              isSelected
                                ? "ring-2 ring-inset ring-indigo-600 z-10"
                                : ""
                            } ${cellBg}`}
                          >
                            {isCellEditing ? (
                              <input
                                ref={inlineInputRef}
                                type="text"
                                value={inlineDraft}
                                onChange={(e) => setInlineDraft(e.target.value)}
                                onBlur={commitInlineEdit}
                                onKeyDown={(e) => {
                                  if (e.key === "Enter") {
                                    e.preventDefault();
                                    setCellRawValue(r, c, inlineDraft);
                                    setEditingInline(false);
                                    setSelectedCell({
                                      r: Math.min(currentGrid.rowCount - 1, r + 1),
                                      c,
                                    });
                                    gridContainerRef.current?.focus();
                                  } else if (e.key === "Tab") {
                                    e.preventDefault();
                                    setCellRawValue(r, c, inlineDraft);
                                    setEditingInline(false);
                                    setSelectedCell({
                                      r,
                                      c: Math.min(currentGrid.colCount - 1, c + 1),
                                    });
                                    gridContainerRef.current?.focus();
                                  } else if (e.key === "Escape") {
                                    e.preventDefault();
                                    setEditingInline(false);
                                    gridContainerRef.current?.focus();
                                  }
                                }}
                                className="w-full h-full px-2 bg-white text-xs font-mono text-slate-900 outline-none"
                              />
                            ) : (
                              <div
                                title={
                                  access.isLocked
                                    ? access.lockReason === "formula"
                                      ? `${t.editorLockedFormulaBadge}: ${currentGrid.cells[cellKeyStr]?.raw ?? ""}`
                                      : t.editorLockedCellBadge
                                    : evalRes.isFormula
                                      ? `${currentGrid.cells[cellKeyStr]?.raw ?? ""} => ${evalRes.display}`
                                      : evalRes.display
                                }
                                className={`w-full h-full px-2 flex items-center gap-1 ${
                                  isMergedCell
                                    ? "py-1 whitespace-pre-line break-words justify-center text-center leading-snug font-semibold"
                                    : "truncate"
                                } ${
                                  access.isLocked ? "cursor-not-allowed" : "cursor-cell"
                                } ${
                                  !isMergedCell && isNum
                                    ? "justify-end font-mono tabular-nums"
                                    : !isMergedCell
                                      ? "justify-start"
                                      : ""
                                } ${evalRes.isFormula ? "font-semibold" : ""}`}
                              >
                                {access.isRequired && (
                                  <span
                                    aria-hidden="true"
                                    className="text-amber-600 font-bold text-[11px] shrink-0"
                                  >
                                    *
                                  </span>
                                )}
                                <span className={isMergedCell ? "" : "truncate"}>
                                  {evalRes.display}
                                </span>
                                {access.isLocked && isSelected && (
                                  <Lock className="w-3 h-3 text-slate-400 shrink-0 ml-auto" />
                                )}
                              </div>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>

        {/* Bottom Worksheet Tabs */}
        <div className="px-3 py-2 border-t border-slate-200 bg-slate-50 flex items-center gap-1.5 overflow-x-auto">
          {model.sheetOrder.map((sheetName) => {
            const isActive = sheetName === activeSheet;
            return (
              <button
                key={sheetName}
                type="button"
                onClick={() => {
                  commitInlineEdit();
                  setActiveSheet(sheetName);
                  setSelectedCell({ r: 0, c: 0 });
                }}
                className={`min-h-[32px] px-3 py-1 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                  isActive
                    ? "bg-white text-slate-900 border border-slate-300 shadow-xs"
                    : "text-slate-600 hover:bg-slate-200/70 hover:text-slate-900"
                }`}
              >
                {sheetName}
              </button>
            );
          })}
          <button
            type="button"
            onClick={handleAddSheet}
            className="min-h-[32px] px-2.5 py-1 rounded-lg border border-dashed border-slate-300 hover:bg-white text-xs font-medium text-slate-700 inline-flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{t.editorAddSheetBtn}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
