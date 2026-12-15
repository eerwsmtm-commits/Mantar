import React, { useMemo, useState } from "react";
import { Eye, Mail, Pencil, Phone, Plus, Search, ShieldCheck, Trash2 } from "lucide-react";
import { OPERATORS, getOperatorDisplayName } from "../i18n";
import type { TranslationBundle } from "../i18n";
import type { Language, SectionAccessRecord } from "../types";
import { isSupervisorEligibleSection } from "../utils/sectionScope";

interface SectionAccessPanelProps {
  lang: Language;
  t: TranslationBundle;
  records: SectionAccessRecord[];
  onAssignAccess: (payload: {
    phoneNumber?: string;
    email?: string;
    section: string;
    isSupervisor: boolean;
  }) => Promise<void>;
  onRevokeAccess: (accessId: string) => Promise<void>;
  onPreviewRecord?: (record: SectionAccessRecord) => void;
}

function normalizePhoneInput(countryCode: string, rawDigits: string): string {
  const trimmed = rawDigits.trim();
  if (trimmed.startsWith("+")) {
    return `+${trimmed.replace(/\D/g, "")}`;
  }
  const cleanCode = `+${countryCode.replace(/\D/g, "")}`;
  let cleanDigits = trimmed.replace(/\D/g, "");
  if (cleanCode === "+91" && cleanDigits.length === 11 && cleanDigits.startsWith("0")) {
    cleanDigits = cleanDigits.slice(1);
  }
  return `${cleanCode}${cleanDigits}`;
}

function formatReadableAccessError(err: unknown, fallback: string): string {
  if (!(err instanceof Error)) return fallback;
  const raw = err.message;
  if (raw.startsWith("{")) {
    try {
      const parsed = JSON.parse(raw) as { error?: string };
      if (parsed.error) return parsed.error;
    } catch {
      // Fall through to raw message
    }
  }
  return raw || fallback;
}

export const SectionAccessPanel: React.FC<SectionAccessPanelProps> = ({
  lang,
  t,
  records,
  onAssignAccess,
  onRevokeAccess,
  onPreviewRecord,
}) => {
  const [identifierType, setIdentifierType] = useState<"phone" | "email" | "both">("phone");
  const [countryCode, setCountryCode] = useState("+91");
  const [phoneInput, setPhoneInput] = useState("");
  const [emailInput, setEmailInput] = useState("");
  const [section, setSection] = useState("DAO");
  const [isSupervisor, setIsSupervisor] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const coveredSectionsCount = useMemo(() => {
    return new Set(records.map((rec) => rec.section)).size;
  }, [records]);

  const canAssignSupervisor = isSupervisorEligibleSection(section);

  const handleSectionChange = (nextSection: string) => {
    setSection(nextSection);
    setIsSupervisor(isSupervisorEligibleSection(nextSection));
  };

  const handleEditRecord = (rec: SectionAccessRecord) => {
    setErrorMsg(null);
    if (rec.phoneNumber || rec.id.startsWith("+")) {
      const fullPhone = rec.phoneNumber || rec.id;
      setIdentifierType("phone");
      if (fullPhone.startsWith("+91") && fullPhone.length > 3) {
        setCountryCode("+91");
        setPhoneInput(fullPhone.slice(3));
      } else {
        setPhoneInput(fullPhone);
      }
    } else if (rec.email || rec.id.includes("@")) {
      setIdentifierType("email");
      setEmailInput(rec.email || rec.id);
    }
    setSection(rec.section);
    setIsSupervisor(rec.isSupervisor && isSupervisorEligibleSection(rec.section));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const payload: {
      phoneNumber?: string;
      email?: string;
      section: string;
      isSupervisor: boolean;
    } = { section, isSupervisor: canAssignSupervisor && isSupervisor };

    if (identifierType === "phone" || identifierType === "both") {
      const cleaned = normalizePhoneInput(countryCode, phoneInput);
      if (!/^\+[0-9]{7,15}$/.test(cleaned)) {
        setErrorMsg(t.authInvalidPhone);
        return;
      }
      payload.phoneNumber = cleaned;
    }

    if (identifierType === "email" || identifierType === "both") {
      const cleanedEmail = emailInput.trim().toLowerCase();
      if (
        cleanedEmail.length > 254 ||
        !/^[a-z0-9._%+\-]+@gmail\.com$/.test(cleanedEmail)
      ) {
        setErrorMsg(t.accessInvalidEmail);
        return;
      }
      payload.email = cleanedEmail;
    }

    setSaving(true);
    try {
      await onAssignAccess(payload);
      if (identifierType === "phone" || identifierType === "both") {
        setPhoneInput("");
      }
      if (identifierType === "email" || identifierType === "both") {
        setEmailInput("");
      }
    } catch (err) {
      setErrorMsg(formatReadableAccessError(err, t.authGenericError));
    } finally {
      setSaving(false);
    }
  };

  const filteredRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return records;
    return records.filter((rec) => {
      const identifier = (rec.phoneNumber || rec.email || rec.id).toLowerCase();
      const secName = getOperatorDisplayName(rec.section, lang).toLowerCase();
      return identifier.includes(q) || secName.includes(q) || rec.section.toLowerCase().includes(q);
    });
  }, [records, searchQuery, lang]);

  return (
    <section
      id="section-access"
      className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4 scroll-mt-20"
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-indigo-700 shrink-0" />
            <span>{t.accessPanelTitle}</span>
          </h2>
          <p className="text-xs text-slate-500 mt-1 leading-relaxed">
            {t.accessPanelSubtitle}
          </p>
        </div>
        <div className="flex flex-col items-end gap-1 shrink-0">
          {records.length > 0 && (
            <span className="text-[11px] font-semibold text-indigo-700 bg-indigo-50 px-2 py-1 rounded-md whitespace-nowrap tabular-nums">
              {t.accessRegisteredCount(records.length)}
            </span>
          )}
          <span className="text-[11px] text-slate-500 whitespace-nowrap tabular-nums">
            {t.accessCoverageLabel(coveredSectionsCount, OPERATORS.length)}
          </span>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-3 pt-2 border-t border-slate-100">
        <div
          role="tablist"
          className="grid grid-cols-3 gap-1.5 p-1 bg-slate-100 rounded-xl border border-slate-200/80"
        >
          <button
            type="button"
            role="tab"
            aria-selected={identifierType === "phone"}
            onClick={() => {
              setIdentifierType("phone");
              setErrorMsg(null);
            }}
            className={`min-h-[38px] px-2 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1 transition-colors whitespace-nowrap ${
              identifierType === "phone"
                ? "bg-emerald-700 text-white shadow-xs"
                : "text-slate-700 hover:bg-white/80 hover:text-emerald-800"
            }`}
          >
            <Phone className="w-3.5 h-3.5 shrink-0" />
            <span>{t.accessTypePhone}</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={identifierType === "email"}
            onClick={() => {
              setIdentifierType("email");
              setErrorMsg(null);
            }}
            className={`min-h-[38px] px-2 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1 transition-colors whitespace-nowrap ${
              identifierType === "email"
                ? "bg-indigo-700 text-white shadow-xs"
                : "text-slate-700 hover:bg-white/80 hover:text-indigo-800"
            }`}
          >
            <Mail className="w-3.5 h-3.5 shrink-0" />
            <span>{t.accessTypeEmail}</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={identifierType === "both"}
            onClick={() => {
              setIdentifierType("both");
              setErrorMsg(null);
            }}
            className={`min-h-[38px] px-2 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1 transition-colors whitespace-nowrap ${
              identifierType === "both"
                ? "bg-teal-700 text-white shadow-xs"
                : "text-slate-700 hover:bg-white/80 hover:text-teal-800"
            }`}
          >
            <span>{t.accessTypeBoth}</span>
          </button>
        </div>

        {(identifierType === "phone" || identifierType === "both") && (
          <div>
            <label
              htmlFor="access-phone"
              className="block text-xs font-medium text-slate-700 mb-1"
            >
              {t.authPhoneLabel}
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                aria-label="Country code"
                value={countryCode}
                onChange={(e) => setCountryCode(e.target.value)}
                className="w-16 min-h-[44px] px-2 py-2 rounded-xl border border-slate-300 bg-slate-50 text-sm font-mono tabular-nums text-slate-900 text-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"
              />
              <input
                id="access-phone"
                type="tel"
                inputMode="numeric"
                required={identifierType === "phone" || identifierType === "both"}
                value={phoneInput}
                onChange={(e) => setPhoneInput(e.target.value)}
                placeholder={t.authPhonePlaceholder}
                className="flex-1 min-w-0 min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-sm font-mono tabular-nums text-slate-900 placeholder:font-sans placeholder:text-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"
              />
            </div>
            <p className="text-[11px] text-slate-500 mt-1">{t.accessPhoneHelper}</p>
          </div>
        )}

        {(identifierType === "email" || identifierType === "both") && (
          <div>
            <label
              htmlFor="access-email"
              className="block text-xs font-medium text-slate-700 mb-1"
            >
              {t.accessEmailLabel}
            </label>
            <input
              id="access-email"
              type="email"
              required={identifierType === "email" || identifierType === "both"}
              maxLength={254}
              value={emailInput}
              onChange={(e) => setEmailInput(e.target.value)}
              placeholder={t.accessEmailPlaceholder}
              className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-sm font-mono text-slate-900 placeholder:font-sans placeholder:text-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"
            />
          </div>
        )}

        <div>
          <label
            htmlFor="access-section"
            className="block text-xs font-medium text-slate-700 mb-1"
          >
            {t.authSectionLabel}
          </label>
          <select
            id="access-section"
            value={section}
            onChange={(e) => handleSectionChange(e.target.value)}
            className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"
          >
            {OPERATORS.map((op) => (
              <option key={op.value} value={op.value}>
                {lang === "te" ? op.te : op.en}
              </option>
            ))}
          </select>
        </div>

        {canAssignSupervisor && (
          <label className="flex items-center gap-2.5 text-xs font-medium text-slate-700 min-h-[40px] cursor-pointer">
            <input
              type="checkbox"
              checked={isSupervisor}
              onChange={(e) => setIsSupervisor(e.target.checked)}
              className="w-4 h-4 rounded border-slate-300 text-indigo-700 focus:ring-indigo-600"
            />
            <span>{t.accessSupervisorToggle}</span>
          </label>
        )}

        {errorMsg && (
          <p className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg p-2.5">
            {errorMsg}
          </p>
        )}

        <button
          type="submit"
          disabled={saving}
          className="w-full min-h-[44px] px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>{t.accessSaveBtn}</span>
        </button>
      </form>

      {records.length > 0 && (
        <div className="pt-3 border-t border-slate-100 space-y-2.5">
          {records.length > 4 && (
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t.accessSearchPlaceholder}
                className="w-full min-h-[38px] pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-xs text-slate-900 placeholder:text-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"
              />
            </div>
          )}

          <div className="max-h-72 overflow-y-auto divide-y divide-slate-100">
            {filteredRecords.map((rec) => (
              <div
                key={rec.id}
                className="flex items-center justify-between gap-2 py-2 text-xs"
              >
                <div className="min-w-0">
                  <p className="font-mono tabular-nums font-semibold text-slate-900 truncate">
                    {rec.phoneNumber || rec.email || rec.id}
                  </p>
                  <p className="text-slate-500 mt-0.5 truncate">
                    {getOperatorDisplayName(rec.section, lang)}
                    {rec.isSupervisor ? ` · ${t.roleSupervisor}` : ""}
                  </p>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  {onPreviewRecord && (
                    <button
                      type="button"
                      onClick={() => onPreviewRecord(rec)}
                      aria-label={`${t.previewRowBtn} ${rec.id}`}
                      title={t.previewOfficerBtn}
                      className="min-h-[36px] min-w-[36px] rounded-lg text-slate-400 hover:text-indigo-700 hover:bg-indigo-50 inline-flex items-center justify-center transition-colors"
                    >
                      <Eye className="w-3.5 h-3.5" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => handleEditRecord(rec)}
                    aria-label={`${t.accessEditBtn} ${rec.id}`}
                    title={t.accessEditBtn}
                    className="min-h-[36px] min-w-[36px] rounded-lg text-slate-400 hover:text-indigo-700 hover:bg-indigo-50 inline-flex items-center justify-center transition-colors"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void onRevokeAccess(rec.id)}
                    aria-label={`Revoke ${rec.id}`}
                    className="min-h-[36px] min-w-[36px] rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 inline-flex items-center justify-center transition-colors"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
};
