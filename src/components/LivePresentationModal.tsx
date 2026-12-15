import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  ExternalLink,
  FileDown,
  FileSpreadsheet,
  Maximize2,
  Minimize2,
  Presentation,
  StickyNote,
  Table2,
  X,
} from "lucide-react";
import { formatDateTime } from "../data/demoReports";
import type { TranslationBundle } from "../i18n";
import type {
  AiFinalReportDeck,
  AiSlideKpi,
  Language,
  LinkedGoogleSheetInfo,
} from "../types";
import {
  exportAiDeckToPdf,
  exportAiDeckToPptx,
  exportStructuredSheetsToExcel,
} from "../utils/exportReports";
import { createLinkedGoogleSheetFromDeck } from "../utils/aiReportClient";

interface LivePresentationModalProps {
  open: boolean;
  deck: AiFinalReportDeck | null;
  onClose: () => void;
  onLinkedSheetCreated?: (linked: LinkedGoogleSheetInfo) => void;
  lang: Language;
  t: TranslationBundle;
  onNotify?: (msg: string) => void;
}

function getKpiClasses(tone?: AiSlideKpi["tone"]): {
  card: string;
  accent: string;
  value: string;
} {
  if (tone === "amber") {
    return {
      card: "bg-amber-50 border-amber-200",
      accent: "bg-amber-600",
      value: "text-amber-700",
    };
  }
  if (tone === "blue") {
    return {
      card: "bg-blue-50 border-blue-200",
      accent: "bg-blue-700",
      value: "text-blue-700",
    };
  }
  if (tone === "emerald") {
    return {
      card: "bg-emerald-50 border-emerald-200",
      accent: "bg-emerald-700",
      value: "text-emerald-700",
    };
  }
  return {
    card: "bg-slate-50 border-slate-200",
    accent: "bg-indigo-800",
    value: "text-indigo-950",
  };
}

export const LivePresentationModal: React.FC<LivePresentationModalProps> = ({
  open,
  deck,
  onClose,
  onLinkedSheetCreated,
  lang,
  t,
  onNotify,
}) => {
  const [slideIndex, setSlideIndex] = useState(0);
  const [showNotes, setShowNotes] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [busyAction, setBusyAction] = useState<"pptx" | "pdf" | "xls" | "gsheet" | null>(
    null
  );
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [localLinkedSheet, setLocalLinkedSheet] = useState<
    LinkedGoogleSheetInfo | undefined
  >(deck?.linkedGoogleSheet);

  const stageRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setSlideIndex(0);
    setErrorMsg(null);
    setLocalLinkedSheet(deck?.linkedGoogleSheet);
  }, [deck]);

  const slides = deck?.slides ?? [];
  const totalSlides = slides.length;
  const activeSlide = slides[slideIndex] ?? null;
  const activeLinkedSheet = localLinkedSheet ?? deck?.linkedGoogleSheet;

  const goPrev = useCallback(() => {
    setSlideIndex((prev) => Math.max(0, prev - 1));
  }, []);

  const goNext = useCallback(() => {
    setSlideIndex((prev) => Math.min(Math.max(0, totalSlides - 1), prev + 1));
  }, [totalSlides]);

  const toggleFullscreen = useCallback(async () => {
    const el = stageRef.current;
    if (!el) return;
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else {
        await el.requestFullscreen();
      }
    } catch {
      // Fullscreen blocked by browser frame
    }
  }, []);

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener("fullscreenchange", onFsChange);
    return () => document.removeEventListener("fullscreenchange", onFsChange);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
      ) {
        return;
      }
      if (e.key === "ArrowRight" || e.key === "PageDown" || e.key === " ") {
        e.preventDefault();
        goNext();
      } else if (e.key === "ArrowLeft" || e.key === "PageUp") {
        e.preventDefault();
        goPrev();
      } else if (e.key.toLowerCase() === "f") {
        e.preventDefault();
        void toggleFullscreen();
      } else if (e.key.toLowerCase() === "n") {
        e.preventDefault();
        setShowNotes((prev) => !prev);
      } else if (e.key === "Escape") {
        if (!document.fullscreenElement) {
          onClose();
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, goNext, goPrev, toggleFullscreen, onClose]);

  if (!open || !deck) return null;

  const deckWithLink: AiFinalReportDeck = {
    ...deck,
    linkedGoogleSheet: activeLinkedSheet,
  };

  const handleDownloadPpt = async () => {
    if (busyAction) return;
    setErrorMsg(null);
    setBusyAction("pptx");
    try {
      await exportAiDeckToPptx(deckWithLink, lang, t, "ai-live-presentation");
      onNotify?.(t.toastPptDownloaded);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to export PPT.");
    } finally {
      setBusyAction(null);
    }
  };

  const handleDownloadPdf = async () => {
    if (busyAction) return;
    setErrorMsg(null);
    setBusyAction("pdf");
    try {
      await exportAiDeckToPdf(deckWithLink, lang, t, "ai-final-report");
      onNotify?.(t.toastPdfDownloaded);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to export PDF.");
    } finally {
      setBusyAction(null);
    }
  };

  const handleDownloadXls = () => {
    if (busyAction || deck.sheets.length === 0) return;
    setErrorMsg(null);
    setBusyAction("xls");
    try {
      exportStructuredSheetsToExcel(deck.sheets, "ai-final-report");
      onNotify?.(t.toastAutoXlsDownloaded);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to export Excel.");
    } finally {
      setBusyAction(null);
    }
  };

  const handleCreateGoogleSheet = async () => {
    if (busyAction) return;
    setErrorMsg(null);
    setBusyAction("gsheet");
    try {
      const info = await createLinkedGoogleSheetFromDeck(deck, lang);
      setLocalLinkedSheet(info);
      onLinkedSheetCreated?.(info);
      onNotify?.(t.toastGoogleSheetLinked);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : t.assistantSheetError);
    } finally {
      setBusyAction(null);
    }
  };

  const handleCopySheetUrl = async () => {
    if (!activeLinkedSheet?.spreadsheetUrl) return;
    try {
      await navigator.clipboard.writeText(activeLinkedSheet.spreadsheetUrl);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 1800);
    } catch {
      // Clipboard unavailable
    }
  };

  return (
    <div
      ref={stageRef}
      role="dialog"
      aria-modal="true"
      aria-label={t.liveDeckTitle}
      className="fixed inset-0 z-50 bg-slate-950 text-slate-100 flex flex-col overflow-hidden"
    >
      {/* Top Theater Toolbar */}
      <header className="px-4 sm:px-6 py-3 bg-slate-900 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="min-w-0 flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-indigo-600 text-white flex items-center justify-center shrink-0">
            <Presentation className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm sm:text-base font-bold text-white truncate">
              {deck.title}
            </h2>
            <p className="text-[11px] text-slate-400 truncate font-mono tabular-nums">
              {t.liveDeckSlideCount(slideIndex + 1, totalSlides)} ·{" "}
              {formatDateTime(deck.generatedAt, lang)}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={() => void handleDownloadPpt()}
            disabled={busyAction !== null}
            className="min-h-[38px] px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
          >
            <Presentation className="w-3.5 h-3.5 shrink-0" />
            <span>
              {busyAction === "pptx" ? t.exportingLabel : t.exportPptBtn}
            </span>
          </button>

          <button
            type="button"
            onClick={() => void handleDownloadPdf()}
            disabled={busyAction !== null}
            className="min-h-[38px] px-3 py-1.5 rounded-lg bg-rose-700 hover:bg-rose-600 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
          >
            <FileDown className="w-3.5 h-3.5 shrink-0" />
            <span>
              {busyAction === "pdf" ? t.exportingLabel : t.exportPdfBtn}
            </span>
          </button>

          {deck.sheets.length > 0 && (
            <button
              type="button"
              onClick={handleDownloadXls}
              disabled={busyAction !== null}
              className="min-h-[38px] px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 disabled:opacity-50 text-slate-100 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <span>{t.exportExcelBtn}</span>
            </button>
          )}

          {activeLinkedSheet ? (
            <div className="inline-flex items-center gap-1 bg-emerald-950/90 border border-emerald-700 rounded-lg px-2 py-1">
              <a
                href={activeLinkedSheet.spreadsheetUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[30px] px-2 py-1 rounded text-xs font-semibold text-emerald-200 hover:text-white inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <Table2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <span>{t.openLinkedSheetBtn}</span>
                <ExternalLink className="w-3 h-3 shrink-0" />
              </a>
              <button
                type="button"
                onClick={() => void handleCopySheetUrl()}
                title={t.copySheetLinkBtn}
                className="min-h-[30px] px-1.5 py-1 rounded text-emerald-300 hover:text-white hover:bg-emerald-900"
              >
                {copiedLink ? (
                  <Check className="w-3.5 h-3.5" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => void handleCreateGoogleSheet()}
              disabled={busyAction !== null}
              className="min-h-[38px] px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-600 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
            >
              <Table2 className="w-3.5 h-3.5 shrink-0" />
              <span>
                {busyAction === "gsheet"
                  ? t.creatingGoogleSheet
                  : t.makeGoogleSheetBtn}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setShowNotes((prev) => !prev)}
            className={`min-h-[38px] px-2.5 py-1.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
              showNotes
                ? "bg-indigo-950 border-indigo-600 text-indigo-200"
                : "bg-slate-800 border-slate-700 text-slate-300 hover:text-white"
            }`}
          >
            <StickyNote className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden md:inline">{t.liveDeckNotesBtn}</span>
          </button>

          <button
            type="button"
            onClick={() => void toggleFullscreen()}
            title={isFullscreen ? t.liveDeckExitFull : t.liveDeckFullscreen}
            className="min-h-[38px] px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
          >
            {isFullscreen ? (
              <Minimize2 className="w-3.5 h-3.5 shrink-0" />
            ) : (
              <Maximize2 className="w-3.5 h-3.5 shrink-0" />
            )}
          </button>

          <button
            type="button"
            onClick={onClose}
            className="min-h-[38px] px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-rose-700 border border-slate-700 text-slate-100 text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors"
          >
            <X className="w-4 h-4 shrink-0" />
            <span>{t.assistantCloseBtn}</span>
          </button>
        </div>
      </header>

      {errorMsg && (
        <div
          role="alert"
          className="px-6 py-2 bg-rose-950 border-b border-rose-800 text-xs text-rose-200 flex items-center justify-between gap-2 shrink-0"
        >
          <span>{errorMsg}</span>
          <button
            type="button"
            onClick={() => setErrorMsg(null)}
            className="text-rose-300 hover:text-white"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Main 16:9 Live Slide Canvas */}
      <main className="flex-1 min-h-0 flex flex-col items-center justify-center p-3 sm:p-6 overflow-y-auto">
        {activeSlide && (
          <div className="w-full max-w-6xl bg-white text-slate-900 rounded-xl shadow-2xl border border-slate-300 overflow-hidden flex flex-col min-h-[420px] sm:aspect-[16/9]">
            {/* Slide Header */}
            <div className="bg-indigo-950 text-white px-6 sm:px-8 py-4 sm:py-5 flex items-start justify-between gap-4 shrink-0">
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-indigo-300">
                  {t.deptBanner}
                </p>
                <h3 className="text-lg sm:text-2xl font-bold text-white mt-0.5 leading-snug">
                  {slideIndex === 0 ? deck.title : activeSlide.heading}
                </h3>
                {(slideIndex === 0
                  ? deck.subtitle
                  : activeSlide.subheading || deck.title) && (
                  <p className="text-xs sm:text-sm text-indigo-200 mt-1">
                    {slideIndex === 0
                      ? deck.subtitle
                      : activeSlide.subheading || deck.title}
                  </p>
                )}
              </div>
              <span className="font-mono tabular-nums text-xs font-semibold text-indigo-200 bg-indigo-900/90 border border-indigo-700 px-2.5 py-1 rounded-md shrink-0">
                {slideIndex + 1} / {totalSlides}
              </span>
            </div>

            {/* Slide Body */}
            <div className="flex-1 p-5 sm:p-8 overflow-y-auto space-y-5 bg-slate-50/40">
              {/* Cover Slide KPIs + Executive Summary */}
              {slideIndex === 0 && deck.kpis.length > 0 && (
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                  {deck.kpis.slice(0, 4).map((kpi, ki) => {
                    const cls = getKpiClasses(kpi.tone);
                    return (
                      <div
                        key={ki}
                        className={`rounded-xl border overflow-hidden ${cls.card}`}
                      >
                        <div className={`h-1.5 w-full ${cls.accent}`} />
                        <div className="p-3.5 sm:p-4">
                          <p className="text-xs font-semibold text-slate-600 line-clamp-2">
                            {kpi.label}
                          </p>
                          <p
                            className={`text-2xl sm:text-3xl font-bold font-mono tabular-nums mt-1.5 ${cls.value}`}
                          >
                            {kpi.value}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {slideIndex === 0 && deck.executiveSummary && (
                <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
                  <p className="text-xs font-bold uppercase tracking-wider text-indigo-900 mb-1.5">
                    {lang === "te" ? "AI కార్యనిర్వాహక సారాంశం" : "AI Executive Summary"}
                  </p>
                  <p className="text-sm sm:text-base text-slate-800 leading-relaxed whitespace-pre-wrap">
                    {deck.executiveSummary}
                  </p>
                </div>
              )}

              {/* Bullet Points */}
              {activeSlide.bullets && activeSlide.bullets.length > 0 && (
                <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
                  <ul className="space-y-2.5">
                    {activeSlide.bullets.map((b, bi) => (
                      <li
                        key={bi}
                        className="flex items-start gap-2.5 text-sm sm:text-base text-slate-800 leading-relaxed"
                      >
                        <span className="mt-2 w-2 h-2 rounded-xs bg-indigo-700 shrink-0" />
                        <span>{b}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Table View */}
              {activeSlide.tableHeaders &&
                activeSlide.tableHeaders.length > 0 &&
                activeSlide.tableRows &&
                activeSlide.tableRows.length > 0 && (
                  <div className="rounded-xl border border-slate-200 bg-white overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs sm:text-sm">
                      <thead>
                        <tr className="bg-slate-100 border-b border-slate-300">
                          {activeSlide.tableHeaders.map((h, hi) => (
                            <th
                              key={hi}
                              className="px-3.5 py-2.5 font-bold text-slate-900 whitespace-nowrap border-r last:border-r-0 border-slate-200"
                            >
                              {h}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {activeSlide.tableRows.map((row, ri) => (
                          <tr
                            key={ri}
                            className={`border-b last:border-b-0 border-slate-200 ${
                              ri % 2 === 1 ? "bg-slate-50/80" : "bg-white"
                            }`}
                          >
                            {activeSlide.tableHeaders!.map((_, ci) => (
                              <td
                                key={ci}
                                className="px-3.5 py-2 text-slate-800 align-top border-r last:border-r-0 border-slate-200"
                              >
                                {row[ci] ?? "-"}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
            </div>

            {/* Slide Footer */}
            <div className="px-6 sm:px-8 py-2.5 bg-slate-100 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 shrink-0">
              <span>{t.brandTitle} · {t.deptBanner}</span>
              {activeLinkedSheet && (
                <a
                  href={activeLinkedSheet.spreadsheetUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-semibold text-emerald-700 hover:underline inline-flex items-center gap-1"
                >
                  <span>{t.linkedSheetTag}: {activeLinkedSheet.title}</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              )}
            </div>
          </div>
        )}
      </main>

      {/* Speaker Notes & Slide Navigator Footer */}
      <footer className="bg-slate-900 border-t border-slate-800 px-4 sm:px-6 py-2.5 space-y-2 shrink-0">
        {showNotes && activeSlide?.speakerNotes && (
          <div className="max-w-6xl mx-auto px-3.5 py-2 rounded-lg bg-slate-800/90 border border-slate-700 text-xs text-slate-200 leading-relaxed">
            <span className="font-bold text-indigo-300 mr-2">
              {t.liveDeckNotesBtn}:
            </span>
            <span>{activeSlide.speakerNotes}</span>
          </div>
        )}

        <div className="max-w-6xl mx-auto flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={goPrev}
            disabled={slideIndex <= 0}
            className="min-h-[38px] px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-white text-xs font-semibold inline-flex items-center gap-1 shrink-0 transition-colors"
          >
            <ChevronLeft className="w-4 h-4" />
            <span>{t.liveDeckPrevBtn}</span>
          </button>

          <div className="flex items-center gap-1.5 overflow-x-auto py-0.5">
            {slides.map((s, idx) => {
              const active = idx === slideIndex;
              return (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setSlideIndex(idx)}
                  className={`min-h-[34px] px-2.5 py-1 rounded-md text-xs font-semibold whitespace-nowrap shrink-0 transition-colors border ${
                    active
                      ? "bg-indigo-600 border-indigo-400 text-white"
                      : "bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700"
                  }`}
                >
                  <span className="font-mono tabular-nums mr-1">{idx + 1}.</span>
                  <span className="max-w-[140px] truncate inline-block align-bottom">
                    {s.heading}
                  </span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={goNext}
            disabled={slideIndex >= totalSlides - 1}
            className="min-h-[38px] px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white text-xs font-semibold inline-flex items-center gap-1 shrink-0 transition-colors"
          >
            <span>{t.liveDeckNextBtn}</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </footer>
    </div>
  );
};
