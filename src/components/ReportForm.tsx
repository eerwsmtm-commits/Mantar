import React, { useEffect, useMemo, useState } from "react";
import { ChevronDown, Clock, Plus } from "lucide-react";
import { formatDateTime } from "../data/demoReports";
import { OPERATORS } from "../i18n";
import type { TranslationBundle } from "../i18n";
import type { EntryType, Language, WorkType } from "../types";
import { KRISHNA_MANDAL_DIRECTORY } from "../utils/pmajayExtractor";

interface ReportFormProps {
  lang: Language;
  t: TranslationBundle;
  entryType: EntryType;
  isSupervisorAccess?: boolean;
  defaultSection?: string;
  availableSections?: string[] | null;
  onSubmitReport: (data: {
    entryType: EntryType;
    fileNumber: string;
    section?: string;
    location: string;
    workType: WorkType;
    details: string;
    workRecordedDate: string;
    workCheckMeasuredDate: string;
    qaQcDate: string;
  }) => void;
}

function inferSectionFromLocation(loc: string): string | null {
  const lower = loc.toLowerCase();
  if (!lower.trim()) return null;
  if (lower.includes("avanigadda") || lower.includes("అవనిగడ్డ")) return "AE/AEE Avanigadda";
  if (lower.includes("challapalli") || lower.includes("challapalle") || lower.includes("చల్లపల్లి")) {
    return "AE/AEE Challapalli";
  }
  if (lower.includes("koduru") || lower.includes("kodur") || lower.includes("కోడూరు")) {
    return "AE/AEE Koduru";
  }
  if (lower.includes("mopidevi") || lower.includes("మోపిదేవి")) return "AE/AEE Mopidevi";
  if (lower.includes("ghantasala") || lower.includes("gantasala") || lower.includes("ఘంటసాల")) return "AE/AEE Ghantasala";
  if (lower.includes("nagayalanka") || lower.includes("నగాయలంక") || lower.includes("నాగాయలంక")) {
    return "AE/AEE Nagayalanka";
  }
  if (lower.includes("machilipatnam") || lower.includes("mtm") || lower.includes("bandar") || lower.includes("మచిలీపట్నం") || lower.includes("బందరు")) {
    return "AEE Machilipatnam";
  }
  if (lower.includes("pedana") || lower.includes("పెడన")) return "AEE Pedana";
  if (lower.includes("bantumilli") || lower.includes("బంటుమిల్లి")) return "AEE Bantumilli";
  if (lower.includes("kruthivennu") || lower.includes("krithivennu") || lower.includes("కృతివెన్ను")) {
    return "AEE Kruthivennu";
  }
  if (lower.includes("guduru") || lower.includes("gudur") || lower.includes("గూడూరు")) {
    return "AEE Guduru";
  }
  if (lower.includes("gudiwada") || lower.includes("gudivada") || lower.includes("గుడివాడ")) {
    return "AEE Gudiwada";
  }
  if (lower.includes("gudlavalleru") || lower.includes("గుడ్లవల్లేరు")) return "AEE Gudlavalleru";
  if (lower.includes("nandivada") || lower.includes("నందివాడ")) return "AEE Nandivada";
  if (lower.includes("pamarru") || lower.includes("పామర్రు")) return "AEE Pamarru";
  if (lower.includes("movva") || lower.includes("మొవ్వ")) return "AEE Movva";
  if (lower.includes("pedaparupudi") || lower.includes("పెదపారుపూడి")) return "AEE Pedaparupudi";
  if (lower.includes("pamidimukkala") || lower.includes("పామిడిముక్కల")) return "AEE Pamidimukkala";
  if (lower.includes("thotlavalluru") || lower.includes("totlavalluru") || lower.includes("తోట్లవల్లూరు")) {
    return "AEE Thotlavalluru";
  }
  if (lower.includes("gannavaram") || lower.includes("గన్నవరం")) return "AEE Gannavaram";
  if (lower.includes("unguturu") || lower.includes("ఉంగుటూరు")) return "AEE Unguturu";
  if (lower.includes("bapulapadu") || lower.includes("బాపులపాడు")) return "AEE Bapulapadu";
  if (lower.includes("uyyuru") || lower.includes("vuyyuru") || lower.includes("ఉయ్యూరు")) {
    return "AEE Uyyuru";
  }
  if (lower.includes("kankipadu") || lower.includes("కంకిపాడు")) return "AEE Kankipadu";
  if (lower.includes("penamaluru") || lower.includes("పెనమలూరు")) return "AEE Penamaluru";
  if (lower.includes("qa&qc") || lower.includes("qa/qc") || lower.includes("qa qc") || lower.includes("quality")) {
    return "DEE QA&QC";
  }
  if (lower.includes("special dee")) return "Special DEE";
  if (lower.includes("special aee") || lower.includes("special ae")) return "Special AEE";
  if (
    lower.includes("accounts") ||
    lower.includes("bill") ||
    lower.includes("dao") ||
    lower.includes("divisional accounts") ||
    lower.includes("manager")
  ) {
    return "DAO";
  }
  if (lower.includes("executive engineer")) return "EE";
  if (lower.includes("lab") || lower.includes("testing") || lower.includes("ల్యాబ్")) {
    return "Water Testing Lab";
  }
  return null;
}

export const ReportForm: React.FC<ReportFormProps> = ({
  lang,
  t,
  entryType,
  isSupervisorAccess = false,
  defaultSection,
  availableSections = null,
  onSubmitReport,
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

  const [isOpen, setIsOpen] = useState(true);
  const [fileNumber, setFileNumber] = useState("");
  const [targetSection, setTargetSection] = useState(fallbackSection);
  const [sectionManuallyPicked, setSectionManuallyPicked] = useState(false);
  const [location, setLocation] = useState("");
  const [workType, setWorkType] = useState<WorkType>("inspection");
  const [details, setDetails] = useState("");
  const [workRecordedDate, setWorkRecordedDate] = useState("");
  const [workCheckMeasuredDate, setWorkCheckMeasuredDate] = useState("");
  const [qaQcDate, setQaQcDate] = useState("");
  const [liveTime, setLiveTime] = useState(() =>
    formatDateTime(new Date().toISOString(), lang)
  );

  const canPickMultipleSections =
    isSupervisorAccess && selectableOperators.length > 1;

  useEffect(() => {
    if (
      !sectionManuallyPicked ||
      !selectableOperators.some((o) => o.value === targetSection)
    ) {
      setTargetSection(fallbackSection);
    }
  }, [fallbackSection, selectableOperators, sectionManuallyPicked, targetSection]);

  useEffect(() => {
    setLiveTime(formatDateTime(new Date().toISOString(), lang));
    const timer = window.setInterval(() => {
      setLiveTime(formatDateTime(new Date().toISOString(), lang));
    }, 15000);
    return () => window.clearInterval(timer);
  }, [lang]);

  const handleLocationChange = (nextLocation: string) => {
    setLocation(nextLocation);
    if (canPickMultipleSections && !sectionManuallyPicked) {
      const inferred = inferSectionFromLocation(nextLocation);
      if (inferred && selectableOperators.some((o) => o.value === inferred)) {
        setTargetSection(inferred);
      }
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedLoc = location.trim();
    const trimmedDetails = details.trim();
    if (!trimmedLoc || !trimmedDetails) return;

    onSubmitReport({
      entryType,
      fileNumber: entryType === "report" ? "" : fileNumber.trim().slice(0, 60),
      section: canPickMultipleSections ? targetSection : undefined,
      location: trimmedLoc,
      workType,
      details: trimmedDetails,
      workRecordedDate,
      workCheckMeasuredDate,
      qaQcDate,
    });

    setFileNumber("");
    setLocation("");
    setWorkType("inspection");
    setDetails("");
    setWorkRecordedDate("");
    setWorkCheckMeasuredDate("");
    setQaQcDate("");
    setSectionManuallyPicked(false);
    setTargetSection(fallbackSection);
  };

  return (
    <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-expanded={isOpen}
        className="w-full min-h-[52px] px-5 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-slate-50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-inset"
      >
        <span className="flex items-center gap-2.5 min-w-0">
          <Plus className="w-4 h-4 text-indigo-700 shrink-0" />
          <span className="text-base font-semibold text-slate-900 truncate">
            {t.formHeading[entryType]}
          </span>
        </span>
        <span className="flex items-center gap-1.5 text-xs font-medium text-slate-500 whitespace-nowrap shrink-0">
          <span className="hidden sm:inline">
            {isOpen ? t.formToggleHide : t.formToggleShow}
          </span>
          <ChevronDown
            className={`w-4 h-4 text-slate-500 transition-transform duration-200 ${
              isOpen ? "rotate-180" : ""
            }`}
          />
        </span>
      </button>

      {isOpen && (
        <form
          onSubmit={handleSubmit}
          className="px-5 pb-5 pt-4 border-t border-slate-100 space-y-4"
        >
          {entryType !== "report" && (
            <div>
              <label
                htmlFor="file-number"
                className="block text-sm font-medium text-slate-800 mb-1.5"
              >
                {entryType === "mb"
                  ? t.lblMbNumber
                  : entryType === "eoat"
                    ? t.lblEoatNumber
                    : entryType === "letter"
                      ? t.lblLetterNumber
                      : entryType === "estimate"
                        ? t.lblEstimateNumber
                        : entryType === "nomination"
                          ? t.lblNominationNumber
                          : entryType === "tender"
                            ? t.lblTenderNumber
                            : entryType === "court"
                              ? t.lblCourtNumber
                              : entryType === "rti"
                                ? t.lblRtiNumber
                                : entryType === "grievance"
                                  ? t.lblGrievanceNumber
                                  : t.lblFileNumber}
              </label>
              <input
                id="file-number"
                type="text"
                maxLength={60}
                value={fileNumber}
                onChange={(e) => setFileNumber(e.target.value)}
                placeholder={
                  entryType === "mb"
                    ? t.phMbNumber
                    : entryType === "eoat"
                      ? t.phEoatNumber
                      : entryType === "letter"
                        ? t.phLetterNumber
                        : entryType === "estimate"
                          ? t.phEstimateNumber
                          : entryType === "nomination"
                            ? t.phNominationNumber
                            : entryType === "tender"
                              ? t.phTenderNumber
                              : entryType === "court"
                                ? t.phCourtNumber
                                : entryType === "rti"
                                  ? t.phRtiNumber
                                  : entryType === "grievance"
                                    ? t.phGrievanceNumber
                                    : t.phFileNumber
                }
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-sm font-mono text-slate-900 placeholder:text-slate-400 placeholder:font-sans focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:border-indigo-600"
              />
            </div>
          )}

          {canPickMultipleSections && (
            <div>
              <label
                htmlFor="report-assign-section"
                className="block text-sm font-semibold text-indigo-900 mb-1.5"
              >
                {t.lblSectionToAssign} <span className="text-rose-600">*</span>
              </label>
              <select
                id="report-assign-section"
                value={targetSection}
                onChange={(e) => {
                  setTargetSection(e.target.value);
                  setSectionManuallyPicked(true);
                }}
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-indigo-200 bg-indigo-50/40 text-sm font-semibold text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:border-indigo-600"
              >
                {selectableOperators.map((op) => (
                  <option key={op.value} value={op.value}>
                    {lang === "te" ? op.te : op.en}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label
              htmlFor="report-location"
              className="block text-sm font-medium text-slate-800 mb-1.5"
            >
              {t.lblLocation} <span className="text-rose-600">*</span>
            </label>
            <input
              id="report-location"
              list="mandal-section-suggestions"
              type="text"
              required
              maxLength={120}
              value={location}
              onChange={(e) => handleLocationChange(e.target.value)}
              placeholder={t.phLocation}
              className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:border-indigo-600"
            />
            <datalist id="mandal-section-suggestions">
              {KRISHNA_MANDAL_DIRECTORY.map((m) => (
                <option key={m.mandal} value={`${m.mandal} Mandal`} />
              ))}
              <option value="Accounts" />
              <option value="Executive Desk" />
              <option value="Rural Water Supply" />
            </datalist>
          </div>

          <div>
            <label
              htmlFor="report-work-type"
              className="block text-sm font-medium text-slate-800 mb-1.5"
            >
              {t.lblWorkType} <span className="text-rose-600">*</span>
            </label>
            <select
              id="report-work-type"
              value={workType}
              onChange={(e) => setWorkType(e.target.value as WorkType)}
              className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:border-indigo-600"
            >
              <option value="inspection">{t.workType.inspection}</option>
              <option value="repair">{t.workType.repair}</option>
              <option value="daily_update">{t.workType.daily_update}</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="report-details"
              className="block text-sm font-medium text-slate-800 mb-1.5"
            >
              {t.lblDetails[entryType]} <span className="text-rose-600">*</span>
            </label>
            <textarea
              id="report-details"
              rows={3}
              required
              maxLength={1000}
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              placeholder={t.phDetails[entryType]}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 placeholder:text-slate-400 leading-relaxed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:border-indigo-600"
            />
          </div>

          {/* Work Recorded, Check Measured & QA/QC Dates */}
          <div className="pt-2 space-y-2.5">
            <p className="text-xs font-semibold text-slate-700">
              {t.lblMilestoneDatesSection}
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div>
                <label
                  htmlFor="work-recorded-date"
                  className="block text-xs font-medium text-slate-600 mb-1"
                >
                  {t.lblWorkRecordedDate}
                </label>
                <input
                  id="work-recorded-date"
                  type="date"
                  value={workRecordedDate}
                  onChange={(e) => setWorkRecordedDate(e.target.value)}
                  className="w-full min-h-[42px] px-2.5 py-1.5 rounded-xl border border-slate-300 bg-white text-xs font-mono tabular-nums text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:border-indigo-600"
                />
              </div>

              <div>
                <label
                  htmlFor="work-check-measured-date"
                  className="block text-xs font-medium text-slate-600 mb-1"
                >
                  {t.lblWorkCheckMeasuredDate}
                </label>
                <input
                  id="work-check-measured-date"
                  type="date"
                  value={workCheckMeasuredDate}
                  onChange={(e) => setWorkCheckMeasuredDate(e.target.value)}
                  className="w-full min-h-[42px] px-2.5 py-1.5 rounded-xl border border-slate-300 bg-white text-xs font-mono tabular-nums text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:border-indigo-600"
                />
              </div>

              <div>
                <label
                  htmlFor="qa-qc-date"
                  className="block text-xs font-medium text-slate-600 mb-1"
                >
                  {t.lblQaQcDate}
                </label>
                <input
                  id="qa-qc-date"
                  type="date"
                  value={qaQcDate}
                  onChange={(e) => setQaQcDate(e.target.value)}
                  className="w-full min-h-[42px] px-2.5 py-1.5 rounded-xl border border-slate-300 bg-white text-xs font-mono tabular-nums text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:border-indigo-600"
                />
              </div>
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600">
            <div>
              <span className="text-slate-500">{t.lblDateTime}: </span>
              <span className="font-mono tabular-nums font-medium text-slate-800">
                {liveTime}
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="text-slate-500">{t.lblDefaultStatus}:</span>
              <span className="inline-flex items-center gap-1 font-semibold text-amber-700">
                <Clock className="w-3.5 h-3.5 shrink-0" />
                {t.status.pending}
              </span>
            </div>
          </div>

          <button
            type="submit"
            className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-indigo-700 hover:bg-indigo-800 active:scale-[0.99] text-white text-sm font-semibold transition-all whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2"
          >
            {t.submitBtn[entryType]}
          </button>
        </form>
      )}
    </section>
  );
};
