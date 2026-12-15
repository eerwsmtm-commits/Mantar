import React, { useEffect, useRef, useState } from "react";
import {
  Check,
  Clock,
  Copy,
  Download,
  ExternalLink,
  FileDown,
  FileSpreadsheet,
  Pencil,
  Plus,
  Presentation,
  SlidersHorizontal,
  Sparkles,
  Table2,
  Trash2,
  Upload,
} from "lucide-react";
import * as XLSX from "xlsx";
import { formatDateTime } from "../data/demoReports";
import { getOperatorDisplayName } from "../i18n";
import type { TranslationBundle } from "../i18n";
import type {
  AiFinalReportDeck,
  EntryType,
  FieldReport,
  Language,
  LinkedGoogleSheetInfo,
  UserRole,
} from "../types";
import {
  buildAllCategoriesWorkbookBuffer,
  exportAiDeckToPdf,
  exportAiDeckToPptx,
  exportAllCategoriesPdf,
  exportAllCategoriesPpt,
  exportAllCategoriesWorkbook,
} from "../utils/exportReports";
import {
  createLinkedGoogleSheetFromDeck,
  generateAiFinalReportDeck,
} from "../utils/aiReportClient";
import {
  createBlankAutoCalculatedWorkbook,
  createPmajayCollectorWorkbook,
} from "../utils/xlsSheetEditor";
import {
  createTemplateFromBuffer,
  deleteXlsTemplate,
  detectSheetColumns,
  fillAndDownloadTemplate,
  listSavedXlsTemplates,
  parseTemplateWorkbook,
  saveXlsTemplate,
  type SavedXlsTemplate,
  type TemplateFieldKey,
} from "../utils/xlsTemplates";
import { XlsEditorModal } from "./XlsEditorModal";

interface AutomatedXlsPanelProps {
  lang: Language;
  t: TranslationBundle;
  userId: string;
  userSection: string;
  role: UserRole;
  reports: FieldReport[];
  onNotify: (msg: string) => void;
  onOpenLivePresentation: (deck: AiFinalReportDeck) => void;
  linkedGoogleSheet: LinkedGoogleSheetInfo | null;
  onLinkedSheetCreated: (info: LinkedGoogleSheetInfo) => void;
}

interface AutoXlsSettings {
  enabled: boolean;
  scheduleTime: string;
  lastAutoDateKey: string;
  lastRunIso: string;
  autoTemplateId: string; // "" means default 11-category live-formula register
}

function getLocalDateKey(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function getCurrentTimeHHMM(date = new Date()): string {
  const hh = String(date.getHours()).padStart(2, "0");
  const mm = String(date.getMinutes()).padStart(2, "0");
  return `${hh}:${mm}`;
}

function loadSettings(storageKey: string): AutoXlsSettings {
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) {
      return {
        enabled: false,
        scheduleTime: "17:30",
        lastAutoDateKey: "",
        lastRunIso: "",
        autoTemplateId: "",
      };
    }
    const parsed = JSON.parse(raw) as Partial<AutoXlsSettings>;
    return {
      enabled: Boolean(parsed.enabled),
      scheduleTime:
        typeof parsed.scheduleTime === "string" &&
        /^\d{2}:\d{2}$/.test(parsed.scheduleTime)
          ? parsed.scheduleTime
          : "17:30",
      lastAutoDateKey:
        typeof parsed.lastAutoDateKey === "string" ? parsed.lastAutoDateKey : "",
      lastRunIso: typeof parsed.lastRunIso === "string" ? parsed.lastRunIso : "",
      autoTemplateId:
        typeof parsed.autoTemplateId === "string" ? parsed.autoTemplateId : "",
    };
  } catch {
    return {
      enabled: false,
      scheduleTime: "17:30",
      lastAutoDateKey: "",
      lastRunIso: "",
      autoTemplateId: "",
    };
  }
}

export const AutomatedXlsPanel: React.FC<AutomatedXlsPanelProps> = ({
  lang,
  t,
  userId,
  userSection,
  role,
  reports,
  onNotify,
  onOpenLivePresentation,
  linkedGoogleSheet,
  onLinkedSheetCreated,
}) => {
  const storageKey = `dvr-auto-xls:${userId}`;
  const [settings, setSettings] = useState<AutoXlsSettings>(() =>
    loadSettings(storageKey)
  );
  const [templates, setTemplates] = useState<SavedXlsTemplate[]>([]);
  const [editingTemplateId, setEditingTemplateId] = useState<string | null>(null);
  const [cellEditorTemplateId, setCellEditorTemplateId] = useState<string | null>(
    null
  );
  const [templateError, setTemplateError] = useState<string | null>(null);
  const [uploadingTemplate, setUploadingTemplate] = useState(false);
  const [exportingFormat, setExportingFormat] = useState<"pdf" | "pptx" | null>(
    null
  );
  const [aiFormSourceId, setAiFormSourceId] = useState<string>("");
  const [aiDeckBusy, setAiDeckBusy] = useState<"live" | "ppt" | "pdf" | "gsheet" | null>(
    null
  );
  const [aiDeckError, setAiDeckError] = useState<string | null>(null);
  const [copiedLinkedUrl, setCopiedLinkedUrl] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const reportsRef = useRef(reports);
  reportsRef.current = reports;
  const templatesRef = useRef(templates);
  templatesRef.current = templates;
  const langRef = useRef(lang);
  langRef.current = lang;
  const tRef = useRef(t);
  tRef.current = t;
  const sectionRef = useRef(userSection);
  sectionRef.current = userSection;
  const roleRef = useRef(role);
  roleRef.current = role;
  const onNotifyRef = useRef(onNotify);
  onNotifyRef.current = onNotify;

  useEffect(() => {
    setSettings(loadSettings(storageKey));
  }, [storageKey]);

  useEffect(() => {
    let active = true;
    listSavedXlsTemplates(userId)
      .then((list) => {
        if (active) setTemplates(list);
      })
      .catch(() => {
        // Ignore IndexedDB unavailable in private browsing
      });
    return () => {
      active = false;
    };
  }, [userId]);

  const persistSettings = (next: AutoXlsSettings) => {
    setSettings(next);
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(next));
    } catch {
      // Ignore storage quota errors
    }
  };

  const runFullExport = (isAutomated: boolean) => {
    const currentReports = reportsRef.current;
    if (currentReports.length === 0) return;

    const chosenTemplate = isAutomated && settings.autoTemplateId
      ? templatesRef.current.find((tpl) => tpl.id === settings.autoTemplateId)
      : undefined;

    if (chosenTemplate) {
      const filledCount = fillAndDownloadTemplate(
        chosenTemplate,
        currentReports,
        langRef.current,
        tRef.current
      );
      onNotifyRef.current(
        tRef.current.toastTemplateDownloaded(chosenTemplate.name, filledCount)
      );
    } else {
      const sectionLabel =
        roleRef.current === "supervisor"
          ? tRef.current.roleSupervisor
          : getOperatorDisplayName(sectionRef.current, langRef.current);

      exportAllCategoriesWorkbook({
        reports: currentReports,
        sectionLabel,
        lang: langRef.current,
        t: tRef.current,
      });
      onNotifyRef.current(tRef.current.toastAutoXlsDownloaded);
    }

    const nowIso = new Date().toISOString();
    const todayKey = getLocalDateKey();

    setSettings((prev) => {
      const updated: AutoXlsSettings = {
        ...prev,
        lastRunIso: nowIso,
        lastAutoDateKey: isAutomated ? todayKey : prev.lastAutoDateKey,
      };
      try {
        window.localStorage.setItem(storageKey, JSON.stringify(updated));
      } catch {
        // Ignore storage error
      }
      return updated;
    });
  };

  const handleExportAllPdf = async () => {
    if (reports.length === 0 || exportingFormat) return;
    setExportingFormat("pdf");
    try {
      const sectionLabel =
        role === "supervisor"
          ? t.roleSupervisor
          : getOperatorDisplayName(userSection, lang);
      await exportAllCategoriesPdf({
        reports,
        sectionLabel,
        lang,
        t,
      });
      onNotify(t.toastPdfDownloaded);
    } finally {
      setExportingFormat(null);
    }
  };

  const handleExportAllPpt = async () => {
    if (reports.length === 0 || exportingFormat) return;
    setExportingFormat("pptx");
    try {
      const sectionLabel =
        role === "supervisor"
          ? t.roleSupervisor
          : getOperatorDisplayName(userSection, lang);
      await exportAllCategoriesPpt({
        reports,
        sectionLabel,
        lang,
        t,
      });
      onNotify(t.toastPptDownloaded);
    } finally {
      setExportingFormat(null);
    }
  };

  const handleRunAiFinalAction = async (
    action: "live" | "ppt" | "pdf" | "gsheet"
  ) => {
    if (aiDeckBusy) return;
    const selectedTpl = aiFormSourceId
      ? templates.find((tpl) => tpl.id === aiFormSourceId)
      : undefined;
    if (reports.length === 0 && !selectedTpl) return;

    setAiDeckError(null);
    setAiDeckBusy(action);
    try {
      const sectionLabel =
        role === "supervisor"
          ? `${t.roleSupervisor} (${getOperatorDisplayName(userSection, lang)})`
          : getOperatorDisplayName(userSection, lang);

      const attachments = [];
      let formTitle = sectionLabel;
      if (selectedTpl) {
        formTitle = selectedTpl.name;
        const wb = XLSX.read(selectedTpl.binary, { type: "array" });
        const sections: string[] = [];
        for (const sName of wb.SheetNames.slice(0, 5)) {
          const ws = wb.Sheets[sName];
          if (!ws) continue;
          sections.push(`--- Sheet: ${sName} ---\n${XLSX.utils.sheet_to_csv(ws, { blankrows: false })}`);
        }
        attachments.push({
          id: selectedTpl.id,
          kind: "excel" as const,
          name: selectedTpl.name,
          extractedText: sections.join("\n\n").slice(0, 42000),
        });
      }

      const deck = await generateAiFinalReportDeck({
        reports,
        attachments,
        sectionLabel,
        formTitle,
        lang,
      });

      if (action === "live") {
        onOpenLivePresentation(deck);
      } else if (action === "ppt") {
        await exportAiDeckToPptx(deck, lang, t, "ai-final-presentation");
        onNotify(t.toastPptDownloaded);
      } else if (action === "pdf") {
        await exportAiDeckToPdf(deck, lang, t, "ai-final-report");
        onNotify(t.toastPdfDownloaded);
      } else if (action === "gsheet") {
        const linked = await createLinkedGoogleSheetFromDeck(deck, lang);
        onLinkedSheetCreated(linked);
        onNotify(t.toastGoogleSheetLinked);
      }
    } catch (err) {
      setAiDeckError(
        err instanceof Error ? err.message : "Unable to generate AI final report."
      );
    } finally {
      setAiDeckBusy(null);
    }
  };

  const handleCopyLinkedUrl = async () => {
    if (!linkedGoogleSheet?.spreadsheetUrl) return;
    try {
      await navigator.clipboard.writeText(linkedGoogleSheet.spreadsheetUrl);
      setCopiedLinkedUrl(true);
      window.setTimeout(() => setCopiedLinkedUrl(false), 1800);
    } catch {
      // Clipboard unavailable
    }
  };

  useEffect(() => {
    if (!settings.enabled) return;

    const checkSchedule = () => {
      if (reportsRef.current.length === 0) return;
      const now = new Date();
      const todayKey = getLocalDateKey(now);
      const currentHHMM = getCurrentTimeHHMM(now);
      if (
        settings.lastAutoDateKey !== todayKey &&
        currentHHMM >= settings.scheduleTime
      ) {
        runFullExport(true);
      }
    };

    checkSchedule();
    const interval = window.setInterval(checkSchedule, 30000);
    return () => window.clearInterval(interval);
  }, [
    settings.enabled,
    settings.scheduleTime,
    settings.lastAutoDateKey,
    settings.autoTemplateId,
    reports.length,
  ]);

  const handleUploadTemplate = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    setTemplateError(null);
    const lowerName = file.name.toLowerCase();
    if (
      !lowerName.endsWith(".xlsx") &&
      !lowerName.endsWith(".xls") &&
      !lowerName.endsWith(".ods")
    ) {
      setTemplateError(t.tplErrorInvalid);
      return;
    }

    setUploadingTemplate(true);
    try {
      const parsed = await parseTemplateWorkbook(file, userId);
      await saveXlsTemplate(parsed);
      setTemplates((prev) => [parsed, ...prev]);
      setEditingTemplateId(parsed.id);
      onNotify(t.toastTemplateSaved);
    } catch (err) {
      setTemplateError(
        err instanceof Error ? err.message : t.tplErrorInvalid
      );
    } finally {
      setUploadingTemplate(false);
    }
  };

  const updateTemplate = async (updated: SavedXlsTemplate) => {
    const stamped: SavedXlsTemplate = {
      ...updated,
      updatedAt: new Date().toISOString(),
    };
    setTemplates((prev) =>
      prev.map((item) => (item.id === stamped.id ? stamped : item))
    );
    await saveXlsTemplate(stamped).catch(() => {
      // Ignore IndexedDB error
    });
  };

  const handleDeleteTemplate = async (tplId: string) => {
    setTemplates((prev) => prev.filter((item) => item.id !== tplId));
    if (editingTemplateId === tplId) {
      setEditingTemplateId(null);
    }
    if (cellEditorTemplateId === tplId) {
      setCellEditorTemplateId(null);
    }
    if (settings.autoTemplateId === tplId) {
      persistSettings({ ...settings, autoTemplateId: "" });
    }
    await deleteXlsTemplate(tplId).catch(() => {
      // Ignore IndexedDB error
    });
    onNotify(t.toastTemplateDeleted);
  };

  const handleCreateFromWorkspace = async () => {
    setTemplateError(null);
    try {
      const sectionLabel =
        role === "supervisor"
          ? t.roleSupervisor
          : getOperatorDisplayName(userSection, lang);
      const buffer = buildAllCategoriesWorkbookBuffer({
        reports,
        sectionLabel,
        lang,
        t,
      });
      const stamp = new Date().toISOString().slice(0, 10);
      const tpl = createTemplateFromBuffer(
        buffer,
        `office-register-${stamp}.xlsx`,
        userId
      );
      await saveXlsTemplate(tpl);
      setTemplates((prev) => [tpl, ...prev]);
      setCellEditorTemplateId(tpl.id);
      onNotify(t.toastTemplateSaved);
    } catch (err) {
      setTemplateError(
        err instanceof Error ? err.message : t.tplErrorInvalid
      );
    }
  };

  const handleCreateBlankFormat = async () => {
    setTemplateError(null);
    try {
      const buffer = createBlankAutoCalculatedWorkbook(lang);
      const stamp = new Date().toISOString().slice(0, 10);
      const tpl = createTemplateFromBuffer(
        buffer,
        `auto-sheet-${stamp}.xlsx`,
        userId
      );
      await saveXlsTemplate(tpl);
      setTemplates((prev) => [tpl, ...prev]);
      setCellEditorTemplateId(tpl.id);
      onNotify(t.toastTemplateSaved);
    } catch (err) {
      setTemplateError(
        err instanceof Error ? err.message : t.tplErrorInvalid
      );
    }
  };

  const handleCreatePmajayFormat = async () => {
    setTemplateError(null);
    try {
      const { binary, cellRules, extractedRowCount } =
        createPmajayCollectorWorkbook(reports);
      const baseTpl = createTemplateFromBuffer(
        binary,
        "PMAJAY-Works-Collector-Review-24-07-2026.xlsx",
        userId
      );
      const { columns } = detectSheetColumns(binary, "PMAJAY_Review", 3);
      const tpl: SavedXlsTemplate = {
        ...baseTpl,
        name: "PMAJAY Collector Review (EE / 24-07-2026)",
        targetSheet: "PMAJAY_Review",
        headerRow: 3,
        startRow: 6,
        columns,
        cellRules,
      };
      await saveXlsTemplate(tpl);
      setTemplates((prev) => [tpl, ...prev]);
      setCellEditorTemplateId(tpl.id);
      onNotify(
        extractedRowCount > 0
          ? t.toastPmajayExtracted(extractedRowCount)
          : t.toastPmajayCreated
      );
    } catch (err) {
      setTemplateError(
        err instanceof Error ? err.message : t.tplErrorInvalid
      );
    }
  };

  const handleFillDownloadTemplate = (tpl: SavedXlsTemplate) => {
    if (reports.length === 0) return;
    try {
      const count = fillAndDownloadTemplate(tpl, reports, lang, t);
      onNotify(t.toastTemplateDownloaded(tpl.name, count));
    } catch (err) {
      setTemplateError(
        err instanceof Error ? err.message : t.tplErrorInvalid
      );
    }
  };

  const activeCellEditorTemplate = templates.find(
    (tpl) => tpl.id === cellEditorTemplateId
  );

  const categoryOptions: Array<{ value: "all" | EntryType; label: string }> = [
    { value: "all", label: t.tplCategoryAll },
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
  ];

  const fieldOptions: Array<{ value: TemplateFieldKey; label: string }> = [
    { value: "none", label: t.tplFieldNone },
    { value: "sNo", label: t.printColSNo },
    { value: "refNo", label: t.printColRefNo },
    { value: "section", label: t.printColSection },
    { value: "department", label: t.printColDept },
    { value: "workType", label: t.printColWorkType },
    { value: "details", label: t.printColDetails },
    { value: "workRecordedDate", label: t.lblWorkRecordedDate },
    { value: "workCheckMeasuredDate", label: t.lblWorkCheckMeasuredDate },
    { value: "qaQcDate", label: t.lblQaQcDate },
    { value: "status", label: t.printColStatus },
    { value: "entryType", label: t.tplFieldCategory },
    { value: "logged", label: t.printColLogged },
  ];

  const todayKey = getLocalDateKey();
  const completedToday = settings.lastAutoDateKey === todayKey;

  return (
    <section className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <FileSpreadsheet className="w-4 h-4 text-emerald-700 shrink-0" />
            <h2 className="text-base font-semibold text-slate-900 tracking-tight">
              {t.autoXlsTitle}
            </h2>
          </div>
          <p className="text-xs text-slate-500 mt-1 leading-relaxed">
            {t.autoXlsSubtitle}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => runFullExport(false)}
            disabled={reports.length === 0}
            className="min-h-[42px] px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-45 disabled:pointer-events-none text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"
          >
            <Download className="w-3.5 h-3.5 shrink-0" />
            <span>{t.autoXlsDownloadNow}</span>
          </button>

          <button
            type="button"
            onClick={handleExportAllPdf}
            disabled={reports.length === 0 || exportingFormat !== null}
            className="min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-45 disabled:pointer-events-none text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"
          >
            <FileDown className="w-3.5 h-3.5 text-rose-700 shrink-0" />
            <span>
              {exportingFormat === "pdf" ? t.exportingLabel : t.autoPdfDownloadNow}
            </span>
          </button>

          <button
            type="button"
            onClick={handleExportAllPpt}
            disabled={reports.length === 0 || exportingFormat !== null}
            className="min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-45 disabled:pointer-events-none text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"
          >
            <Presentation className="w-3.5 h-3.5 text-amber-700 shrink-0" />
            <span>
              {exportingFormat === "pptx" ? t.exportingLabel : t.autoPptDownloadNow}
            </span>
          </button>
        </div>
      </div>

      {/* AI Final Report -> Live PPT, PPT, PDF & Linked Google Sheet */}
      <div className="p-3.5 rounded-xl border border-indigo-200 bg-indigo-50/60 space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-indigo-700 shrink-0" />
              <h3 className="text-xs sm:text-sm font-bold text-indigo-950">
                {t.aiFinalBarTitle}
              </h3>
            </div>
            <p className="text-[11px] text-indigo-900/80 mt-0.5 leading-relaxed">
              {t.aiFinalBarSubtitle}
            </p>
          </div>

          {templates.length > 0 && (
            <select
              aria-label={t.tplAutoFormatLabel}
              value={aiFormSourceId}
              onChange={(e) => setAiFormSourceId(e.target.value)}
              className="min-h-[34px] max-w-[240px] px-2.5 py-1 rounded-lg border border-indigo-200 bg-white text-xs text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"
            >
              <option value="">{t.tplDefaultWorkbook}</option>
              {templates.map((tpl) => (
                <option key={tpl.id} value={tpl.id}>
                  {tpl.name}
                </option>
              ))}
            </select>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={(reports.length === 0 && !aiFormSourceId) || aiDeckBusy !== null}
            onClick={() => void handleRunAiFinalAction("live")}
            className="min-h-[38px] px-3 py-1.5 rounded-lg bg-indigo-700 hover:bg-indigo-800 disabled:opacity-45 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
          >
            <Presentation className="w-3.5 h-3.5 shrink-0" />
            <span>
              {aiDeckBusy === "live" ? t.aiAnalyzingPreparing : t.aiPrepareLivePptBtn}
            </span>
          </button>

          <button
            type="button"
            disabled={(reports.length === 0 && !aiFormSourceId) || aiDeckBusy !== null}
            onClick={() => void handleRunAiFinalAction("ppt")}
            className="min-h-[38px] px-3 py-1.5 rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 disabled:opacity-45 text-amber-950 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
          >
            <Presentation className="w-3.5 h-3.5 text-amber-700 shrink-0" />
            <span>
              {aiDeckBusy === "ppt" ? t.aiAnalyzingPreparing : t.aiPreparePptBtn}
            </span>
          </button>

          <button
            type="button"
            disabled={(reports.length === 0 && !aiFormSourceId) || aiDeckBusy !== null}
            onClick={() => void handleRunAiFinalAction("pdf")}
            className="min-h-[38px] px-3 py-1.5 rounded-lg border border-rose-300 bg-rose-50 hover:bg-rose-100 disabled:opacity-45 text-rose-950 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
          >
            <FileDown className="w-3.5 h-3.5 text-rose-700 shrink-0" />
            <span>
              {aiDeckBusy === "pdf" ? t.aiAnalyzingPreparing : t.aiPreparePdfBtn}
            </span>
          </button>

          <button
            type="button"
            disabled={(reports.length === 0 && !aiFormSourceId) || aiDeckBusy !== null}
            onClick={() => void handleRunAiFinalAction("gsheet")}
            className="min-h-[38px] px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:opacity-45 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
          >
            <Table2 className="w-3.5 h-3.5 shrink-0" />
            <span>
              {aiDeckBusy === "gsheet"
                ? t.creatingGoogleSheet
                : t.aiPrepareGoogleSheetBtn}
            </span>
          </button>
        </div>

        {aiDeckError && (
          <p className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
            {aiDeckError}
          </p>
        )}

        {linkedGoogleSheet && (
          <div className="p-2.5 rounded-lg border border-emerald-300 bg-emerald-50 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="min-w-0 flex items-center gap-2 text-emerald-950">
              <Table2 className="w-4 h-4 text-emerald-700 shrink-0" />
              <div className="min-w-0">
                <p className="font-semibold truncate">
                  {t.linkedSheetTag}: {linkedGoogleSheet.title}
                </p>
                <p className="text-[11px] text-emerald-700 truncate">
                  {linkedGoogleSheet.spreadsheetUrl}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => void handleCopyLinkedUrl()}
                className="min-h-[32px] px-2.5 py-1 rounded-md border border-emerald-300 bg-white hover:bg-emerald-100 text-emerald-900 text-[11px] font-semibold inline-flex items-center gap-1"
              >
                {copiedLinkedUrl ? (
                  <Check className="w-3 h-3" />
                ) : (
                  <Copy className="w-3 h-3" />
                )}
                <span>{copiedLinkedUrl ? t.assistantCopied : t.copySheetLinkBtn}</span>
              </button>
              <a
                href={linkedGoogleSheet.spreadsheetUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[32px] px-2.5 py-1 rounded-md bg-emerald-700 hover:bg-emerald-800 text-white text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap"
              >
                <span>{t.openLinkedSheetBtn}</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
          </div>
        )}
      </div>

      <div className="pt-3 border-t border-slate-100 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <label className="inline-flex items-center gap-2.5 text-xs font-semibold text-slate-800 cursor-pointer">
            <input
              type="checkbox"
              checked={settings.enabled}
              onChange={(e) =>
                persistSettings({
                  ...settings,
                  enabled: e.target.checked,
                })
              }
              className="w-4 h-4 rounded border-slate-300 text-indigo-700 focus:ring-indigo-600"
            />
            <span>{t.autoXlsToggleLabel}</span>
          </label>

          {settings.enabled && (
            <div className="flex flex-wrap items-center gap-2">
              <label
                htmlFor="auto-xls-time"
                className="text-xs text-slate-500 inline-flex items-center gap-1"
              >
                <Clock className="w-3.5 h-3.5 shrink-0" />
                <span>{t.autoXlsTimeLabel}</span>
              </label>
              <input
                id="auto-xls-time"
                type="time"
                value={settings.scheduleTime}
                onChange={(e) =>
                  persistSettings({
                    ...settings,
                    scheduleTime: e.target.value || "17:30",
                  })
                }
                className="min-h-[36px] px-2.5 py-1 rounded-lg border border-slate-300 bg-white text-xs font-mono tabular-nums text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"
              />
            </div>
          )}
        </div>

        {settings.enabled && templates.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <label
              htmlFor="auto-xls-format"
              className="text-xs text-slate-500 shrink-0"
            >
              {t.tplAutoFormatLabel}:
            </label>
            <select
              id="auto-xls-format"
              value={settings.autoTemplateId}
              onChange={(e) =>
                persistSettings({
                  ...settings,
                  autoTemplateId: e.target.value,
                })
              }
              className="min-h-[36px] px-2.5 py-1 rounded-lg border border-slate-300 bg-white text-xs text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"
            >
              <option value="">{t.tplDefaultWorkbook}</option>
              {templates.map((tpl) => (
                <option key={tpl.id} value={tpl.id}>
                  {tpl.name} ({tpl.targetSheet})
                </option>
              ))}
            </select>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 tabular-nums">
          <span>
            {t.autoXlsLastRun}:{" "}
            <strong className="font-medium text-slate-700">
              {settings.lastRunIso
                ? formatDateTime(settings.lastRunIso, lang)
                : t.autoXlsNeverRun}
            </strong>
          </span>
          {settings.enabled && (
            <>
              <span aria-hidden="true">·</span>
              <span className="font-medium text-emerald-700">
                {completedToday
                  ? t.autoXlsCompletedToday
                  : `${t.autoXlsNextScheduled}: ${settings.scheduleTime}`}
              </span>
            </>
          )}
        </div>
      </div>

      {/* Saved Custom XLS Formats / Templates */}
      <div className="pt-4 border-t border-slate-200 space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <h3 className="text-sm font-semibold text-slate-900">
              {t.tplSectionTitle}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
              {t.tplSectionSubtitle}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.xls,.ods"
              onChange={handleUploadTemplate}
              className="hidden"
            />
            <button
              type="button"
              disabled={uploadingTemplate}
              onClick={() => fileInputRef.current?.click()}
              className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-50 text-slate-800 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"
            >
              <Upload className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
              <span>{t.tplUploadBtn}</span>
            </button>

            <button
              type="button"
              disabled={reports.length === 0}
              onClick={handleCreateFromWorkspace}
              className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-45 text-slate-800 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-indigo-700 shrink-0" />
              <span>{t.tplCreateFromWorkspaceBtn}</span>
            </button>

            <button
              type="button"
              onClick={handleCreateBlankFormat}
              className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"
            >
              <Plus className="w-3.5 h-3.5 text-slate-700 shrink-0" />
              <span>{t.tplCreateBlankBtn}</span>
            </button>

            <button
              type="button"
              onClick={handleCreatePmajayFormat}
              className="min-h-[38px] px-3 py-1.5 rounded-xl border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-900 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
              <span>{t.tplCreatePmajayBtn}</span>
            </button>
          </div>
        </div>

        {templateError && (
          <p className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
            {templateError}
          </p>
        )}

        {templates.length === 0 ? (
          <p className="text-xs text-slate-500 bg-slate-50 border border-slate-200 rounded-xl p-3 leading-relaxed">
            {t.tplEmptyHint}
          </p>
        ) : (
          <div className="space-y-2.5">
            {templates.map((tpl) => {
              const isEditing = editingTemplateId === tpl.id;
              return (
                <div
                  key={tpl.id}
                  className="border border-slate-200 rounded-xl bg-slate-50/70 p-3 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-900 truncate">
                        {tpl.name}
                      </p>
                      <div className="flex flex-wrap items-center gap-1.5 mt-1 text-[11px] text-slate-600 tabular-nums">
                        <span className="px-1.5 py-0.5 rounded bg-white border border-slate-200 font-medium">
                          {tpl.targetSheet}
                        </span>
                        <span>·</span>
                        <span>{t.tplSheetsBadge(tpl.sheetNames.length)}</span>
                        <span>·</span>
                        <span className="text-emerald-700 font-medium">
                          {t.tplFormulasBadge(tpl.formulaCount)}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => setCellEditorTemplateId(tpl.id)}
                        className="min-h-[36px] px-2.5 py-1.5 rounded-lg bg-indigo-700 hover:bg-indigo-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"
                      >
                        <Pencil className="w-3.5 h-3.5 shrink-0" />
                        <span>{t.tplEditCellsBtn}</span>
                      </button>

                      <button
                        type="button"
                        disabled={reports.length === 0}
                        onClick={() => handleFillDownloadTemplate(tpl)}
                        className="min-h-[36px] px-2.5 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:opacity-45 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"
                      >
                        <Download className="w-3.5 h-3.5 shrink-0" />
                        <span>{t.tplFillDownloadBtn}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          setEditingTemplateId(isEditing ? null : tpl.id)
                        }
                        className="min-h-[36px] px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-xs font-medium inline-flex items-center gap-1 transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"
                      >
                        <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
                        <span>{isEditing ? t.tplDoneBtn : t.tplConfigureBtn}</span>
                      </button>

                      <button
                        type="button"
                        aria-label={t.tplDeleteLabel}
                        onClick={() => handleDeleteTemplate(tpl.id)}
                        className="min-h-[36px] min-w-[36px] p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200 text-slate-500 inline-flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {isEditing && (
                    <div className="pt-3 border-t border-slate-200 space-y-3 bg-white rounded-lg p-3">
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                        <div>
                          <label className="block text-[11px] font-medium text-slate-600 mb-1">
                            {t.tplSheetLabel}
                          </label>
                          <select
                            value={tpl.targetSheet}
                            onChange={(e) => {
                              const nextSheet = e.target.value;
                              const { columns, detectedHeaderRow } =
                                detectSheetColumns(tpl.binary, nextSheet);
                              updateTemplate({
                                ...tpl,
                                targetSheet: nextSheet,
                                headerRow: detectedHeaderRow,
                                startRow: detectedHeaderRow + 1,
                                columns,
                              });
                            }}
                            className="w-full min-h-[36px] px-2.5 py-1 rounded-lg border border-slate-300 bg-white text-xs text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"
                          >
                            {tpl.sheetNames.map((name) => (
                              <option key={name} value={name}>
                                {name}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label className="block text-[11px] font-medium text-slate-600 mb-1">
                            {t.tplCategoryLabel}
                          </label>
                          <select
                            value={tpl.categoryFilter}
                            onChange={(e) =>
                              updateTemplate({
                                ...tpl,
                                categoryFilter: e.target.value as "all" | EntryType,
                              })
                            }
                            className="w-full min-h-[36px] px-2.5 py-1 rounded-lg border border-slate-300 bg-white text-xs text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"
                          >
                            {categoryOptions.map((opt) => (
                              <option key={opt.value} value={opt.value}>
                                {opt.label}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label className="block text-[11px] font-medium text-slate-600 mb-1">
                            {t.tplHeaderRowLabel}
                          </label>
                          <input
                            type="number"
                            min={1}
                            max={50}
                            value={tpl.headerRow}
                            onChange={(e) => {
                              const rowNum = Math.max(
                                1,
                                Math.min(50, Number(e.target.value) || 1)
                              );
                              const { columns } = detectSheetColumns(
                                tpl.binary,
                                tpl.targetSheet,
                                rowNum
                              );
                              updateTemplate({
                                ...tpl,
                                headerRow: rowNum,
                                startRow: Math.max(tpl.startRow, rowNum + 1),
                                columns,
                              });
                            }}
                            className="w-full min-h-[36px] px-2.5 py-1 rounded-lg border border-slate-300 bg-white text-xs font-mono text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-medium text-slate-600 mb-1">
                            {t.tplStartRowLabel}
                          </label>
                          <input
                            type="number"
                            min={tpl.headerRow + 1}
                            max={100}
                            value={tpl.startRow}
                            onChange={(e) => {
                              const startNum = Math.max(
                                tpl.headerRow + 1,
                                Math.min(100, Number(e.target.value) || tpl.headerRow + 1)
                              );
                              updateTemplate({
                                ...tpl,
                                startRow: startNum,
                              });
                            }}
                            className="w-full min-h-[36px] px-2.5 py-1 rounded-lg border border-slate-300 bg-white text-xs font-mono text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"
                          />
                        </div>
                      </div>

                      {tpl.columns.length > 0 && (
                        <div className="space-y-2">
                          <p className="text-[11px] font-semibold text-slate-700">
                            {t.tplMappingTitle}
                          </p>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-52 overflow-y-auto pr-1">
                            {tpl.columns.map((col) => (
                              <div
                                key={col.colIndex}
                                className="flex items-center justify-between gap-2 text-xs bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5"
                              >
                                <span className="truncate text-slate-700 font-medium">
                                  <span className="font-mono text-slate-400 mr-1">
                                    {col.colLetter}:
                                  </span>
                                  {col.headerLabel}
                                </span>
                                <select
                                  value={col.field}
                                  onChange={(e) => {
                                    const nextField = e.target.value as TemplateFieldKey;
                                    const nextColumns = tpl.columns.map((c) =>
                                      c.colIndex === col.colIndex
                                        ? { ...c, field: nextField }
                                        : c
                                    );
                                    updateTemplate({
                                      ...tpl,
                                      columns: nextColumns,
                                    });
                                  }}
                                  className="min-h-[32px] px-2 py-1 rounded border border-slate-300 bg-white text-xs text-slate-900 max-w-[155px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"
                                >
                                  {fieldOptions.map((opt) => (
                                    <option key={opt.value} value={opt.value}>
                                      {opt.label}
                                    </option>
                                  ))}
                                </select>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      <p className="text-[11px] text-slate-500 leading-relaxed">
                        {t.tplTipNote}
                      </p>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {activeCellEditorTemplate && (
        <XlsEditorModal
          template={activeCellEditorTemplate}
          reports={reports}
          t={t}
          onSave={updateTemplate}
          onClose={() => setCellEditorTemplateId(null)}
          onNotify={onNotify}
        />
      )}
    </section>
  );
};
