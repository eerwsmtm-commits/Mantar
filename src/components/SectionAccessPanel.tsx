import React, { useState } from "react";
import { Mail, Phone, Plus, ShieldCheck, Trash2 } from "lucide-react";
import { OPERATORS, getOperatorDisplayName } from "../i18n";
import type { TranslationBundle } from "../i18n";
import type { Language, SectionAccessRecord } from "../types";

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
}

export const SectionAccessPanel: React.FC<SectionAccessPanelProps> = ({
  lang,
  t,
  records,
  onAssignAccess,
  onRevokeAccess,
}) => {
  const [identifierType, setIdentifierType] = useState<"phone" | "email">("phone");
  const [phoneInput, setPhoneInput] = useState("+91");
  const [emailInput, setEmailInput] = useState("");
  const [section, setSection] = useState("DAO");
  const [isSupervisor, setIsSupervisor] = useState(true);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSectionChange = (nextSection: string) => {
    setSection(nextSection);
    setIsSupervisor(
      nextSection === "DAO" ||
        nextSection === "EE" ||
        nextSection.startsWith("DEE") ||
        nextSection.startsWith("D RWS&S E ")
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    let payload: {
      phoneNumber?: string;
      email?: string;
      section: string;
      isSupervisor: boolean;
    };

    if (identifierType === "phone") {
      const cleaned = phoneInput.replace(/[^\d+]/g, "");
      if (!/^\+[0-9]{7,15}$/.test(cleaned)) {
        setErrorMsg(t.authInvalidPhone);
        return;
      }
      payload = { phoneNumber: cleaned, section, isSupervisor };
    } else {
      const cleanedEmail = emailInput.trim().toLowerCase();
      if (
        cleanedEmail.length > 254 ||
        !/^[a-z0-9._%+\-]+@[a-z0-9.\-]+\.[a-z]{2,}$/.test(cleanedEmail)
      ) {
        setErrorMsg(t.accessInvalidEmail);
        return;
      }
      payload = { email: cleanedEmail, section, isSupervisor };
    }

    setSaving(true);
    try {
      await onAssignAccess(payload);
      if (identifierType === "phone") {
        setPhoneInput("+91");
      } else {
        setEmailInput("");
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : t.authGenericError);
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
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
      </div>

      <form onSubmit={handleSubmit} className="space-y-3 pt-2 border-t border-slate-100">
        <div
          role="tablist"
          className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-xl"
        >
          <button
            type="button"
            role="tab"
            aria-selected={identifierType === "phone"}
            onClick={() => {
              setIdentifierType("phone");
              setErrorMsg(null);
            }}
            className={`min-h-[38px] px-2.5 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
              identifierType === "phone"
                ? "bg-white text-slate-900 shadow-xs"
                : "text-slate-600 hover:text-slate-900"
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
            className={`min-h-[38px] px-2.5 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
              identifierType === "email"
                ? "bg-white text-slate-900 shadow-xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <Mail className="w-3.5 h-3.5 shrink-0" />
            <span>{t.accessTypeEmail}</span>
          </button>
        </div>

        {identifierType === "phone" ? (
          <div>
            <label
              htmlFor="access-phone"
              className="block text-xs font-medium text-slate-700 mb-1"
            >
              {t.authPhoneLabel}
            </label>
            <input
              id="access-phone"
              type="tel"
              required
              value={phoneInput}
              onChange={(e) => setPhoneInput(e.target.value)}
              placeholder="+919876543210"
              className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-sm font-mono tabular-nums text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"
            />
          </div>
        ) : (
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
              required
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

        <label className="flex items-center gap-2.5 text-xs font-medium text-slate-700 min-h-[40px] cursor-pointer">
          <input
            type="checkbox"
            checked={isSupervisor}
            onChange={(e) => setIsSupervisor(e.target.checked)}
            className="w-4 h-4 rounded border-slate-300 text-indigo-700 focus:ring-indigo-600"
          />
          <span>{t.accessSupervisorToggle}</span>
        </label>

        {errorMsg && (
          <p className="text-xs text-rose-700">{errorMsg}</p>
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
        <div className="pt-3 border-t border-slate-100 space-y-2">
          {records.map((rec) => (
            <div
              key={rec.id}
              className="flex items-center justify-between gap-3 py-2 border-b border-slate-100 last:border-b-0 text-xs"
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
              <button
                type="button"
                onClick={() => void onRevokeAccess(rec.id)}
                aria-label={`Revoke ${rec.id}`}
                className="min-h-[40px] min-w-[40px] rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 inline-flex items-center justify-center transition-colors shrink-0"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      )}
    </section>
  );
};
