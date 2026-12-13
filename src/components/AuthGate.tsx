import React, { useEffect, useRef, useState } from "react";
import {
  GoogleAuthProvider,
  RecaptchaVerifier,
  signInWithPhoneNumber,
  signInWithPopup,
} from "firebase/auth";
import type { ConfirmationResult } from "firebase/auth";
import { AlertCircle, ArrowLeft, LogIn, Phone } from "lucide-react";
import { auth, googleProvider, setGoogleAccessToken } from "../firebase";
import { OPERATORS } from "../i18n";
import type { TranslationBundle } from "../i18n";
import type { Language } from "../types";

interface AuthGateProps {
  lang: Language;
  t: TranslationBundle;
  selectedSection: string;
  onSelectSection: (section: string) => void;
  onToggleLang: () => void;
  authNotice: string | null;
  onClearNotice: () => void;
}

type SignInMethod = "phone" | "google";

declare global {
  interface Window {
    recaptchaVerifier?: RecaptchaVerifier;
  }
}

export const AuthGate: React.FC<AuthGateProps> = ({
  lang,
  t,
  selectedSection,
  onSelectSection,
  onToggleLang,
  authNotice,
  onClearNotice,
}) => {
  const [signInMethod, setSignInMethod] = useState<SignInMethod>("phone");
  const [countryCode, setCountryCode] = useState("+91");
  const [phoneDigits, setPhoneDigits] = useState("");
  const [otpCode, setOtpCode] = useState("");
  const [confirmationResult, setConfirmationResult] =
    useState<ConfirmationResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const recaptchaRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    return () => {
      if (window.recaptchaVerifier) {
        try {
          window.recaptchaVerifier.clear();
        } catch {
          // Ignore cleanup error
        }
        window.recaptchaVerifier = undefined;
      }
    };
  }, []);

  const getFormattedPhone = () => {
    const cleanCode = countryCode.startsWith("+")
      ? countryCode.replace(/[^\d+]/g, "")
      : `+${countryCode.replace(/\D/g, "")}`;
    const cleanDigits = phoneDigits.replace(/\D/g, "");
    return `${cleanCode}${cleanDigits}`;
  };

  const mapAuthError = (err: unknown): string => {
    const code =
      typeof err === "object" && err !== null && "code" in err
        ? String((err as { code?: unknown }).code)
        : "";
    if (code === "auth/operation-not-allowed") {
      return t.authPhoneDisabledHelp;
    }
    if (code === "auth/billing-not-enabled") {
      return t.authBillingHelp;
    }
    if (code === "auth/invalid-phone-number") {
      return t.authInvalidPhone;
    }
    if (code === "auth/invalid-verification-code") {
      return t.authInvalidOtp;
    }
    if (code === "auth/code-expired") {
      return t.authOtpExpired;
    }
    if (code === "auth/too-many-requests") {
      return t.authTooManyRequests;
    }
    if (code === "auth/unauthorized-domain") {
      return t.authUnauthorizedDomain;
    }
    if (code === "auth/popup-closed-by-user" || code === "auth/cancelled-popup-request") {
      return t.authPopupClosed;
    }
    return err instanceof Error ? err.message : t.authGenericError;
  };

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const formattedPhone = getFormattedPhone();
    if (!/^\+[0-9]{7,15}$/.test(formattedPhone)) {
      setErrorMsg(t.authInvalidPhone);
      return;
    }

    setLoading(true);
    try {
      if (window.recaptchaVerifier) {
        try {
          window.recaptchaVerifier.clear();
        } catch {
          // Ignore reset error
        }
        window.recaptchaVerifier = undefined;
      }

      if (!recaptchaRef.current) {
        throw new Error("reCAPTCHA container unavailable.");
      }

      const verifier = new RecaptchaVerifier(auth, recaptchaRef.current, {
        size: "invisible",
      });
      window.recaptchaVerifier = verifier;

      const result = await signInWithPhoneNumber(auth, formattedPhone, verifier);
      setConfirmationResult(result);
      setOtpCode("");
    } catch (err) {
      setErrorMsg(mapAuthError(err));
      if (window.recaptchaVerifier) {
        try {
          window.recaptchaVerifier.clear();
        } catch {
          // Ignore reset error
        }
        window.recaptchaVerifier = undefined;
      }
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!confirmationResult) return;
    setErrorMsg(null);

    const trimmedOtp = otpCode.trim();
    if (!/^\d{6}$/.test(trimmedOtp)) {
      setErrorMsg(t.authInvalidOtp);
      return;
    }

    setLoading(true);
    try {
      await confirmationResult.confirm(trimmedOtp);
    } catch (err) {
      setErrorMsg(mapAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setErrorMsg(null);
    setLoading(true);
    try {
      const result = await signInWithPopup(auth, googleProvider);
      const credential = GoogleAuthProvider.credentialFromResult(result);
      if (credential?.accessToken) {
        setGoogleAccessToken(credential.accessToken);
      }
    } catch (err) {
      setErrorMsg(mapAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      <header className="h-14 bg-white border-b border-slate-200">
        <div className="max-w-5xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-8">
          <div className="flex flex-col justify-center min-w-0">
            <span className="text-sm sm:text-base font-bold tracking-tight text-slate-900 whitespace-nowrap leading-tight">
              {t.brandTitle}
            </span>
            <span className="hidden sm:block text-[11px] font-medium text-indigo-800 whitespace-nowrap leading-tight">
              {t.deptBanner}
            </span>
          </div>
          <button
            type="button"
            onClick={onToggleLang}
            className="min-h-[40px] px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
          >
            {t.langToggle}
          </button>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center p-4 sm:p-6">
        <div className="max-w-md w-full bg-white border border-slate-200 rounded-2xl p-6 sm:p-7 space-y-5">
          <div>
            <p className="text-xs font-semibold text-indigo-800 mb-1">
              {t.deptBanner}
            </p>
            <h1 className="text-xl font-bold text-slate-900">{t.authTitle}</h1>
            <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
              {t.authSubtitle}
            </p>
          </div>

          {authNotice && (
            <div
              role="alert"
              className="flex items-start gap-2 text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-xl p-3 leading-relaxed"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{authNotice}</span>
            </div>
          )}

          {/* Section / Office selector applies across sign-in options */}
          {!confirmationResult && (
            <div>
              <label
                htmlFor="login-section"
                className="block text-xs font-semibold text-slate-800 mb-1.5"
              >
                {t.authSectionLabel}
              </label>
              <select
                id="login-section"
                value={selectedSection}
                onChange={(e) => onSelectSection(e.target.value)}
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-sm font-medium text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"
              >
                {OPERATORS.map((op) => (
                  <option key={op.value} value={op.value}>
                    {lang === "te" ? op.te : op.en}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Sign-In Option Switcher */}
          {!confirmationResult && (
            <div
              role="tablist"
              aria-label={t.authMethodLabel}
              className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-xl"
            >
              <button
                type="button"
                role="tab"
                aria-selected={signInMethod === "phone"}
                onClick={() => {
                  setSignInMethod("phone");
                  setErrorMsg(null);
                  onClearNotice();
                }}
                className={`min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 ${
                  signInMethod === "phone"
                    ? "bg-white text-slate-900 shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <Phone className="w-3.5 h-3.5 shrink-0" />
                <span>{t.authTabPhone}</span>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={signInMethod === "google"}
                onClick={() => {
                  setSignInMethod("google");
                  setErrorMsg(null);
                  onClearNotice();
                }}
                className={`min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 ${
                  signInMethod === "google"
                    ? "bg-white text-slate-900 shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <LogIn className="w-3.5 h-3.5 shrink-0" />
                <span>{t.authTabGoogle}</span>
              </button>
            </div>
          )}

          {confirmationResult ? (
            <form onSubmit={handleVerifyOtp} className="space-y-4">
              <div className="flex items-center justify-between text-xs text-slate-600 pb-2 border-b border-slate-100">
                <span>
                  {t.authOtpSentTo}{" "}
                  <strong className="font-mono tabular-nums text-slate-900">
                    {getFormattedPhone()}
                  </strong>
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setConfirmationResult(null);
                    setOtpCode("");
                    setErrorMsg(null);
                  }}
                  className="text-indigo-700 hover:underline inline-flex items-center gap-1 font-medium whitespace-nowrap"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>{t.authChangeNumber}</span>
                </button>
              </div>

              <div>
                <label
                  htmlFor="login-otp"
                  className="block text-xs font-semibold text-slate-800 mb-1.5"
                >
                  {t.authOtpLabel}
                </label>
                <input
                  id="login-otp"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  required
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ""))}
                  placeholder="123456"
                  className="w-full min-h-[48px] px-4 py-2.5 rounded-xl border border-slate-300 bg-white text-lg tracking-widest font-mono tabular-nums text-center text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-indigo-700 hover:bg-indigo-800 disabled:opacity-60 text-white text-sm font-semibold transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2"
              >
                {loading ? t.authVerifyingOtp : t.authVerifyOtp}
              </button>
            </form>
          ) : signInMethod === "phone" ? (
            <form onSubmit={handleSendOtp} className="space-y-4">
              <div>
                <label
                  htmlFor="login-phone"
                  className="block text-xs font-semibold text-slate-800 mb-1.5"
                >
                  {t.authPhoneLabel}
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    aria-label="Country code"
                    value={countryCode}
                    onChange={(e) => setCountryCode(e.target.value)}
                    className="w-20 min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 bg-slate-50 text-sm font-mono tabular-nums text-slate-900 text-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"
                  />
                  <input
                    id="login-phone"
                    type="tel"
                    inputMode="numeric"
                    autoComplete="tel-national"
                    required
                    value={phoneDigits}
                    onChange={(e) => setPhoneDigits(e.target.value)}
                    placeholder={t.authPhonePlaceholder}
                    className="flex-1 min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-sm font-mono tabular-nums text-slate-900 placeholder:font-sans placeholder:text-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-indigo-700 hover:bg-indigo-800 disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2"
              >
                <Phone className="w-4 h-4 shrink-0" />
                <span>{loading ? t.authSendingOtp : t.authSendOtp}</span>
              </button>
            </form>
          ) : (
            <div className="space-y-4">
              <p className="text-xs text-slate-600 leading-relaxed">
                {t.authGoogleHint}
              </p>
              <button
                type="button"
                onClick={handleGoogleSignIn}
                disabled={loading}
                className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-indigo-700 hover:bg-indigo-800 disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2"
              >
                <LogIn className="w-4 h-4 shrink-0" />
                <span>{t.authGoogleBtn}</span>
              </button>
            </div>
          )}

          {errorMsg && (
            <div
              role="alert"
              className="flex items-start gap-2 text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-xl p-3 leading-relaxed"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {signInMethod === "phone" && !confirmationResult && (
            <div className="pt-4 border-t border-slate-100">
              <button
                type="button"
                onClick={handleGoogleSignIn}
                disabled={loading}
                className="w-full min-h-[44px] px-4 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-60 text-xs font-semibold text-slate-700 inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
              >
                <LogIn className="w-4 h-4 text-slate-600 shrink-0" />
                <span>{t.authAdminGoogleBtn}</span>
              </button>
            </div>
          )}

          <p className="text-[11px] text-slate-500 leading-relaxed pt-2 border-t border-slate-100">
            {t.authRegistrationNote}
          </p>

          <div ref={recaptchaRef} id="recaptcha-container" />
        </div>
      </main>
    </div>
  );
};
