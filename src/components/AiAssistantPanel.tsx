import React, { useEffect, useMemo, useRef, useState } from "react";
import * as XLSX from "xlsx";
import {
  AlertCircle,
  Bot,
  Check,
  Copy,
  ExternalLink,
  FileDown,
  FileSpreadsheet,
  FileText,
  Paperclip,
  Presentation,
  RefreshCw,
  RotateCcw,
  SendHorizontal,
  Square,
  Table2,
  X,
} from "lucide-react";
import {
  getGoogleAccessToken,
  requestGoogleSheetsAccessToken,
  setGoogleAccessToken,
} from "../firebase";
import { getOperatorDisplayName } from "../i18n";
import type { TranslationBundle } from "../i18n";
import type {
  AiFinalReportDeck,
  AssistantAttachment,
  AssistantMessage,
  EntryType,
  FieldReport,
  Language,
  LinkedGoogleSheetInfo,
  UserRole,
} from "../types";
import {
  exportAiDeckToPdf,
  exportAiDeckToPptx,
  exportStructuredSheetsToExcel,
  type StructuredExcelSheet,
} from "../utils/exportReports";
import {
  createLinkedGoogleSheetFromDeck,
  generateAiFinalReportDeck,
} from "../utils/aiReportClient";

interface AiAssistantPanelProps {
  open: boolean;
  onClose: () => void;
  lang: Language;
  t: TranslationBundle;
  activeTab: EntryType;
  userSection: string;
  role: UserRole;
  reports: FieldReport[];
  countsByType: Record<EntryType, number>;
  onOpenLivePresentation?: (
    deck: AiFinalReportDeck,
    onLinked?: (info: LinkedGoogleSheetInfo) => void
  ) => void;
  onLinkedSheetCreated?: (info: LinkedGoogleSheetInfo) => void;
  onNotify?: (msg: string) => void;
}

const MAX_FILE_BYTES = 10 * 1024 * 1024;

function getLocalDateKey(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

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

async function parseExcelAttachment(file: File): Promise<AssistantAttachment> {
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
    id: `att-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    kind: "excel",
    name: file.name,
    sizeLabel: formatFileSize(file.size),
    metaSummary: `${sheetNames.length} sheet(s) · ${totalRows} rows`,
    extractedText: sections.join("\n\n").slice(0, 42000),
  };
}

export const AiAssistantPanel: React.FC<AiAssistantPanelProps> = ({
  open,
  onClose,
  lang,
  t,
  activeTab,
  userSection,
  role,
  reports,
  countsByType,
  onOpenLivePresentation,
  onLinkedSheetCreated,
  onNotify,
}) => {
  const [scope, setScope] = useState<"tab" | "all">("all");
  const [messages, setMessages] = useState<AssistantMessage[]>([]);
  const [pendingAttachments, setPendingAttachments] = useState<AssistantAttachment[]>([]);
  const [input, setInput] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [exportingXlsId, setExportingXlsId] = useState<string | null>(null);
  const [deckBusy, setDeckBusy] = useState<{
    msgId: string;
    action: "live" | "ppt" | "pdf" | "gsheet";
  } | null>(null);

  const [sheetsOpen, setSheetsOpen] = useState(false);
  const [sheetUrlInput, setSheetUrlInput] = useState("");
  const [sheetTabInput, setSheetTabInput] = useState("");
  const [sheetLoading, setSheetLoading] = useState(false);
  const [hasSheetToken, setHasSheetToken] = useState(Boolean(getGoogleAccessToken()));

  const abortRef = useRef<AbortController | null>(null);
  const scrollEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const copyTimerRef = useRef<number | null>(null);

  const scopedRecords = useMemo(() => {
    if (scope === "tab") {
      return reports.filter((r) => r.entryType === activeTab);
    }
    return reports;
  }, [reports, scope, activeTab]);

  const activeCategoryLabel = useMemo(() => {
    const map: Record<EntryType, string> = {
      report: t.tabReports,
      file: t.tabFiles,
      mb: t.tabMbs,
      eoat: t.tabEoat,
      letter: t.tabLetters,
      estimate: t.tabEstimates,
      nomination: t.tabNominations,
      tender: t.tabTenders,
      court: t.tabCourt,
      rti: t.tabRti,
      grievance: t.tabGrievance,
    };
    return map[activeTab];
  }, [activeTab, t]);

  useEffect(() => {
    if (open) {
      setHasSheetToken(Boolean(getGoogleAccessToken()));
      window.setTimeout(() => {
        inputRef.current?.focus();
      }, 120);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, streaming]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      if (copyTimerRef.current) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const handleStop = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setStreaming(false);
  };

  const handleClear = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setStreaming(false);
    setErrorMsg(null);
    setMessages([]);
    setPendingAttachments([]);
  };

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      if (copyTimerRef.current) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // Clipboard write unavailable
    }
  };

  const handleExportReplyToXls = async (msgId: string, text: string) => {
    if (!text.trim() || exportingXlsId) return;
    setErrorMsg(null);
    setExportingXlsId(msgId);
    try {
      const response = await fetch("/api/assistant/export-xls", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sourceText: text,
          lang,
        }),
      });
      const json = (await response.json()) as {
        sheets?: StructuredExcelSheet[];
        error?: string;
      };
      if (!response.ok) {
        throw new Error(json.error || `Request failed (${response.status})`);
      }
      if (!Array.isArray(json.sheets) || json.sheets.length === 0) {
        throw new Error("No spreadsheet rows were generated.");
      }
      exportStructuredSheetsToExcel(json.sheets, "dvr-ai-report");
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Failed to generate Excel file.";
      setErrorMsg(msg);
    } finally {
      setExportingXlsId(null);
    }
  };

  const getOrBuildMessageDeck = async (
    msg: AssistantMessage,
    msgIndex: number
  ): Promise<AiFinalReportDeck> => {
    if (msg.deck) return msg.deck;
    const prevUserMsg =
      msgIndex > 0 && messages[msgIndex - 1]?.role === "user"
        ? messages[msgIndex - 1]
        : undefined;
    const sectionLabel =
      role === "supervisor"
        ? `${t.roleSupervisor} (${getOperatorDisplayName(userSection, lang)})`
        : getOperatorDisplayName(userSection, lang);
    const formTitle =
      prevUserMsg?.attachments?.[0]?.name ||
      (scope === "tab" ? activeCategoryLabel : t.assistantScopeAll);

    const deck = await generateAiFinalReportDeck({
      sourceText: msg.text,
      attachments: prevUserMsg?.attachments,
      reports: scopedRecords,
      sectionLabel,
      formTitle,
      lang,
    });

    setMessages((prev) =>
      prev.map((m) => (m.id === msg.id ? { ...m, deck } : m))
    );
    return deck;
  };

  const handleMessageDeckAction = async (
    msg: AssistantMessage,
    msgIndex: number,
    action: "live" | "ppt" | "pdf" | "gsheet"
  ) => {
    if (deckBusy || streaming) return;
    setErrorMsg(null);
    setDeckBusy({ msgId: msg.id, action });
    try {
      const deck = await getOrBuildMessageDeck(msg, msgIndex);
      if (action === "live") {
        onOpenLivePresentation?.(deck, (info) => {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === msg.id
                ? { ...m, deck: { ...(m.deck ?? deck), linkedGoogleSheet: info } }
                : m
            )
          );
          onLinkedSheetCreated?.(info);
        });
      } else if (action === "ppt") {
        await exportAiDeckToPptx(deck, lang, t, "dvr-ai-presentation");
        onNotify?.(t.toastPptDownloaded);
      } else if (action === "pdf") {
        await exportAiDeckToPdf(deck, lang, t, "dvr-ai-report");
        onNotify?.(t.toastPdfDownloaded);
      } else if (action === "gsheet") {
        const info = await createLinkedGoogleSheetFromDeck(deck, lang);
        setHasSheetToken(true);
        setMessages((prev) =>
          prev.map((m) =>
            m.id === msg.id
              ? { ...m, deck: { ...(m.deck ?? deck), linkedGoogleSheet: info } }
              : m
          )
        );
        onLinkedSheetCreated?.(info);
        onNotify?.(t.toastGoogleSheetLinked);
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Unable to prepare AI final report."
      );
    } finally {
      setDeckBusy(null);
    }
  };

  const handlePrepareDirectFromForm = async () => {
    if (deckBusy || streaming) return;
    if (pendingAttachments.length === 0 && scopedRecords.length === 0) return;
    setErrorMsg(null);
    setDeckBusy({ msgId: "__composer__", action: "live" });
    try {
      const sectionLabel =
        role === "supervisor"
          ? `${t.roleSupervisor} (${getOperatorDisplayName(userSection, lang)})`
          : getOperatorDisplayName(userSection, lang);
      const formTitle =
        pendingAttachments[0]?.name ||
        (scope === "tab" ? activeCategoryLabel : t.assistantScopeAll);
      const deck = await generateAiFinalReportDeck({
        sourceText: input.trim() || undefined,
        attachments: pendingAttachments,
        reports: scopedRecords,
        sectionLabel,
        formTitle,
        lang,
      });
      onOpenLivePresentation?.(deck, (info) => {
        setHasSheetToken(true);
        onLinkedSheetCreated?.(info);
      });
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Unable to prepare AI Live Presentation."
      );
    } finally {
      setDeckBusy(null);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (files.length === 0) return;
    setErrorMsg(null);

    const added: AssistantAttachment[] = [];
    for (const file of files.slice(0, 3)) {
      if (file.size > MAX_FILE_BYTES) {
        setErrorMsg(t.assistantFileTooLarge);
        continue;
      }

      const lower = file.name.toLowerCase();
      if (file.type === "application/pdf" || lower.endsWith(".pdf")) {
        const base64Data = await readFileAsBase64(file);
        added.push({
          id: `att-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          kind: "pdf",
          name: file.name,
          sizeLabel: formatFileSize(file.size),
          mimeType: "application/pdf",
          base64Data,
          metaSummary: `PDF · ${formatFileSize(file.size)}`,
        });
      } else if (
        lower.endsWith(".xls") ||
        lower.endsWith(".xlsx") ||
        lower.endsWith(".ods") ||
        lower.endsWith(".csv") ||
        file.type.includes("spreadsheet") ||
        file.type.includes("excel") ||
        file.type === "text/csv"
      ) {
        try {
          const parsed = await parseExcelAttachment(file);
          added.push(parsed);
        } catch (err) {
          setErrorMsg(
            err instanceof Error ? err.message : t.assistantUnsupportedFile
          );
        }
      } else {
        setErrorMsg(t.assistantUnsupportedFile);
      }
    }

    if (added.length > 0) {
      setPendingAttachments((prev) => [...prev, ...added].slice(0, 5));
    }
  };

  const handleConnectGoogleSheets = async () => {
    setErrorMsg(null);
    setSheetLoading(true);
    try {
      await requestGoogleSheetsAccessToken(true);
      setHasSheetToken(true);
    } catch (err) {
      const msg = err instanceof Error ? err.message : t.assistantSheetError;
      setErrorMsg(msg);
    } finally {
      setSheetLoading(false);
    }
  };

  const handleImportGoogleSheet = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sheetUrlInput.trim() || sheetLoading) return;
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

      const imported: AssistantAttachment = {
        id: `sheet-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        kind: "google_sheet",
        name: data.title || "Google Sheet",
        metaSummary: `${data.loadedSheets?.length ?? 1} tab(s) · ${data.rowCount ?? 0} rows`,
        extractedText: data.extractedText || "",
      };

      setPendingAttachments((prev) => [...prev, imported].slice(0, 5));
      setSheetUrlInput("");
      setSheetTabInput("");
      setSheetsOpen(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : t.assistantSheetError);
    } finally {
      setSheetLoading(false);
    }
  };

  const removePendingAttachment = (id: string) => {
    setPendingAttachments((prev) => prev.filter((a) => a.id !== id));
  };

  const sendMessage = async (
    promptText: string,
    baseMessages?: AssistantMessage[],
    explicitAttachments?: AssistantAttachment[]
  ) => {
    const attachmentsToSend = explicitAttachments ?? pendingAttachments;
    const trimmed =
      promptText.trim() ||
      (attachmentsToSend.length > 0 ? t.assistantAnalyzePromptDefault : "");

    if ((!trimmed && attachmentsToSend.length === 0) || streaming) return;

    setErrorMsg(null);
    const historySource = baseMessages ?? messages;

    const userMsg: AssistantMessage = {
      id: `user-${Date.now()}`,
      role: "user",
      text: trimmed,
      attachments: attachmentsToSend.length > 0 ? attachmentsToSend : undefined,
      createdAt: new Date().toISOString(),
    };
    const modelMsgId = `model-${Date.now() + 1}`;
    const placeholderModelMsg: AssistantMessage = {
      id: modelMsgId,
      role: "model",
      text: "",
      createdAt: new Date().toISOString(),
    };

    const nextThread = [...historySource, userMsg];
    setMessages([...nextThread, placeholderModelMsg]);
    if (!explicitAttachments) {
      setPendingAttachments([]);
    }
    setInput("");
    setStreaming(true);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const response = await fetch("/api/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          messages: nextThread.map((m) => ({
            role: m.role,
            text: m.text,
            attachments: m.attachments?.map((a) => ({
              kind: a.kind,
              name: a.name,
              mimeType: a.mimeType,
              base64Data: a.base64Data,
              extractedText: a.extractedText,
            })),
          })),
          lang,
          scope,
          context: {
            activeTab,
            userSection:
              role === "supervisor"
                ? `Supervisor (${getOperatorDisplayName(userSection, lang)})`
                : getOperatorDisplayName(userSection, lang),
            role,
            dateKey: getLocalDateKey(),
            countsByType,
            reports: scopedRecords,
          },
        }),
      });

      if (!response.ok) {
        let serverError = `Request failed (${response.status})`;
        try {
          const errJson = (await response.json()) as { error?: string };
          if (errJson.error) serverError = errJson.error;
        } catch {
          // Non-JSON response
        }
        throw new Error(serverError);
      }

      const contentType = response.headers.get("content-type") || "";
      if (!contentType.includes("text/event-stream") || !response.body) {
        const json = (await response.json()) as { text?: string; error?: string };
        if (json.error) throw new Error(json.error);
        setMessages((prev) =>
          prev.map((m) =>
            m.id === modelMsgId ? { ...m, text: json.text || "" } : m
          )
        );
        return;
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const events = buffer.split("\n\n");
        buffer = events.pop() ?? "";

        for (const evt of events) {
          const lines = evt.split("\n");
          for (const line of lines) {
            if (!line.startsWith("data:")) continue;
            const payload = line.slice(5).trim();
            if (!payload || payload === "[DONE]") continue;

            const parsed = JSON.parse(payload) as {
              text?: string;
              error?: string;
            };
            if (parsed.error) {
              throw new Error(parsed.error);
            }
            if (parsed.text) {
              const delta = parsed.text;
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === modelMsgId ? { ...m, text: m.text + delta } : m
                )
              );
            }
          }
        }
      }
    } catch (err) {
      if (controller.signal.aborted) {
        setMessages((prev) =>
          prev.filter((m) => m.id !== modelMsgId || m.text.trim().length > 0)
        );
        return;
      }
      const msg = err instanceof Error ? err.message : "Failed to reach DVR AI.";
      setErrorMsg(msg);
      setMessages((prev) =>
        prev.filter((m) => m.id !== modelMsgId || m.text.trim().length > 0)
      );
    } finally {
      abortRef.current = null;
      setStreaming(false);
    }
  };

  const handleRetry = () => {
    const lastUserIndex = [...messages]
      .reverse()
      .findIndex((m) => m.role === "user");
    if (lastUserIndex === -1) return;
    const actualIndex = messages.length - 1 - lastUserIndex;
    const target = messages[actualIndex];
    const priorMessages = messages.slice(0, actualIndex);
    void sendMessage(target.text, priorMessages, target.attachments ?? []);
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void sendMessage(input);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      void sendMessage(input);
    }
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ai-assistant-title"
    >
      {/* Backdrop */}
      <button
        type="button"
        aria-label={t.assistantCloseBtn}
        onClick={onClose}
        className="fixed inset-0 bg-slate-900/40 backdrop-blur-[2px] transition-opacity"
      />

      {/* Slide-over Drawer */}
      <aside className="relative z-10 w-full max-w-lg h-dvh bg-white border-l border-slate-200 flex flex-col shadow-2xl">
        {/* Drawer Header */}
        <div className="px-5 py-4 border-b border-slate-200 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Bot className="w-5 h-5 text-slate-900 shrink-0" />
              <h2
                id="ai-assistant-title"
                className="text-base font-bold text-slate-900 tracking-tight truncate"
              >
                {t.assistantTitle}
              </h2>
            </div>
            <p className="text-xs text-slate-500 mt-1 leading-relaxed">
              {t.assistantSubtitle}
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs text-slate-600 tabular-nums">
              <span>{getOperatorDisplayName(userSection, lang)}</span>
              <span aria-hidden="true">·</span>
              <span>
                {scope === "tab" ? activeCategoryLabel : t.assistantScopeAll}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono font-medium text-slate-800">
                {t.assistantRecordsLabel(scopedRecords.length)}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {messages.length > 0 && (
              <button
                type="button"
                onClick={handleClear}
                title={t.assistantClearBtn}
                className="min-h-[40px] px-2.5 py-2 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-medium text-slate-700 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"
              >
                <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden sm:inline">{t.assistantClearBtn}</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label={t.assistantCloseBtn}
              className="min-h-[40px] min-w-[40px] rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-600 hover:text-slate-900 inline-flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Context Scope Switcher */}
        <div className="px-5 py-2.5 border-b border-slate-200 bg-slate-50/70 flex items-center justify-between gap-3">
          <div
            role="group"
            aria-label="DVR AI Context Scope"
            className="inline-grid grid-cols-2 gap-1 p-1 bg-slate-200/75 rounded-lg w-full"
          >
            <button
              type="button"
              onClick={() => setScope("all")}
              className={`min-h-[36px] px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 ${
                scope === "all"
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              {t.assistantScopeAll} ({reports.length})
            </button>
            <button
              type="button"
              onClick={() => setScope("tab")}
              className={`min-h-[36px] px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap truncate focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 ${
                scope === "tab"
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              {activeCategoryLabel} ({countsByType[activeTab] ?? 0})
            </button>
          </div>
        </div>

        {/* Message Stream */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {messages.length === 0 ? (
            <div className="py-4 space-y-5">
              <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-1.5">
                <h3 className="text-sm font-semibold text-slate-900">
                  {t.assistantEmptyTitle}
                </h3>
                <p className="text-xs text-slate-600 leading-relaxed">
                  {t.assistantEmptyDesc}
                </p>
              </div>

              <div className="space-y-2">
                {t.assistantPrompts.map((item, idx) => (
                  <button
                    key={idx}
                    type="button"
                    disabled={streaming}
                    onClick={() => void sendMessage(item.prompt)}
                    className="w-full text-left px-4 py-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 hover:border-slate-300 transition-colors flex items-center justify-between gap-3 group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"
                  >
                    <span className="text-xs font-semibold text-slate-800 group-hover:text-slate-950">
                      {item.label}
                    </span>
                    <SendHorizontal className="w-3.5 h-3.5 text-slate-400 group-hover:text-slate-700 shrink-0" />
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((msg, idx) => {
              const isUser = msg.role === "user";
              const isLastModel =
                !isUser && idx === messages.length - 1 && streaming;

              if (isUser) {
                return (
                  <div key={msg.id} className="flex flex-col items-end gap-1.5">
                    {msg.attachments && msg.attachments.length > 0 && (
                      <div className="flex flex-wrap justify-end gap-1.5 max-w-[85%]">
                        {msg.attachments.map((att) => (
                          <div
                            key={att.id}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-slate-200 bg-slate-50 text-[11px] font-medium text-slate-700"
                          >
                            {att.kind === "pdf" ? (
                              <FileText className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                            ) : (
                              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                            )}
                            <span className="truncate max-w-[180px]">{att.name}</span>
                          </div>
                        ))}
                      </div>
                    )}
                    <div className="max-w-[85%] rounded-2xl rounded-br-sm bg-slate-900 text-white px-4 py-2.5 text-sm leading-relaxed whitespace-pre-wrap break-words">
                      {msg.text}
                    </div>
                  </div>
                );
              }

              return (
                <div key={msg.id} className="flex flex-col items-start gap-1.5">
                  <div className="w-full rounded-2xl rounded-bl-sm bg-slate-50 border border-slate-200 px-4 py-3 text-sm text-slate-900 leading-relaxed whitespace-pre-wrap break-words">
                    {msg.text ? (
                      msg.text
                    ) : isLastModel ? (
                      <span className="text-xs text-slate-500">
                        {t.assistantThinking}
                      </span>
                    ) : null}
                  </div>
                  {msg.text && !isLastModel && (
                    <div className="space-y-2 w-full">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void handleCopy(msg.id, msg.text)}
                          className="px-2 py-1 rounded-md text-[11px] font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 inline-flex items-center gap-1 transition-colors"
                        >
                          {copiedId === msg.id ? (
                            <>
                              <Check className="w-3 h-3 text-emerald-600" />
                              <span className="text-emerald-700">
                                {t.assistantCopied}
                              </span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3 h-3" />
                              <span>{t.assistantCopyBtn}</span>
                            </>
                          )}
                        </button>

                        <button
                          type="button"
                          disabled={exportingXlsId !== null || deckBusy !== null}
                          onClick={() => void handleExportReplyToXls(msg.id, msg.text)}
                          className="px-2 py-1 rounded-md text-[11px] font-medium text-emerald-700 hover:text-emerald-900 hover:bg-emerald-50 disabled:opacity-50 inline-flex items-center gap-1 transition-colors"
                        >
                          <FileSpreadsheet className="w-3 h-3 shrink-0" />
                          <span>
                            {exportingXlsId === msg.id
                              ? t.assistantExportingXls
                              : t.assistantExportXlsBtn}
                          </span>
                        </button>

                        <button
                          type="button"
                          disabled={deckBusy !== null}
                          onClick={() => void handleMessageDeckAction(msg, idx, "live")}
                          className="px-2 py-1 rounded-md text-[11px] font-semibold bg-indigo-50 text-indigo-800 hover:bg-indigo-100 disabled:opacity-50 inline-flex items-center gap-1 transition-colors"
                        >
                          <Presentation className="w-3 h-3 shrink-0" />
                          <span>
                            {deckBusy?.msgId === msg.id && deckBusy.action === "live"
                              ? t.aiAnalyzingPreparing
                              : t.assistantLivePptBtn}
                          </span>
                        </button>

                        <button
                          type="button"
                          disabled={deckBusy !== null}
                          onClick={() => void handleMessageDeckAction(msg, idx, "ppt")}
                          className="px-2 py-1 rounded-md text-[11px] font-medium text-amber-800 hover:bg-amber-50 disabled:opacity-50 inline-flex items-center gap-1 transition-colors"
                        >
                          <Presentation className="w-3 h-3 shrink-0" />
                          <span>
                            {deckBusy?.msgId === msg.id && deckBusy.action === "ppt"
                              ? t.exportingLabel
                              : t.assistantPptBtn}
                          </span>
                        </button>

                        <button
                          type="button"
                          disabled={deckBusy !== null}
                          onClick={() => void handleMessageDeckAction(msg, idx, "pdf")}
                          className="px-2 py-1 rounded-md text-[11px] font-medium text-rose-700 hover:bg-rose-50 disabled:opacity-50 inline-flex items-center gap-1 transition-colors"
                        >
                          <FileDown className="w-3 h-3 shrink-0" />
                          <span>
                            {deckBusy?.msgId === msg.id && deckBusy.action === "pdf"
                              ? t.exportingLabel
                              : t.assistantPdfBtn}
                          </span>
                        </button>

                        <button
                          type="button"
                          disabled={deckBusy !== null}
                          onClick={() => void handleMessageDeckAction(msg, idx, "gsheet")}
                          className="px-2 py-1 rounded-md text-[11px] font-medium text-emerald-800 bg-emerald-50 hover:bg-emerald-100 disabled:opacity-50 inline-flex items-center gap-1 transition-colors"
                        >
                          <Table2 className="w-3 h-3 shrink-0" />
                          <span>
                            {deckBusy?.msgId === msg.id && deckBusy.action === "gsheet"
                              ? t.creatingGoogleSheet
                              : t.assistantGoogleSheetBtn}
                          </span>
                        </button>
                      </div>

                      {msg.deck?.linkedGoogleSheet && (
                        <div className="p-2.5 rounded-xl border border-emerald-200 bg-emerald-50/80 flex flex-wrap items-center justify-between gap-2 text-xs">
                          <div className="min-w-0 flex items-center gap-2 text-emerald-950">
                            <Table2 className="w-4 h-4 text-emerald-700 shrink-0" />
                            <div className="min-w-0">
                              <p className="font-semibold truncate">
                                {msg.deck.linkedGoogleSheet.title}
                              </p>
                              <p className="text-[11px] text-emerald-700 truncate">
                                {msg.deck.linkedGoogleSheet.spreadsheetUrl}
                              </p>
                            </div>
                          </div>
                          <a
                            href={msg.deck.linkedGoogleSheet.spreadsheetUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-2.5 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                          >
                            <span>{t.openLinkedSheetBtn}</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })
          )}

          {errorMsg && (
            <div
              role="alert"
              className="p-3.5 rounded-xl border border-rose-200 bg-rose-50 space-y-2.5"
            >
              <div className="flex items-start gap-2 text-xs text-rose-800 leading-relaxed">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
                <span>
                  {t.assistantErrorPrefix} {errorMsg}
                </span>
              </div>
              {messages.some((m) => m.role === "user") && (
                <button
                  type="button"
                  onClick={handleRetry}
                  className="min-h-[36px] px-3 py-1.5 rounded-lg bg-white border border-rose-200 hover:bg-rose-100 text-xs font-semibold text-rose-800 inline-flex items-center gap-1.5 transition-colors"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>{t.assistantRetryBtn}</span>
                </button>
              )}
            </div>
          )}

          <div ref={scrollEndRef} />
        </div>

        {/* Attachment & Composer Area */}
        <div className="p-4 border-t border-slate-200 bg-white space-y-3">
          {/* Google Sheets Import Panel */}
          {sheetsOpen && (
            <form
              onSubmit={handleImportGoogleSheet}
              className="p-3 rounded-xl border border-slate-200 bg-slate-50 space-y-2.5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-900 inline-flex items-center gap-1.5">
                  <Table2 className="w-3.5 h-3.5 text-emerald-700" />
                  <span>{t.assistantGoogleSheetsBtn}</span>
                </span>
                <button
                  type="button"
                  onClick={() => setSheetsOpen(false)}
                  aria-label={t.assistantCloseBtn}
                  className="p-1 text-slate-500 hover:text-slate-900 rounded"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              {!hasSheetToken && (
                <button
                  type="button"
                  onClick={() => void handleConnectGoogleSheets()}
                  disabled={sheetLoading}
                  className="w-full min-h-[40px] px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-800 inline-flex items-center justify-center gap-2 transition-colors"
                >
                  <svg className="w-4 h-4 shrink-0" viewBox="0 0 48 48" aria-hidden="true">
                    <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
                    <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
                    <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
                    <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
                  </svg>
                  <span>{t.assistantSheetConnectBtn}</span>
                </button>
              )}

              <input
                type="text"
                value={sheetUrlInput}
                onChange={(e) => setSheetUrlInput(e.target.value)}
                placeholder={t.assistantSheetUrlPlaceholder}
                required
                className="w-full min-h-[40px] px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs text-slate-900 placeholder:text-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"
              />

              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={sheetTabInput}
                  onChange={(e) => setSheetTabInput(e.target.value)}
                  placeholder={t.assistantSheetTabPlaceholder}
                  className="flex-1 min-h-[40px] px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs text-slate-900 placeholder:text-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"
                />
                <button
                  type="submit"
                  disabled={sheetLoading || !sheetUrlInput.trim()}
                  className="min-h-[40px] px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-xs font-semibold whitespace-nowrap transition-colors"
                >
                  {sheetLoading
                    ? t.assistantSheetImporting
                    : t.assistantSheetImportBtn}
                </button>
              </div>
            </form>
          )}

          {/* Queued Attachments Preview */}
          {pendingAttachments.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {pendingAttachments.map((att) => (
                <div
                  key={att.id}
                  className="inline-flex items-center gap-1.5 pl-2.5 pr-1.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-xs text-slate-800"
                >
                  {att.kind === "pdf" ? (
                    <FileText className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                  ) : (
                    <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                  )}
                  <span className="font-medium truncate max-w-[160px]">
                    {att.name}
                  </span>
                  {att.metaSummary && (
                    <span className="text-[11px] text-slate-500 hidden sm:inline tabular-nums">
                      ({att.metaSummary})
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => removePendingAttachment(att.id)}
                    aria-label={`Remove ${att.name}`}
                    className="p-0.5 rounded hover:bg-slate-200 text-slate-500 hover:text-slate-900"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* Upload / Import Action Strip */}
          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.xls,.xlsx,.ods,.csv,application/pdf,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"
              multiple
              onChange={(e) => void handleFileChange(e)}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={streaming}
              className="min-h-[36px] px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <Paperclip className="w-3.5 h-3.5 text-slate-500 shrink-0" />
              <span>{t.assistantUploadFileBtn}</span>
            </button>

            <button
              type="button"
              onClick={() => setSheetsOpen((prev) => !prev)}
              disabled={streaming}
              className={`min-h-[36px] px-3 py-1.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                sheetsOpen
                  ? "border-slate-900 bg-slate-900 text-white"
                  : "border-slate-200 bg-white hover:bg-slate-50 text-slate-700"
              }`}
            >
              <Table2 className="w-3.5 h-3.5 shrink-0" />
              <span>{t.assistantGoogleSheetsBtn}</span>
            </button>

            {(pendingAttachments.length > 0 || scopedRecords.length > 0) && (
              <button
                type="button"
                onClick={() => void handlePrepareDirectFromForm()}
                disabled={streaming || deckBusy !== null}
                className="min-h-[36px] px-3 py-1.5 rounded-lg bg-indigo-700 hover:bg-indigo-800 disabled:opacity-50 text-xs font-semibold text-white inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
              >
                <Presentation className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {deckBusy?.msgId === "__composer__"
                    ? t.aiAnalyzingPreparing
                    : t.assistantAnalyzeToDeckBtn}
                </span>
              </button>
            )}
          </div>

          <form onSubmit={handleFormSubmit} className="flex items-end gap-2">
            <textarea
              ref={inputRef}
              rows={2}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder={t.assistantPlaceholder}
              disabled={streaming}
              className="flex-1 resize-none rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:border-indigo-600 disabled:bg-slate-50"
            />
            {streaming ? (
              <button
                type="button"
                onClick={handleStop}
                className="min-h-[44px] px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"
              >
                <Square className="w-3.5 h-3.5 fill-current" />
                <span>{t.assistantStopBtn}</span>
              </button>
            ) : (
              <button
                type="submit"
                disabled={!input.trim() && pendingAttachments.length === 0}
                className="min-h-[44px] px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-45 disabled:pointer-events-none text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"
              >
                <SendHorizontal className="w-4 h-4" />
                <span>{t.assistantSendBtn}</span>
              </button>
            )}
          </form>
        </div>
      </aside>
    </div>
  );
};
