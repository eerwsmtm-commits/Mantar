import React, { useState } from "react";
import { AlertCircle, ArrowUpRight, RefreshCw } from "lucide-react";
import { isToday } from "../data/demoReports";
import type { TranslationBundle } from "../i18n";
import type { EntryType, FieldReport, Language } from "../types";

interface DailySummaryPanelProps {
  lang: Language;
  t: TranslationBundle;
  entryType: EntryType;
  reports: FieldReport[];
}

interface SummaryState {
  points: string[] | null;
  errorMsg: string | null;
  hasRequested: boolean;
}

const INITIAL_SUMMARY: SummaryState = {
  points: null,
  errorMsg: null,
  hasRequested: false,
};

export const DailySummaryPanel: React.FC<DailySummaryPanelProps> = ({
  lang,
  t,
  entryType,
  reports,
}) => {
  const [loading, setLoading] = useState(false);
  const [summaryByType, setSummaryByType] = useState<
    Record<EntryType, SummaryState>
  >({
    report: { ...INITIAL_SUMMARY },
    file: { ...INITIAL_SUMMARY },
    mb: { ...INITIAL_SUMMARY },
    eoat: { ...INITIAL_SUMMARY },
    letter: { ...INITIAL_SUMMARY },
    estimate: { ...INITIAL_SUMMARY },
    nomination: { ...INITIAL_SUMMARY },
    tender: { ...INITIAL_SUMMARY },
    court: { ...INITIAL_SUMMARY },
    rti: { ...INITIAL_SUMMARY },
    grievance: { ...INITIAL_SUMMARY },
  });

  const activeState = summaryByType[entryType];
  const todayItems = reports.filter(
    (r) => r.entryType === entryType && isToday(r.timestamp)
  );

  const handleGenerate = async () => {
    const targetType = entryType;
    setSummaryByType((prev) => ({
      ...prev,
      [targetType]: { ...prev[targetType], hasRequested: true, errorMsg: null },
    }));

    if (todayItems.length === 0) {
      setSummaryByType((prev) => ({
        ...prev,
        [targetType]: { points: [], errorMsg: null, hasRequested: true },
      }));
      return;
    }

    setLoading(true);
    try {
      const response = await fetch("/api/daily-summary", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          reports: todayItems,
          lang,
          entryType: targetType,
        }),
      });

      const data = (await response.json()) as {
        points?: string[];
        error?: string;
      };

      if (!response.ok) {
        throw new Error(data.error || "Request failed");
      }

      if (!Array.isArray(data.points) || data.points.length === 0) {
        throw new Error("No summary points returned");
      }

      setSummaryByType((prev) => ({
        ...prev,
        [targetType]: {
          points: data.points ?? [],
          errorMsg: null,
          hasRequested: true,
        },
      }));
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unknown error";
      setSummaryByType((prev) => ({
        ...prev,
        [targetType]: {
          points: null,
          errorMsg: message,
          hasRequested: true,
        },
      }));
    } finally {
      setLoading(false);
    }
  };

  return (
    <section
      id="summary"
      className="bg-slate-900 text-slate-50 rounded-2xl p-5 border border-slate-800"
    >
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h2 className="text-base font-semibold text-white tracking-tight">
            {t.aiTitle}
          </h2>
          <p className="text-xs text-slate-300 mt-1 leading-relaxed">
            {t.aiSubtitle[entryType]}
          </p>
        </div>

        <button
          type="button"
          onClick={handleGenerate}
          disabled={loading}
          className="min-h-[44px] px-4 py-2.5 rounded-xl bg-white text-slate-900 hover:bg-slate-100 disabled:opacity-60 active:scale-[0.98] transition-all text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-slate-900"
        >
          <span>{t.aiAction}</span>
          <ArrowUpRight className="w-3.5 h-3.5 shrink-0" />
        </button>
      </div>

      <div className="mt-3 flex items-center gap-2 text-xs text-slate-400 tabular-nums">
        <span>{t.todayCount(entryType, todayItems.length)}</span>
      </div>

      {loading && (
        <div
          className="mt-4 pt-4 border-t border-slate-800 space-y-3"
          aria-live="polite"
        >
          <p className="text-xs text-slate-300">{t.aiLoading[entryType]}</p>
          <div className="space-y-2.5 animate-pulse">
            <div className="h-4 bg-slate-800 rounded w-11/12" />
            <div className="h-4 bg-slate-800 rounded w-10/12" />
            <div className="h-4 bg-slate-800 rounded w-9/12" />
          </div>
        </div>
      )}

      {!loading && activeState.errorMsg && (
        <div
          role="alert"
          className="mt-4 pt-4 border-t border-slate-800 space-y-3"
        >
          <div className="flex items-start gap-2 text-xs text-rose-300 leading-relaxed">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              {t.aiErrorPrefix} {activeState.errorMsg}
            </span>
          </div>
          <button
            type="button"
            onClick={handleGenerate}
            className="min-h-[40px] px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-white inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>{t.aiRetry}</span>
          </button>
        </div>
      )}

      {!loading &&
        !activeState.errorMsg &&
        activeState.hasRequested &&
        activeState.points &&
        activeState.points.length === 0 && (
          <div className="mt-4 pt-4 border-t border-slate-800 text-xs text-slate-300 leading-relaxed">
            {t.aiEmptyToday[entryType]}
          </div>
        )}

      {!loading &&
        !activeState.errorMsg &&
        activeState.points &&
        activeState.points.length > 0 && (
          <div className="mt-4 pt-4 border-t border-slate-800 space-y-3">
            <h3 className="text-xs font-semibold text-slate-300 tracking-wide">
              {t.aiResultHeading}
            </h3>
            <ol className="space-y-3">
              {activeState.points.map((point, index) => (
                <li
                  key={index}
                  className="flex items-start gap-3 text-sm text-slate-100 leading-relaxed"
                >
                  <span className="font-mono tabular-nums text-xs font-semibold text-indigo-300 mt-1 shrink-0">
                    0{index + 1}
                  </span>
                  <span>{point}</span>
                </li>
              ))}
            </ol>
          </div>
        )}
    </section>
  );
};
