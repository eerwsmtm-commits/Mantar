import React, { useMemo, useState } from "react";
import { ChevronDown, ChevronRight, Eye, Layers, RotateCcw } from "lucide-react";
import { getOperatorDisplayName } from "../i18n";
import type { TranslationBundle } from "../i18n";
import type { FieldReport, Language, SectionAccessRecord } from "../types";
import {
  collectNodeSections,
  getNodeLabel,
  isSupervisorEligibleSection,
  resolveScopedRootNodes,
  type HierarchyNode,
} from "../utils/sectionScope";

interface LayerwiseExplorerProps {
  lang: Language;
  t: TranslationBundle;
  allowedSections: string[] | null;
  reports: FieldReport[];
  selectedNodePath: string[];
  selectedSection: string | null;
  onChangeLayer: (nodePath: string[], leafSection: string | null) => void;
  canPreviewOfficer?: boolean;
  accessRecords?: SectionAccessRecord[];
  onPreviewSection?: (
    section: string,
    gmailAddress: string | null,
    isSupervisor: boolean
  ) => void;
}

export const LayerwiseExplorer: React.FC<LayerwiseExplorerProps> = ({
  lang,
  t,
  allowedSections,
  reports,
  selectedNodePath,
  selectedSection,
  onChangeLayer,
  canPreviewOfficer = false,
  accessRecords = [],
  onPreviewSection,
}) => {
  const [expanded, setExpanded] = useState(true);

  const { rootNodes, rootLabel } = useMemo(() => {
    const resolved = resolveScopedRootNodes(allowedSections);
    return {
      rootNodes: resolved.rootNodes,
      rootLabel: resolved.anchorNode
        ? getNodeLabel(resolved.anchorNode, lang)
        : allowedSections === null
          ? t.layerAllScope
          : t.layerSubDivisionScope,
    };
  }, [lang, allowedSections, t.layerAllScope, t.layerSubDivisionScope]);

  const { activeNodes, currentNode, resolvedPath } = useMemo(() => {
    let nodes = rootNodes;
    let current: HierarchyNode | null = null;
    const validPath: string[] = [];

    for (const id of selectedNodePath) {
      const match = nodes.find((n) => n.id === id);
      if (!match) break;
      validPath.push(match.id);
      current = match;
      if (match.children && match.children.length > 0) {
        nodes = match.children;
      } else {
        nodes = [];
        break;
      }
    }

    return {
      activeNodes: validPath,
      currentNode: current,
      resolvedPath: current?.children ?? rootNodes,
    };
  }, [rootNodes, selectedNodePath]);

  const gmailBySection = useMemo(() => {
    const map = new Map<string, SectionAccessRecord>();
    for (const rec of accessRecords) {
      if (rec.email || rec.id.includes("@")) {
        if (!map.has(rec.section)) {
          map.set(rec.section, rec);
        }
      }
    }
    return map;
  }, [accessRecords]);

  const statsBySection = useMemo(() => {
    const map = new Map<string, { total: number; pending: number }>();
    for (const r of reports) {
      const entry = map.get(r.operator) || { total: 0, pending: 0 };
      entry.total += 1;
      if (r.status === "pending") {
        entry.pending += 1;
      }
      map.set(r.operator, entry);
    }
    return map;
  }, [reports]);

  const getSectionListStats = (sections: readonly string[]) => {
    let total = 0;
    let pending = 0;
    for (const sec of sections) {
      const st = statsBySection.get(sec);
      if (st) {
        total += st.total;
        pending += st.pending;
      }
    }
    return { total, pending };
  };

  const breadcrumbNodes = useMemo(() => {
    const list: HierarchyNode[] = [];
    let pool = rootNodes;
    for (const id of activeNodes) {
      const found = pool.find((n) => n.id === id);
      if (!found) break;
      list.push(found);
      pool = found.children ?? [];
    }
    return list;
  }, [rootNodes, activeNodes]);

  const isFiltered = activeNodes.length > 0 || selectedSection !== null;
  const leafSections = currentNode?.sections ?? null;

  return (
    <section
      aria-label={t.layerTitle}
      className="bg-white border border-slate-200 rounded-2xl overflow-hidden print:hidden"
    >
      {/* Header & Breadcrumbs */}
      <div className="px-4 sm:px-5 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <Layers className="w-4 h-4 text-indigo-700 shrink-0" />
          <h2 className="text-sm font-semibold text-slate-900 truncate">
            {t.layerTitle}
          </h2>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {isFiltered && (
            <button
              type="button"
              onClick={() => onChangeLayer([], null)}
              className="min-h-[36px] px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5 shrink-0" />
              <span>{t.layerResetBtn}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            aria-expanded={expanded}
            className="min-h-[36px] px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-600 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
          >
            <span>{expanded ? t.layerHideBtn : t.layerShowBtn}</span>
            <ChevronDown
              className={`w-3.5 h-3.5 transition-transform duration-200 ${
                expanded ? "rotate-180" : ""
              }`}
            />
          </button>
        </div>
      </div>

      {/* Breadcrumb Navigation Strip */}
      <div className="px-4 sm:px-5 py-2.5 border-t border-slate-100 bg-slate-50/70 flex flex-wrap items-center gap-1.5 text-xs">
        <button
          type="button"
          onClick={() => onChangeLayer([], null)}
          className={`px-2.5 py-1 rounded-md font-semibold transition-colors whitespace-nowrap ${
            !isFiltered
              ? "bg-indigo-700 text-white"
              : "text-slate-600 hover:text-slate-900 hover:bg-white"
          }`}
        >
          {rootLabel}
        </button>

        {breadcrumbNodes.map((node, index) => {
          const isLastNode =
            index === breadcrumbNodes.length - 1 && !selectedSection;
          return (
            <React.Fragment key={node.id}>
              <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <button
                type="button"
                onClick={() =>
                  onChangeLayer(activeNodes.slice(0, index + 1), null)
                }
                className={`px-2.5 py-1 rounded-md font-semibold transition-colors truncate max-w-[260px] ${
                  isLastNode
                    ? "bg-indigo-700 text-white"
                    : "text-slate-600 hover:text-slate-900 hover:bg-white"
                }`}
              >
                {getNodeLabel(node, lang)}
              </button>
            </React.Fragment>
          );
        })}

        {selectedSection && (
          <>
            <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <span className="px-2.5 py-1 rounded-md font-semibold bg-indigo-700 text-white truncate max-w-[280px]">
              {getOperatorDisplayName(selectedSection, lang)}
            </span>
          </>
        )}
      </div>

      {/* Interactive Current Layer Options */}
      {expanded && (
        <div className="px-4 sm:px-5 py-3.5 border-t border-slate-100 space-y-3">
          {/* Child Hierarchy Layer (Wings / Sub-Divisions / Constituencies) */}
          {(!currentNode || (currentNode.children && currentNode.children.length > 0)) && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {resolvedPath.map((node) => {
                const nodeSections = collectNodeSections(node);
                const stats = getSectionListStats(nodeSections);
                const isSingleLeafSection =
                  !node.children && nodeSections.length === 1;
                const singleSectionName = isSingleLeafSection
                  ? nodeSections[0]
                  : null;
                const reg = singleSectionName
                  ? gmailBySection.get(singleSectionName)
                  : undefined;

                return (
                  <div
                    key={node.id}
                    className="flex items-stretch justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/50 hover:bg-white hover:border-slate-300 transition-colors"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        if (isSingleLeafSection && singleSectionName) {
                          onChangeLayer(
                            [...activeNodes, node.id],
                            singleSectionName
                          );
                        } else {
                          onChangeLayer([...activeNodes, node.id], null);
                        }
                      }}
                      className="flex-1 min-w-0 px-3.5 py-2.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 rounded-xl"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-slate-900 truncate">
                          {getNodeLabel(node, lang)}
                        </span>
                        <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500">
                        <span className="font-mono tabular-nums font-medium text-slate-700">
                          {t.layerEntriesCount(stats.total)}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums text-amber-700">
                          {t.layerPendingCount(stats.pending)}
                        </span>
                        {!isSingleLeafSection && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums">
                              {t.previewScopeCount(nodeSections.length)}
                            </span>
                          </>
                        )}
                      </div>
                    </button>

                    {canPreviewOfficer &&
                      onPreviewSection &&
                      singleSectionName && (
                        <button
                          type="button"
                          onClick={() =>
                            onPreviewSection(
                              singleSectionName,
                              reg ? reg.email || reg.id : null,
                              isSupervisorEligibleSection(singleSectionName) &&
                                (reg ? reg.isSupervisor : true)
                            )
                          }
                          title={t.previewOfficerBtn}
                          aria-label={`${t.previewRowBtn} ${singleSectionName}`}
                          className="self-center mr-2 min-h-[36px] min-w-[36px] rounded-lg text-slate-400 hover:text-indigo-700 hover:bg-indigo-50 inline-flex items-center justify-center transition-colors shrink-0"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                      )}
                  </div>
                );
              })}
            </div>
          )}

          {/* Leaf Sections Layer (AEE / Desk Officers) */}
          {leafSections && leafSections.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {leafSections.map((sec) => {
                const st = statsBySection.get(sec) || { total: 0, pending: 0 };
                const active = selectedSection === sec;
                const reg = gmailBySection.get(sec);
                return (
                  <div
                    key={sec}
                    className={`flex items-stretch justify-between gap-2 rounded-xl border transition-colors ${
                      active
                        ? "border-indigo-600 bg-indigo-50/60"
                        : "border-slate-200 bg-slate-50/50 hover:bg-white hover:border-slate-300"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() =>
                        onChangeLayer(activeNodes, active ? null : sec)
                      }
                      className="flex-1 min-w-0 px-3.5 py-2.5 text-left rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"
                    >
                      <p className="text-xs font-semibold text-slate-900 truncate">
                        {getOperatorDisplayName(sec, lang)}
                      </p>
                      <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500">
                        <span className="font-mono tabular-nums font-medium text-slate-700">
                          {t.layerEntriesCount(st.total)}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums text-amber-700">
                          {t.layerPendingCount(st.pending)}
                        </span>
                        {reg && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono text-indigo-700 truncate max-w-[160px]">
                              {reg.email || reg.id}
                            </span>
                          </>
                        )}
                      </div>
                    </button>

                    {canPreviewOfficer && onPreviewSection && (
                      <button
                        type="button"
                        onClick={() =>
                          onPreviewSection(
                            sec,
                            reg ? reg.email || reg.id : null,
                            isSupervisorEligibleSection(sec) &&
                              (reg ? reg.isSupervisor : true)
                          )
                        }
                        title={t.previewOfficerBtn}
                        aria-label={`${t.previewRowBtn} ${sec}`}
                        className="self-center mr-2 min-h-[36px] min-w-[36px] rounded-lg text-slate-400 hover:text-indigo-700 hover:bg-indigo-50 inline-flex items-center justify-center transition-colors shrink-0"
                      >
                        <Eye className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </section>
  );
};
