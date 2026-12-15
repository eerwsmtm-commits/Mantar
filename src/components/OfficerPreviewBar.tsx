import React, { useMemo } from "react";
import { Eye, Mail, X } from "lucide-react";
import { OPERATORS, getOperatorDisplayName } from "../i18n";
import type { TranslationBundle } from "../i18n";
import type { Language, SectionAccessRecord } from "../types";
import {
  DIVISION_HIERARCHY,
  collectNodeSections,
  getNodeLabel,
  isSupervisorEligibleSection,
  type HierarchyNode,
} from "../utils/sectionScope";

interface OfficerPreviewBarProps {
  lang: Language;
  t: TranslationBundle;
  section: string;
  isSupervisor: boolean;
  gmailAddress: string | null;
  accessRecords: SectionAccessRecord[];
  allowedSections: string[] | null;
  visibleReportCount: number;
  onChangeTarget: (
    nextSection: string,
    nextSupervisor: boolean,
    nextGmail: string | null
  ) => void;
  onExit: () => void;
}

function getDefaultSupervisorForSection(sec: string): boolean {
  return isSupervisorEligibleSection(sec);
}

function findHierarchyLocation(section: string): {
  wing: HierarchyNode;
  level2: HierarchyNode;
  level3: HierarchyNode | null;
} {
  for (const wing of DIVISION_HIERARCHY) {
    for (const level2 of wing.children ?? []) {
      if (level2.sections?.includes(section)) {
        return { wing, level2, level3: null };
      }
      for (const level3 of level2.children ?? []) {
        if (level3.sections?.includes(section)) {
          return { wing, level2, level3 };
        }
      }
    }
  }
  const fallbackWing = DIVISION_HIERARCHY[0];
  const fallbackLevel2 = fallbackWing.children?.[0] ?? fallbackWing;
  const fallbackLevel3 = fallbackLevel2.children?.[0] ?? null;
  return { wing: fallbackWing, level2: fallbackLevel2, level3: fallbackLevel3 };
}

export const OfficerPreviewBar: React.FC<OfficerPreviewBarProps> = ({
  lang,
  t,
  section,
  isSupervisor,
  gmailAddress,
  accessRecords,
  allowedSections,
  visibleReportCount,
  onChangeTarget,
  onExit,
}) => {
  const gmailRecords = useMemo(
    () =>
      accessRecords.filter((rec) =>
        Boolean(rec.email || rec.id.includes("@"))
      ),
    [accessRecords]
  );

  const gmailBySection = useMemo(() => {
    const map = new Map<string, SectionAccessRecord>();
    for (const rec of gmailRecords) {
      if (!map.has(rec.section)) {
        map.set(rec.section, rec);
      }
    }
    return map;
  }, [gmailRecords]);

  const { wing, level2, level3 } = useMemo(
    () => findHierarchyLocation(section),
    [section]
  );

  const level2Options = wing.children ?? [];
  const level3Options = level2.children ?? [];
  const leafSections = useMemo(
    () => (level3 ? [...(level3.sections ?? [])] : [...(level2.sections ?? [])]),
    [level2, level3]
  );

  const selectRegisteredValue = useMemo(() => {
    if (gmailAddress) {
      const matched = gmailRecords.find(
        (rec) => (rec.email || rec.id).toLowerCase() === gmailAddress.toLowerCase()
      );
      if (matched) return matched.id;
    }
    return "";
  }, [gmailAddress, gmailRecords]);

  const scopeLabel =
    allowedSections === null
      ? t.previewScopeDivision
      : allowedSections.length > 1
        ? t.previewScopeSubDivision
        : t.previewScopeSingle;

  const scopeSectionCount =
    allowedSections === null ? OPERATORS.length : allowedSections.length;

  const pickSection = (nextSec: string) => {
    const registered = gmailBySection.get(nextSec);
    if (registered) {
      onChangeTarget(
        registered.section,
        registered.isSupervisor && isSupervisorEligibleSection(registered.section),
        registered.email || registered.id
      );
    } else {
      onChangeTarget(
        nextSec,
        getDefaultSupervisorForSection(nextSec),
        null
      );
    }
  };

  const handleRegisteredSelect = (recId: string) => {
    if (!recId) return;
    const found = gmailRecords.find((r) => r.id === recId);
    if (found) {
      onChangeTarget(
        found.section,
        found.isSupervisor && isSupervisorEligibleSection(found.section),
        found.email || found.id
      );
    }
  };

  return (
    <section
      aria-label={t.previewTitle}
      className="bg-white border border-indigo-200 rounded-2xl p-4 sm:p-5 space-y-3 print:hidden"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0">
          <Eye className="w-4 h-4 text-indigo-700 shrink-0" />
          <h2 className="text-sm font-semibold text-slate-900 truncate">
            {t.previewTitle}
          </h2>
        </div>

        <button
          type="button"
          onClick={onExit}
          className="min-h-[40px] px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"
        >
          <X className="w-3.5 h-3.5 shrink-0" />
          <span>{t.previewExitBtn}</span>
        </button>
      </div>

      {/* Layerwise Cascading Officer Selector */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 pt-2 border-t border-slate-100">
        <div>
          <label
            htmlFor="preview-layer-1"
            className="block text-[11px] font-medium text-slate-500 mb-1"
          >
            {t.layerLevelWing}
          </label>
          <select
            id="preview-layer-1"
            value={wing.id}
            onChange={(e) => {
              const nextWing = DIVISION_HIERARCHY.find(
                (w) => w.id === e.target.value
              );
              if (!nextWing) return;
              const secs = collectNodeSections(nextWing);
              if (secs[0]) pickSection(secs[0]);
            }}
            className="w-full min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"
          >
            {DIVISION_HIERARCHY.map((w) => (
              <option key={w.id} value={w.id}>
                {getNodeLabel(w, lang)}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor="preview-layer-2"
            className="block text-[11px] font-medium text-slate-500 mb-1"
          >
            {t.layerLevelGroup}
          </label>
          <select
            id="preview-layer-2"
            value={level2.id}
            onChange={(e) => {
              const nextLevel2 = level2Options.find(
                (n) => n.id === e.target.value
              );
              if (!nextLevel2) return;
              const secs = collectNodeSections(nextLevel2);
              if (secs[0]) pickSection(secs[0]);
            }}
            className="w-full min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"
          >
            {level2Options.map((n) => (
              <option key={n.id} value={n.id}>
                {getNodeLabel(n, lang)}
              </option>
            ))}
          </select>
        </div>

        {level3Options.length > 0 && (
          <div>
            <label
              htmlFor="preview-layer-3"
              className="block text-[11px] font-medium text-slate-500 mb-1"
            >
              {t.layerDirectSections}
            </label>
            <select
              id="preview-layer-3"
              value={level3?.id ?? ""}
              onChange={(e) => {
                const nextLevel3 = level3Options.find(
                  (n) => n.id === e.target.value
                );
                if (!nextLevel3) return;
                const secs = collectNodeSections(nextLevel3);
                if (secs[0]) pickSection(secs[0]);
              }}
              className="w-full min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"
            >
              {level3Options.map((n) => (
                <option key={n.id} value={n.id}>
                  {getNodeLabel(n, lang)}
                </option>
              ))}
            </select>
          </div>
        )}

        <div className={level3Options.length > 0 ? "" : "lg:col-span-2"}>
          <label
            htmlFor="preview-officer-select"
            className="block text-[11px] font-medium text-slate-500 mb-1"
          >
            {t.layerLevelSection}
          </label>
          <select
            id="preview-officer-select"
            value={section}
            onChange={(e) => pickSection(e.target.value)}
            className="w-full min-h-[40px] px-3 py-1.5 rounded-xl border border-indigo-300 bg-indigo-50/40 text-xs font-semibold text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"
          >
            {leafSections.map((sec) => {
              const reg = gmailBySection.get(sec);
              const label = getOperatorDisplayName(sec, lang);
              return (
                <option key={sec} value={sec}>
                  {reg ? `${label} (${reg.email || reg.id})` : label}
                </option>
              );
            })}
          </select>
        </div>
      </div>

      {/* Gmail Identity + Quick Registered Gmail Selector (Read-Only Scope) */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200/80">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 min-w-0 text-xs">
          <div className="flex items-center gap-2 min-w-0">
            <Mail className="w-4 h-4 text-slate-500 shrink-0" />
            <span className="text-slate-500 whitespace-nowrap">
              {t.previewGmailAccount}:
            </span>
            {gmailAddress ? (
              <span className="font-mono font-semibold text-slate-900 truncate">
                {gmailAddress}
              </span>
            ) : (
              <span className="text-amber-800 font-medium truncate">
                {t.previewGmailUnregistered}
              </span>
            )}
          </div>

          {gmailRecords.length > 0 && (
            <select
              aria-label={t.previewGroupRegistered}
              value={selectRegisteredValue}
              onChange={(e) => handleRegisteredSelect(e.target.value)}
              className="min-h-[34px] px-2.5 py-1 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"
            >
              <option value="">{t.previewGroupRegistered}...</option>
              {gmailRecords.map((rec) => {
                const email = rec.email || rec.id;
                return (
                  <option key={rec.id} value={rec.id}>
                    {email} — {getOperatorDisplayName(rec.section, lang)}
                  </option>
                );
              })}
            </select>
          )}
        </div>

        <span className="text-xs font-semibold text-slate-700 whitespace-nowrap shrink-0">
          {isSupervisor ? t.roleSupervisor : t.roleOperator}
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-600">
        <span className="font-semibold text-slate-900">
          {getOperatorDisplayName(section, lang)}
        </span>
        <span aria-hidden="true">·</span>
        <span className="font-medium text-indigo-700">{scopeLabel}</span>
        <span aria-hidden="true">·</span>
        <span className="font-mono tabular-nums">
          {t.previewScopeCount(scopeSectionCount)}
        </span>
        <span aria-hidden="true">·</span>
        <span className="font-mono tabular-nums font-medium text-slate-800">
          {t.previewVisibleCount(visibleReportCount)}
        </span>
      </div>

      {allowedSections !== null && allowedSections.length > 1 && (
        <p className="text-xs text-slate-500 leading-relaxed">
          {allowedSections
            .map((sec) => getOperatorDisplayName(sec, lang))
            .join(" · ")}
        </p>
      )}
    </section>
  );
};
