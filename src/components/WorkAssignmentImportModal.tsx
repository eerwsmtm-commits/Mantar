import React, { useEffect, useMemo, useRef, useState } from "react";
import * as XLSX from "xlsx";
import {
  AlertCircle,
  CheckSquare,
  FileSpreadsheet,
  FileText,
  Loader2,
  Plus,
  Send,
  Table2,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import {
  getGoogleAccessToken,
  requestGoogleSheetsAccessToken,
  setGoogleAccessToken,
} from "../firebase";
import { OPERATORS } from "../i18n";
import type { TranslationBundle } from "../i18n";
import type { EntryType, Language, WorkType } from "../types";

export interface AssignedWorkDraft {
  entryType: EntryType;
  fileNumber: string;
  department: string;
  workType: WorkType;
  details: string;
  section: string;
}

interface StagingRow extends AssignedWorkDraft {
  id: string;
  selected: boolean;
}

interface WorkAssignmentImportModalProps {
  open: boolean;
  onClose: () => void;
  lang: Language;
  t: TranslationBundle;
  availableSections?: string[] | null;
  defaultSection?: string;
  onAssignBatch: (items: AssignedWorkDraft[]) => Promise<void>;
}

const MAX_FILE_BYTES = 10 * 1024 * 1024;

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === "string" ? reader.result : "";
      const commaIdx = result.indexOf(",");
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error("Unable to read file."));
    reader.readAsDataURL(file);
  });
}

async function parseSpreadsheetText(file: File): Promise<{
  extractedText: string;
  summary: string;
}> {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: "array" });
  const sheetNames = workbook.SheetNames.slice(0, 6);
  let totalRows = 0;
  const sections: string[] = [];

  for (const sheetName of sheetNames) {
    const worksheet = workbook.Sheets[sheetName];
    if (!worksheet) continue;
    const csv = XLSX.utils.sheet_to_csv(worksheet, { blankrows: false });
    const rows = csv ? csv.split("\n").length : 0;
    totalRows += rows;
    sections.push(`--- Sheet: ${sheetName} (${rows} rows) ---\n${csv}`);
  }

  return {
    extractedText: sections.join("\n\n").slice(0, 45000),
    summary: `${sheetNames.length} sheet(s) · ${totalRows} rows`,
  };
}

export const WorkAssignmentImportModal: React.FC<WorkAssignmentImportModalProps> = ({
  open,
  onClose,
  lang,
  t,
  availableSections = null,
  defaultSection,
  onAssignBatch,
}) => {
  const selectableOperators = useMemo(
    () =>
      availableSections
        ? OPERATORS.filter((o) => availableSections.includes(o.value))
        : OPERATORS,
    [availableSections]
  );

  const fallbackSection =
    (defaultSection && selectableOperators.some((o) => o.value === defaultSection)
      ? defaultSection
      : selectableOperators[0]?.value) ||
    defaultSection ||
    OPERATORS[0].value;

  const [rows, setRows] = useState<StagingRow[]>([]);
  const [sourceLabel, setSourceLabel] = useState<string | null>(null);
  const [extracting, setExtracting] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [bulkSection, setBulkSection] = useState<string>(fallbackSection);

  const [sheetsOpen, setSheetsOpen] = useState(false);
  const [sheetUrlInput, setSheetUrlInput] = useState("");
  const [sheetTabInput, setSheetTabInput] = useState("");
  const [sheetLoading, setSheetLoading] = useState(false);
  const [hasSheetToken, setHasSheetToken] = useState(Boolean(getGoogleAccessToken()));

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!selectableOperators.some((o) => o.value === bulkSection)) {
      setBulkSection(fallbackSection);
    }
  }, [selectableOperators, bulkSection, fallbackSection]);

  useEffect(() => {
    if (open) {
      setHasSheetToken(Boolean(getGoogleAccessToken()));
      setErrorMsg(null);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !extracting && !submitting) {
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, extracting, submitting, onClose]);

  const categoryOptions: Array<{ value: EntryType; label: string }> = useMemo(
    () => [
      { value: "report", label: t.tabReports },
      { value: "file", label: t.tabFiles },
      { value: "mb", label: t.tabMbs },
      { value: "eoat", label: t.tabEoat },
      { value: "letter", label: t.tabLetters },
      { value: "estimate", label: t.tabEstimates },
      { value: "nomination", label: t.tabNominations },
      { value: "tender", label: t.tabTenders },
      { value: "court", label: t.tabCourt },
      { value: "rti", label: t.tabRti },
      { value: "grievance", label: t.tabGrievance },
    ],
    [t]
  );

  const selectedRows = useMemo(() => rows.filter((r) => r.selected), [rows]);
  const validSelectedRows = useMemo(
    () =>
      selectedRows.filter(
        (r) => r.department.trim().length > 0 && r.details.trim().length > 0
      ),
    [selectedRows]
  );

  const runExtraction = async (payload: {
    sourceKind: "pdf" | "excel" | "google_sheet";
    fileName: string;
    mimeType?: string;
    base64Data?: string;
    extractedText?: string;
    labelSummary?: string;
  }) => {
    setErrorMsg(null);
    setExtracting(true);
    try {
      const response = await fetch("/api/extract-works-for-assignment", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sourceKind: payload.sourceKind,
          fileName: payload.fileName,
          mimeType: payload.mimeType,
          base64Data: payload.base64Data,
          extractedText: payload.extractedText,
          lang,
        }),
      });

      const data = (await response.json()) as {
        items?: Array<{
          entryType: EntryType;
          fileNumber: string;
          department: string;
          workType: WorkType;
          details: string;
          suggestedSection: string;
        }>;
        error?: string;
      };

      if (!response.ok) {
        throw new Error(data.error || `Extraction failed (${response.status})`);
      }

      const extracted = Array.isArray(data.items) ? data.items : [];
      setSourceLabel(
        payload.labelSummary
          ? `${payload.fileName} (${payload.labelSummary})`
          : payload.fileName
      );

      if (extracted.length === 0) {
        setRows([]);
        setErrorMsg(t.assignNoItemsFound);
        return;
      }

      const mapped: StagingRow[] = extracted.map((item, idx) => ({
        id: `draft-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
        selected: true,
        entryType: item.entryType,
        fileNumber: item.fileNumber || "",
        department: item.department,
        workType: item.workType,
        details: item.details,
        section: selectableOperators.some((o) => o.value === item.suggestedSection)
          ? item.suggestedSection
          : fallbackSection,
      }));
      setRows(mapped);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Failed to extract works from source."
      );
    } finally {
      setExtracting(false);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setErrorMsg(null);

    if (file.size > MAX_FILE_BYTES) {
      setErrorMsg(t.assistantFileTooLarge);
      return;
    }

    const lower = file.name.toLowerCase();
    if (file.type === "application/pdf" || lower.endsWith(".pdf")) {
      try {
        const base64Data = await readFileAsBase64(file);
        await runExtraction({
          sourceKind: "pdf",
          fileName: file.name,
          mimeType: "application/pdf",
          base64Data,
        });
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : t.assistantUnsupportedFile);
      }
      return;
    }

    if (
      lower.endsWith(".xls") ||
      lower.endsWith(".xlsx") ||
      lower.endsWith(".ods") ||
      lower.endsWith(".csv") ||
      file.type.includes("spreadsheet") ||
      file.type.includes("excel") ||
      file.type === "text/csv"
    ) {
      try {
        const parsed = await parseSpreadsheetText(file);
        await runExtraction({
          sourceKind: "excel",
          fileName: file.name,
          extractedText: parsed.extractedText,
          labelSummary: parsed.summary,
        });
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : t.assistantUnsupportedFile);
      }
      return;
    }

    setErrorMsg(t.assistantUnsupportedFile);
  };

  const handleConnectGoogleSheets = async () => {
    setErrorMsg(null);
    setSheetLoading(true);
    try {
      await requestGoogleSheetsAccessToken(true);
      setHasSheetToken(true);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : t.assistantSheetError);
    } finally {
      setSheetLoading(false);
    }
  };

  const handleImportGoogleSheet = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sheetUrlInput.trim() || sheetLoading || extracting) return;
    setErrorMsg(null);
    setSheetLoading(true);

    try {
      let token = getGoogleAccessToken();
      if (!token) {
        token = await requestGoogleSheetsAccessToken();
        setHasSheetToken(true);
      }

      const fetchSheet = async (bearerToken: string) =>
        fetch("/api/sheets/read", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${bearerToken}`,
          },
          body: JSON.stringify({
            spreadsheetInput: sheetUrlInput.trim(),
            sheetName: sheetTabInput.trim() || undefined,
          }),
        });

      let response = await fetchSheet(token);
      if (response.status === 401) {
        setGoogleAccessToken(null);
        token = await requestGoogleSheetsAccessToken(true);
        setHasSheetToken(true);
        response = await fetchSheet(token);
      }

      const data = (await response.json()) as {
        title?: string;
        loadedSheets?: string[];
        rowCount?: number;
        extractedText?: string;
        error?: string;
      };

      if (!response.ok) {
        throw new Error(data.error || t.assistantSheetError);
      }

      setSheetsOpen(false);
      await runExtraction({
        sourceKind: "google_sheet",
        fileName: data.title || "Google Sheet",
        extractedText: data.extractedText || "",
        labelSummary: `${data.loadedSheets?.length ?? 1} tab(s) · ${data.rowCount ?? 0} rows`,
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : t.assistantSheetError);
    } finally {
      setSheetLoading(false);
    }
  };

  const updateRow = (id: string, patch: Partial<StagingRow>) => {
    setRows((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  };

  const removeRow = (id: string) => {
    setRows((prev) => prev.filter((r) => r.id !== id));
  };

  const addBlankRow = () => {
    setRows((prev) => [
      ...prev,
      {
        id: `blank-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        selected: true,
        entryType: "report",
        fileNumber: "",
        department: "",
        workType: "inspection",
        details: "",
        section: bulkSection || fallbackSection,
      },
    ]);
  };

  const toggleAll = (selected: boolean) => {
    setRows((prev) => prev.map((r) => ({ ...r, selected })));
  };

  const applyBulkSection = () => {
    setRows((prev) =>
      prev.map((r) => (r.selected ? { ...r, section: bulkSection } : r))
    );
  };

  const handleAssignSubmit = async () => {
    if (validSelectedRows.length === 0 || submitting || extracting) return;
    setErrorMsg(null);
    setSubmitting(true);
    try {
      await onAssignBatch(
        validSelectedRows.map((r) => ({
          entryType: r.entryType,
          fileNumber: r.fileNumber.trim().slice(0, 60),
          department: r.department.trim().slice(0, 120),
          workType: r.workType,
          details: r.details.trim().slice(0, 1000),
          section: r.section,
        }))
      );
      setRows([]);
      setSourceLabel(null);
      setSheetUrlInput("");
      setSheetTabInput("");
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to assign works.");
    } finally {
      setSubmitting(false);
    }
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 print:hidden"
      role="dialog"
      aria-modal="true"
      aria-labelledby="assign-works-modal-title"
    >
      <button
        type="button"
        aria-label={t.assistantCloseBtn}
        onClick={() => {
          if (!extracting && !submitting) onClose();
        }}
        className="fixed inset-0 bg-slate-900/50 backdrop-blur-[2px]"
      />

      <div className="relative z-10 w-full max-w-5xl max-h-[92vh] bg-white border border-slate-200 rounded-2xl shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h2
              id="assign-works-modal-title"
              className="text-base sm:text-lg font-bold text-slate-900 truncate"
            >
              {t.assignModalTitle}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
              {t.assignModalSubtitle}
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              if (!extracting && !submitting) onClose();
            }}
            aria-label={t.assistantCloseBtn}
            className="min-h-[38px] min-w-[38px] rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-600 hover:text-slate-900 inline-flex items-center justify-center shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Upload / Import Controls */}
        <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50/70 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,.xls,.xlsx,.ods,.csv,application/pdf,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"
                onChange={(e) => void handleFileChange(e)}
                className="hidden"
              />

              <button
                type="button"
                disabled={extracting || submitting}
                onClick={() => fileInputRef.current?.click()}
                className="min-h-[40px] px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap"
              >
                <Upload className="w-4 h-4 shrink-0" />
                <span>{t.assignUploadFileBtn}</span>
              </button>

              <button
                type="button"
                disabled={extracting || submitting}
                onClick={() => setSheetsOpen((prev) => !prev)}
                className={`min-h-[40px] px-3.5 py-2 rounded-xl border text-xs font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap ${
                  sheetsOpen
                    ? "border-emerald-700 bg-emerald-700 text-white"
                    : "border-slate-300 bg-white hover:bg-slate-100 text-slate-800"
                }`}
              >
                <Table2 className="w-4 h-4 shrink-0" />
                <span>{t.assignGoogleSheetBtn}</span>
              </button>

              <button
                type="button"
                disabled={extracting || submitting}
                onClick={addBlankRow}
                className="min-h-[40px] px-3 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 disabled:opacity-50 text-xs font-medium text-slate-700 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5 shrink-0" />
                <span>{t.assignAddBlankRow}</span>
              </button>
            </div>

            {sourceLabel && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 max-w-full truncate">
                {sourceLabel.toLowerCase().includes(".pdf") ? (
                  <FileText className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                ) : (
                  <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                )}
                <span className="truncate">{sourceLabel}</span>
              </span>
            )}
          </div>

          {/* Google Sheets Sub-form */}
          {sheetsOpen && (
            <form
              onSubmit={handleImportGoogleSheet}
              className="p-3 rounded-xl border border-slate-200 bg-white space-y-2.5"
            >
              {!hasSheetToken && (
                <button
                  type="button"
                  onClick={() => void handleConnectGoogleSheets()}
                  disabled={sheetLoading}
                  className="w-full sm:w-auto min-h-[38px] px-3.5 py-1.5 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-800 inline-flex items-center justify-center gap-2"
                >
                  <span>{t.assistantSheetConnectBtn}</span>
                </button>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                <input
                  type="text"
                  value={sheetUrlInput}
                  onChange={(e) => setSheetUrlInput(e.target.value)}
                  placeholder={t.assistantSheetUrlPlaceholder}
                  required
                  className="sm:col-span-6 min-h-[40px] px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs text-slate-900 placeholder:text-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"
                />
                <input
                  type="text"
                  value={sheetTabInput}
                  onChange={(e) => setSheetTabInput(e.target.value)}
                  placeholder={t.assistantSheetTabPlaceholder}
                  className="sm:col-span-4 min-h-[40px] px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs text-slate-900 placeholder:text-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"
                />
                <button
                  type="submit"
                  disabled={sheetLoading || !sheetUrlInput.trim()}
                  className="sm:col-span-2 min-h-[40px] px-3 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-xs font-semibold whitespace-nowrap"
                >
                  {sheetLoading
                    ? t.assistantSheetImporting
                    : t.assistantSheetImportBtn}
                </button>
              </div>
            </form>
          )}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {errorMsg && (
            <div
              role="alert"
              className="p-3 rounded-xl border border-rose-200 bg-rose-50 flex items-start gap-2 text-xs text-rose-800"
            >
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-600 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {extracting ? (
            <div className="py-14 flex flex-col items-center justify-center gap-3 text-slate-600">
              <Loader2 className="w-7 h-7 animate-spin text-indigo-700" />
              <p className="text-sm font-medium">{t.assignExtracting}</p>
            </div>
          ) : rows.length === 0 ? (
            <div className="py-14 text-center space-y-2 border border-dashed border-slate-300 rounded-2xl bg-slate-50/50 px-6">
              <CheckSquare className="w-7 h-7 text-slate-400 mx-auto" />
              <p className="text-sm text-slate-600 max-w-lg mx-auto">
                {t.assignEmptyHint}
              </p>
            </div>
          ) : (
            <>
              {/* Bulk selection & section controls */}
              <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-xl border border-slate-200 bg-slate-50">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => toggleAll(true)}
                    className="min-h-[34px] px-2.5 py-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-medium text-slate-700"
                  >
                    {t.assignSelectAll}
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleAll(false)}
                    className="min-h-[34px] px-2.5 py-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-medium text-slate-700"
                  >
                    {t.assignClearAll}
                  </button>
                  <span className="text-xs font-mono tabular-nums font-semibold text-slate-700 px-1.5">
                    {selectedRows.length} / {rows.length}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <label
                    htmlFor="bulk-assign-section"
                    className="text-xs font-medium text-slate-600 whitespace-nowrap"
                  >
                    {t.assignBulkSectionLabel}
                  </label>
                  <select
                    id="bulk-assign-section"
                    value={bulkSection}
                    onChange={(e) => setBulkSection(e.target.value)}
                    className="min-h-[36px] px-2.5 py-1 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"
                  >
                    {selectableOperators.map((op) => (
                      <option key={op.value} value={op.value}>
                        {lang === "te" ? op.te : op.en}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={selectedRows.length === 0}
                    onClick={applyBulkSection}
                    className="min-h-[36px] px-3 py-1 rounded-lg bg-indigo-700 hover:bg-indigo-800 disabled:opacity-45 text-white text-xs font-semibold"
                  >
                    {t.assignApplySectionBtn}
                  </button>
                </div>
              </div>

              {/* Extracted Draft Items */}
              <div className="space-y-3">
                {rows.map((row, index) => (
                  <div
                    key={row.id}
                    className={`rounded-2xl border p-3.5 sm:p-4 transition-colors ${
                      row.selected
                        ? "border-slate-300 bg-white"
                        : "border-slate-200 bg-slate-50/70 opacity-70"
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <input
                        type="checkbox"
                        checked={row.selected}
                        onChange={(e) =>
                          updateRow(row.id, { selected: e.target.checked })
                        }
                        aria-label={`Select work row ${index + 1}`}
                        className="mt-1.5 h-4 w-4 rounded border-slate-300 text-indigo-700 focus:ring-indigo-600 shrink-0"
                      />

                      <div className="flex-1 grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                        <div className="sm:col-span-4">
                          <label className="block text-[11px] font-semibold text-indigo-800 mb-1">
                            #{index + 1} · {t.assignColSection}
                          </label>
                          <select
                            value={row.section}
                            onChange={(e) =>
                              updateRow(row.id, { section: e.target.value })
                            }
                            className="w-full min-h-[38px] px-2.5 py-1.5 rounded-lg border border-indigo-200 bg-indigo-50/40 text-xs font-semibold text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"
                          >
                            {selectableOperators.map((op) => (
                              <option key={op.value} value={op.value}>
                                {lang === "te" ? op.te : op.en}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="sm:col-span-3">
                          <label className="block text-[11px] font-medium text-slate-600 mb-1">
                            {t.assignColCategory}
                          </label>
                          <select
                            value={row.entryType}
                            onChange={(e) =>
                              updateRow(row.id, {
                                entryType: e.target.value as EntryType,
                              })
                            }
                            className="w-full min-h-[38px] px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"
                          >
                            {categoryOptions.map((opt) => (
                              <option key={opt.value} value={opt.value}>
                                {opt.label}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="sm:col-span-2">
                          <label className="block text-[11px] font-medium text-slate-600 mb-1">
                            {t.assignColWorkType}
                          </label>
                          <select
                            value={row.workType}
                            onChange={(e) =>
                              updateRow(row.id, {
                                workType: e.target.value as WorkType,
                              })
                            }
                            className="w-full min-h-[38px] px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"
                          >
                            <option value="inspection">
                              {t.workType.inspection}
                            </option>
                            <option value="repair">{t.workType.repair}</option>
                            <option value="daily_update">
                              {t.workType.daily_update}
                            </option>
                          </select>
                        </div>

                        <div className="sm:col-span-3">
                          <label className="block text-[11px] font-medium text-slate-600 mb-1">
                            {t.assignColRefNo}
                          </label>
                          <input
                            type="text"
                            maxLength={60}
                            value={row.fileNumber}
                            onChange={(e) =>
                              updateRow(row.id, { fileNumber: e.target.value })
                            }
                            placeholder="Rc.No. / Est.No. / WO No."
                            className="w-full min-h-[38px] px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-mono text-slate-900 placeholder:text-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"
                          />
                        </div>

                        <div className="sm:col-span-4">
                          <label className="block text-[11px] font-medium text-slate-600 mb-1">
                            {t.assignColDept}
                          </label>
                          <input
                            type="text"
                            maxLength={120}
                            value={row.department}
                            onChange={(e) =>
                              updateRow(row.id, { department: e.target.value })
                            }
                            required
                            className="w-full min-h-[38px] px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"
                          />
                        </div>

                        <div className="sm:col-span-8">
                          <label className="block text-[11px] font-medium text-slate-600 mb-1">
                            {t.assignColDetails}
                          </label>
                          <textarea
                            rows={2}
                            maxLength={1000}
                            value={row.details}
                            onChange={(e) =>
                              updateRow(row.id, { details: e.target.value })
                            }
                            required
                            className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"
                          />
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => removeRow(row.id)}
                        aria-label={`Remove row ${index + 1}`}
                        className="min-h-[36px] min-w-[36px] rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 inline-flex items-center justify-center shrink-0"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-end gap-2.5">
          <button
            type="button"
            disabled={extracting || submitting}
            onClick={onClose}
            className="min-h-[40px] px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 disabled:opacity-50 text-xs font-semibold text-slate-700"
          >
            {t.cancelBtn}
          </button>

          <button
            type="button"
            disabled={
              extracting || submitting || validSelectedRows.length === 0
            }
            onClick={() => void handleAssignSubmit()}
            className="min-h-[40px] px-4 py-2 rounded-xl bg-indigo-700 hover:bg-indigo-800 disabled:opacity-45 text-white text-xs font-semibold inline-flex items-center gap-2 transition-colors"
          >
            {submitting ? (
              <Loader2 className="w-4 h-4 animate-spin shrink-0" />
            ) : (
              <Send className="w-3.5 h-3.5 shrink-0" />
            )}
            <span>
              {submitting
                ? t.assignSubmitting
                : t.assignSubmitBtn(validSelectedRows.length)}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};
