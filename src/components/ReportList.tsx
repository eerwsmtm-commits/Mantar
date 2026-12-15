import React, { useMemo, useState } from "react";
import {
  Calendar,
  CheckCircle2,
  Clock,
  FileDown,
  FileSpreadsheet,
  FileText,
  Presentation,
  Printer,
  Search,
  Trash2,
  Wrench,
} from "lucide-react";
import { formatDateTime, formatShortDate } from "../data/demoReports";
import { OPERATORS, getOperatorDisplayName } from "../i18n";
import type { TranslationBundle } from "../i18n";
import {
  exportReportsToExcel,
  exportReportsToPdf,
  exportReportsToPpt,
  exportReportsToWord,
} from "../utils/exportReports";
import type {
  EntryType,
  FieldReport,
  Language,
  ReportStatus,
  UserRole,
  WorkMilestoneDates,
} from "../types";

interface ReportListProps {
  lang: Language;
  t: TranslationBundle;
  entryType: EntryType;
  role: UserRole;
  operatorName: string;
  currentUserId: string;
  isSupervisorAccess: boolean;
  availableSections?: string[] | null;
  reports: FieldReport[];
  onUpdateStatus: (reportId: string, nextStatus: ReportStatus) => void;
  onUpdateDates: (reportId: string, dates: WorkMilestoneDates) => void;
  onAssignSection?: (reportId: string, nextSection: string) => void;
  onDeleteReport: (reportId: string, entryType: EntryType) => void;
}

const STATUS_META: Record<
  ReportStatus,
  { textClass: string; Icon: React.ComponentType<{ className?: string }> }
> = {
  pending: {
    textClass: "text-amber-700",
    Icon: Clock,
  },
  in_progress: {
    textClass: "text-blue-700",
    Icon: Wrench,
  },
  completed: {
    textClass: "text-emerald-700",
    Icon: CheckCircle2,
  },
};

export const ReportList: React.FC<ReportListProps> = ({
  lang,
  t,
  entryType,
  role,
  operatorName,
  currentUserId,
  isSupervisorAccess,
  availableSections = null,
  reports,
  onUpdateStatus,
  onUpdateDates,
  onAssignSection,
  onDeleteReport,
}) => {
  const [searchQuery, setSearchQuery] = useState("");
  const [locationFilter, setLocationFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState<"all" | ReportStatus>("all");
  const [editingDatesId, setEditingDatesId] = useState<string | null>(null);
  const [draftDates, setDraftDates] = useState<WorkMilestoneDates>({
    workRecordedDate: "",
    workCheckMeasuredDate: "",
    qaQcDate: "",
  });
  const [exportingType, setExportingType] = useState<"pdf" | "pptx" | null>(null);

  const selectableOperators = useMemo(
    () =>
      availableSections
        ? OPERATORS.filter((o) => availableSections.includes(o.value))
        : OPERATORS,
    [availableSections]
  );

  const uniqueLocations = useMemo(() => {
    return Array.from(new Set(reports.map((r) => r.location)));
  }, [reports]);

  const activeLocationFilter =
    locationFilter === "all" || uniqueLocations.includes(locationFilter)
      ? locationFilter
      : "all";

  const filteredReports = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return reports.filter((r) => {
      const matchesLoc =
        activeLocationFilter === "all" || r.location === activeLocationFilter;
      const matchesStatus = statusFilter === "all" || r.status === statusFilter;
      const matchesQuery =
        !q ||
        r.location.toLowerCase().includes(q) ||
        r.details.toLowerCase().includes(q) ||
        r.operator.toLowerCase().includes(q) ||
        (r.fileNumber && r.fileNumber.toLowerCase().includes(q)) ||
        (r.workRecordedDate && r.workRecordedDate.includes(q)) ||
        (r.workCheckMeasuredDate && r.workCheckMeasuredDate.includes(q)) ||
        (r.qaQcDate && r.qaQcDate.includes(q));
      return matchesLoc && matchesStatus && matchesQuery;
    });
  }, [reports, activeLocationFilter, statusFilter, searchQuery]);

  const clearFilters = () => {
    setSearchQuery("");
    setLocationFilter("all");
    setStatusFilter("all");
  };

  const startEditingDates = (report: FieldReport) => {
    setEditingDatesId(report.id);
    setDraftDates({
      workRecordedDate: report.workRecordedDate || "",
      workCheckMeasuredDate: report.workCheckMeasuredDate || "",
      qaQcDate: report.qaQcDate || "",
    });
  };

  const handleSaveDates = (e: React.FormEvent, reportId: string) => {
    e.preventDefault();
    onUpdateDates(reportId, draftDates);
    setEditingDatesId(null);
  };

  const listHeading =
    role === "operator"
      ? `${t.listTitleOperator[entryType]} · ${getOperatorDisplayName(operatorName, lang)}`
      : t.listTitleSupervisor[entryType];

  const deleteAriaLabel = t.deleteLabel[entryType];

  const sectionId =
    entryType === "file"
      ? "bill-files"
      : entryType === "mb"
        ? "mbs"
        : entryType === "eoat"
          ? "eoat"
          : entryType === "letter"
            ? "letters"
            : entryType === "estimate"
              ? "estimates"
              : entryType === "nomination"
                ? "nominations"
                : entryType === "tender"
                  ? "tenders"
                  : entryType === "court"
                    ? "court-files"
                    : entryType === "rti"
                      ? "rti-files"
                      : entryType === "grievance"
                        ? "grievance-files"
                        : "reports";

  const pendingCount = useMemo(
    () => filteredReports.filter((r) => r.status === "pending").length,
    [filteredReports]
  );
  const inProgressCount = useMemo(
    () => filteredReports.filter((r) => r.status === "in_progress").length,
    [filteredReports]
  );
  const completedCount = useMemo(
    () => filteredReports.filter((r) => r.status === "completed").length,
    [filteredReports]
  );

  const handleExportExcel = () => {
    if (filteredReports.length === 0) return;
    exportReportsToExcel({
      reports: filteredReports,
      entryType,
      heading: listHeading,
      lang,
      t,
    });
  };

  const handleExportWord = () => {
    if (filteredReports.length === 0) return;
    exportReportsToWord({
      reports: filteredReports,
      entryType,
      heading: listHeading,
      lang,
      t,
    });
  };

  const handleExportPdf = async () => {
    if (filteredReports.length === 0 || exportingType) return;
    setExportingType("pdf");
    try {
      await exportReportsToPdf({
        reports: filteredReports,
        entryType,
        heading: listHeading,
        lang,
        t,
      });
    } finally {
      setExportingType(null);
    }
  };

  const handleExportPpt = async () => {
    if (filteredReports.length === 0 || exportingType) return;
    setExportingType("pptx");
    try {
      await exportReportsToPpt({
        reports: filteredReports,
        entryType,
        heading: listHeading,
        lang,
        t,
      });
    } finally {
      setExportingType(null);
    }
  };

  const handlePrintPdf = () => {
    if (filteredReports.length === 0) return;
    window.print();
  };

  return (
    <section id={sectionId} className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <div className="flex items-center gap-2.5 min-w-0">
          <h2 className="text-lg font-semibold text-slate-900 truncate">
            {listHeading}
          </h2>
          <span className="text-xs font-mono tabular-nums text-slate-500 shrink-0">
            {filteredReports.length} / {reports.length}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportExcel}
            disabled={filteredReports.length === 0}
            className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-45 disabled:pointer-events-none text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
            <span>{t.exportExcelBtn}</span>
          </button>

          <button
            type="button"
            onClick={handleExportWord}
            disabled={filteredReports.length === 0}
            className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-45 disabled:pointer-events-none text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"
          >
            <FileText className="w-3.5 h-3.5 text-blue-700 shrink-0" />
            <span>{t.exportWordBtn}</span>
          </button>

          <button
            type="button"
            onClick={handleExportPdf}
            disabled={filteredReports.length === 0 || exportingType !== null}
            className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-45 disabled:pointer-events-none text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"
          >
            <FileDown className="w-3.5 h-3.5 text-rose-700 shrink-0" />
            <span>
              {exportingType === "pdf" ? t.exportingLabel : t.exportPdfBtn}
            </span>
          </button>

          <button
            type="button"
            onClick={handleExportPpt}
            disabled={filteredReports.length === 0 || exportingType !== null}
            className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-45 disabled:pointer-events-none text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"
          >
            <Presentation className="w-3.5 h-3.5 text-amber-700 shrink-0" />
            <span>
              {exportingType === "pptx" ? t.exportingLabel : t.exportPptBtn}
            </span>
          </button>

          <button
            type="button"
            onClick={handlePrintPdf}
            disabled={filteredReports.length === 0}
            className="min-h-[38px] px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-45 disabled:pointer-events-none text-xs font-semibold text-white inline-flex items-center gap-1.5 transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"
          >
            <Printer className="w-3.5 h-3.5 shrink-0" />
            <span>{t.printPdfBtn}</span>
          </button>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3 print:hidden">
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
          <div className="sm:col-span-7 relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t.searchPlaceholder[entryType]}
              aria-label={t.searchPlaceholder[entryType]}
              className="w-full min-h-[44px] pl-10 pr-3.5 py-2 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:border-indigo-600"
            />
          </div>

          <div className="sm:col-span-5">
            <select
              aria-label={t.filterLocationLabel}
              value={activeLocationFilter}
              onChange={(e) => setLocationFilter(e.target.value)}
              className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:border-indigo-600"
            >
              <option value="all">{t.allLocations}</option>
              {uniqueLocations.map((loc) => (
                <option key={loc} value={loc}>
                  {loc}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Interactive Segmented Status Filter */}
        <div
          role="group"
          aria-label={t.updateStatusLabel}
          className="grid grid-cols-2 sm:grid-cols-4 gap-1 p-1 bg-slate-100 rounded-xl"
        >
          {(
            [
              { key: "all", label: t.filterStatusAll },
              { key: "pending", label: t.status.pending },
              { key: "in_progress", label: t.status.in_progress },
              { key: "completed", label: t.status.completed },
            ] as const
          ).map((item) => {
            const active = statusFilter === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setStatusFilter(item.key)}
                className={`min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap truncate focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 ${
                  active
                    ? "bg-white text-slate-900 shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Items Feed */}
      {filteredReports.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-3 print:hidden">
          <p className="text-sm text-slate-600">{t.emptyItems[entryType]}</p>
          {(searchQuery ||
            activeLocationFilter !== "all" ||
            statusFilter !== "all") && (
            <button
              type="button"
              onClick={clearFilters}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 transition-colors whitespace-nowrap"
            >
              {t.emptyActionReset}
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-3 print:hidden">
          {filteredReports.map((report) => {
            const statusInfo = STATUS_META[report.status];
            const StatusIcon = statusInfo.Icon;
            const statusText = t.status[report.status];
            const workTypeText = t.workType[report.workType];
            const operatorDisplay = getOperatorDisplayName(report.operator, lang);
            const inAllowedScope =
              availableSections === null ||
              availableSections.includes(report.operator);
            const canEdit =
              (isSupervisorAccess && inAllowedScope) ||
              (report.operator === operatorName && report.status !== "completed");
            const canDelete =
              (isSupervisorAccess && inAllowedScope) ||
              (report.ownerId === currentUserId && report.operator === operatorName);
            const hasAnyMilestoneDate = Boolean(
              report.workRecordedDate ||
                report.workCheckMeasuredDate ||
                report.qaQcDate
            );
            const isEditingDates = editingDatesId === report.id;

            return (
              <article
                key={report.id}
                className="bg-white border border-slate-200 rounded-2xl p-5 transition-colors"
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    {report.entryType !== "report" && report.fileNumber && (
                      <p className="text-xs font-mono tabular-nums font-semibold text-indigo-700 mb-0.5 truncate">
                        {report.entryType === "mb"
                          ? t.mbNoPrefix
                          : report.entryType === "eoat"
                            ? t.eoatNoPrefix
                            : report.entryType === "letter"
                              ? t.letterNoPrefix
                              : report.entryType === "estimate"
                                ? t.estimateNoPrefix
                                : report.entryType === "nomination"
                                  ? t.nominationNoPrefix
                                  : report.entryType === "tender"
                                    ? t.tenderNoPrefix
                                    : report.entryType === "court"
                                      ? t.courtNoPrefix
                                      : report.entryType === "rti"
                                        ? t.rtiNoPrefix
                                        : report.entryType === "grievance"
                                          ? t.grievanceNoPrefix
                                          : t.fileNoPrefix}
                        : {report.fileNumber}
                      </p>
                    )}
                    <h3 className="text-base font-semibold text-slate-900 truncate">
                      {report.location}
                    </h3>
                    <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                      <span className="font-medium text-slate-700">
                        {workTypeText}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {t.operatorPrefix}:{" "}
                        <strong className="font-semibold text-slate-800">
                          {operatorDisplay}
                        </strong>
                      </span>
                      <span aria-hidden="true">·</span>
                      <time
                        dateTime={report.timestamp}
                        className="font-mono tabular-nums text-slate-500"
                      >
                        {formatDateTime(report.timestamp, lang)}
                      </time>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <span
                      className={`inline-flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap shrink-0 ${statusInfo.textClass}`}
                    >
                      <StatusIcon className="w-4 h-4 shrink-0" />
                      <span>{statusText}</span>
                    </span>

                    {canDelete && (
                      <button
                        type="button"
                        onClick={() => onDeleteReport(report.id, report.entryType)}
                        aria-label={`${deleteAriaLabel} - ${report.location}`}
                        title={deleteAriaLabel}
                        className="min-h-[40px] min-w-[40px] rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 inline-flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-600"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>

                <p className="mt-3 text-sm text-slate-700 leading-relaxed">
                  {report.details}
                </p>

                {hasAnyMilestoneDate && !isEditingDates && (
                  <dl className="mt-3 grid grid-cols-1 sm:grid-cols-3 gap-2.5 bg-slate-50 border border-slate-200/80 rounded-xl px-3.5 py-2.5 text-xs">
                    <div>
                      <dt className="text-slate-500 font-medium">
                        {t.lblWorkRecordedDate}
                      </dt>
                      <dd className="mt-0.5 font-mono tabular-nums font-semibold text-slate-800">
                        {report.workRecordedDate
                          ? formatShortDate(report.workRecordedDate, lang)
                          : t.dateNotSet}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-500 font-medium">
                        {t.lblWorkCheckMeasuredDate}
                      </dt>
                      <dd className="mt-0.5 font-mono tabular-nums font-semibold text-slate-800">
                        {report.workCheckMeasuredDate
                          ? formatShortDate(report.workCheckMeasuredDate, lang)
                          : t.dateNotSet}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-500 font-medium">
                        {t.lblQaQcDate}
                      </dt>
                      <dd className="mt-0.5 font-mono tabular-nums font-semibold text-slate-800">
                        {report.qaQcDate
                          ? formatShortDate(report.qaQcDate, lang)
                          : t.dateNotSet}
                      </dd>
                    </div>
                  </dl>
                )}

                {isEditingDates && canEdit && (
                  <form
                    onSubmit={(e) => handleSaveDates(e, report.id)}
                    className="mt-3 p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-3"
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <div>
                        <label
                          htmlFor={`edit-rec-${report.id}`}
                          className="block text-xs font-medium text-slate-600 mb-1"
                        >
                          {t.lblWorkRecordedDate}
                        </label>
                        <input
                          id={`edit-rec-${report.id}`}
                          type="date"
                          value={draftDates.workRecordedDate}
                          onChange={(e) =>
                            setDraftDates((prev) => ({
                              ...prev,
                              workRecordedDate: e.target.value,
                            }))
                          }
                          className="w-full min-h-[40px] px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-mono tabular-nums text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor={`edit-chk-${report.id}`}
                          className="block text-xs font-medium text-slate-600 mb-1"
                        >
                          {t.lblWorkCheckMeasuredDate}
                        </label>
                        <input
                          id={`edit-chk-${report.id}`}
                          type="date"
                          value={draftDates.workCheckMeasuredDate}
                          onChange={(e) =>
                            setDraftDates((prev) => ({
                              ...prev,
                              workCheckMeasuredDate: e.target.value,
                            }))
                          }
                          className="w-full min-h-[40px] px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-mono tabular-nums text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor={`edit-qa-${report.id}`}
                          className="block text-xs font-medium text-slate-600 mb-1"
                        >
                          {t.lblQaQcDate}
                        </label>
                        <input
                          id={`edit-qa-${report.id}`}
                          type="date"
                          value={draftDates.qaQcDate}
                          onChange={(e) =>
                            setDraftDates((prev) => ({
                              ...prev,
                              qaQcDate: e.target.value,
                            }))
                          }
                          className="w-full min-h-[40px] px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-mono tabular-nums text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"
                        />
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setEditingDatesId(null)}
                        className="min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-medium text-slate-700 transition-colors"
                      >
                        {t.cancelBtn}
                      </button>
                      <button
                        type="submit"
                        className="min-h-[38px] px-3.5 py-1.5 rounded-lg bg-indigo-700 hover:bg-indigo-800 text-xs font-semibold text-white transition-colors"
                      >
                        {t.saveDatesBtn}
                      </button>
                    </div>
                  </form>
                )}

                {isSupervisorAccess &&
                  onAssignSection &&
                  selectableOperators.length > 1 && (
                    <div className="mt-3 pt-3 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                      <label
                        htmlFor={`assign-sec-${report.id}`}
                        className="text-xs font-semibold text-indigo-900 whitespace-nowrap"
                      >
                        {t.lblSectionToAssign}:
                      </label>
                      <select
                        id={`assign-sec-${report.id}`}
                        value={report.operator}
                        onChange={(e) => {
                          const next = e.target.value;
                          if (next !== report.operator) {
                            onAssignSection(report.id, next);
                          }
                        }}
                        className="w-full sm:w-auto min-w-[210px] min-h-[38px] px-3 py-1.5 rounded-xl border border-indigo-200 bg-indigo-50/40 text-xs font-semibold text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:border-indigo-600"
                      >
                        {selectableOperators.map((op) => (
                          <option key={op.value} value={op.value}>
                            {lang === "te" ? op.te : op.en}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                {canEdit && (
                  <div className="mt-4 pt-3.5 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
                    <div className="flex items-center gap-3">
                      <span className="text-xs font-medium text-slate-500">
                        {t.updateStatusLabel}
                      </span>
                      {!isEditingDates && (
                        <button
                          type="button"
                          onClick={() => startEditingDates(report)}
                          className="min-h-[34px] px-2.5 py-1 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-medium text-slate-700 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"
                        >
                          <Calendar className="w-3.5 h-3.5 text-indigo-700 shrink-0" />
                          <span>{t.editDatesBtn}</span>
                        </button>
                      )}
                    </div>
                    <div
                      role="group"
                      aria-label={`${t.updateStatusLabel} - ${report.location}`}
                      className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-xl sm:w-auto"
                    >
                      {(["pending", "in_progress", "completed"] as const).map(
                        (statusKey) => {
                          const isSelected = report.status === statusKey;
                          return (
                            <button
                              key={statusKey}
                              type="button"
                              onClick={() => onUpdateStatus(report.id, statusKey)}
                              className={`min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 ${
                                isSelected
                                  ? "bg-white text-slate-900 shadow-xs"
                                  : "text-slate-600 hover:text-slate-900"
                              }`}
                            >
                              {t.status[statusKey]}
                            </button>
                          );
                        }
                      )}
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {/* Clean Printable Report Sheet (A4 Landscape PDF / Print) */}
      <div className="hidden print:block space-y-3">
        <div className="border-b border-slate-300 pb-2.5">
          <p className="text-xs font-semibold text-slate-700 mb-0.5">
            {t.deptBanner}
          </p>
          <h1 className="text-base font-bold text-slate-900">
            {t.brandTitle} — {listHeading}
          </h1>
          <div className="mt-1 flex flex-wrap items-center gap-3 text-[11px] text-slate-600 tabular-nums">
            <span>
              {t.printGeneratedOn}: {formatDateTime(new Date().toISOString(), lang)}
            </span>
            <span aria-hidden="true">·</span>
            <span>
              {t.printSummaryLine(
                filteredReports.length,
                pendingCount,
                inProgressCount,
                completedCount
              )}
            </span>
          </div>
        </div>

        <table className="w-full border-collapse text-[10px] leading-snug text-slate-900">
          <thead>
            <tr className="bg-slate-100">
              <th className="border border-slate-300 px-1.5 py-1.5 text-center font-bold">
                {t.printColSNo}
              </th>
              <th className="border border-slate-300 px-1.5 py-1.5 text-left font-bold">
                {t.printColRefNo}
              </th>
              <th className="border border-slate-300 px-1.5 py-1.5 text-left font-bold">
                {t.printColSection}
              </th>
              <th className="border border-slate-300 px-1.5 py-1.5 text-left font-bold">
                {t.printColDept}
              </th>
              <th className="border border-slate-300 px-1.5 py-1.5 text-left font-bold">
                {t.printColWorkType}
              </th>
              <th className="border border-slate-300 px-1.5 py-1.5 text-left font-bold">
                {t.printColDetails}
              </th>
              <th className="border border-slate-300 px-1.5 py-1.5 text-left font-bold whitespace-nowrap">
                {t.lblWorkRecordedDate}
              </th>
              <th className="border border-slate-300 px-1.5 py-1.5 text-left font-bold whitespace-nowrap">
                {t.lblWorkCheckMeasuredDate}
              </th>
              <th className="border border-slate-300 px-1.5 py-1.5 text-left font-bold whitespace-nowrap">
                {t.lblQaQcDate}
              </th>
              <th className="border border-slate-300 px-1.5 py-1.5 text-left font-bold whitespace-nowrap">
                {t.printColStatus}
              </th>
              <th className="border border-slate-300 px-1.5 py-1.5 text-left font-bold whitespace-nowrap">
                {t.printColLogged}
              </th>
            </tr>
          </thead>
          <tbody>
            {filteredReports.map((report, index) => (
              <tr key={report.id}>
                <td className="border border-slate-300 px-1.5 py-1.5 text-center font-mono tabular-nums">
                  {index + 1}
                </td>
                <td className="border border-slate-300 px-1.5 py-1.5 font-mono tabular-nums">
                  {report.fileNumber || "-"}
                </td>
                <td className="border border-slate-300 px-1.5 py-1.5">
                  {getOperatorDisplayName(report.operator, lang)}
                </td>
                <td className="border border-slate-300 px-1.5 py-1.5">
                  {report.location}
                </td>
                <td className="border border-slate-300 px-1.5 py-1.5">
                  {t.workType[report.workType]}
                </td>
                <td className="border border-slate-300 px-1.5 py-1.5">
                  {report.details}
                </td>
                <td className="border border-slate-300 px-1.5 py-1.5 font-mono tabular-nums whitespace-nowrap">
                  {report.workRecordedDate
                    ? formatShortDate(report.workRecordedDate, lang)
                    : "-"}
                </td>
                <td className="border border-slate-300 px-1.5 py-1.5 font-mono tabular-nums whitespace-nowrap">
                  {report.workCheckMeasuredDate
                    ? formatShortDate(report.workCheckMeasuredDate, lang)
                    : "-"}
                </td>
                <td className="border border-slate-300 px-1.5 py-1.5 font-mono tabular-nums whitespace-nowrap">
                  {report.qaQcDate ? formatShortDate(report.qaQcDate, lang) : "-"}
                </td>
                <td className="border border-slate-300 px-1.5 py-1.5 font-semibold whitespace-nowrap">
                  {t.status[report.status]}
                </td>
                <td className="border border-slate-300 px-1.5 py-1.5 font-mono tabular-nums whitespace-nowrap">
                  {formatDateTime(report.timestamp, lang)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
};
