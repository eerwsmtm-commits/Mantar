import React, { useEffect, useRef, useState } from "react";
import {
  GoogleAuthProvider,
  RecaptchaVerifier,
  signInWithPhoneNumber,
  signInWithPopup,
} from "firebase/auth";
import type { ConfirmationResult } from "firebase/auth";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  LogIn,
  Phone,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";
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
type RecaptchaMode = "normal" | "invisible";

declare global {
  interface Window {
    recaptchaVerifier?: RecaptchaVerifier;
  }
}

function mapAuthError(err: unknown, t: TranslationBundle): string {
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
  if (code === "auth/invalid-phone-number" || code === "auth/missing-phone-number") {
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
  if (code === "auth/quota-exceeded") {
    return t.authQuotaExceeded;
  }
  if (code === "auth/unauthorized-domain") {
    return t.authUnauthorizedDomain;
  }
  if (code === "auth/network-request-failed") {
    return t.authNetworkError;
  }
  if (
    code === "auth/captcha-check-failed" ||
    code === "auth/missing-client-identifier" ||
    code === "auth/app-not-authorized"
  ) {
    return t.authCaptchaFailed;
  }
  if (
    code === "auth/popup-closed-by-user" ||
    code === "auth/cancelled-popup-request"
  ) {
    return t.authPopupClosed;
  }
  return err instanceof Error ? err.message : t.authGenericError;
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
  const [recaptchaMode, setRecaptchaMode] = useState<RecaptchaMode>("normal");
  const [recaptchaReady, setRecaptchaReady] = useState(false);
  const [recaptchaVerified, setRecaptchaVerified] = useState(false);
  const [recaptchaResetNonce, setRecaptchaResetNonce] = useState(0);
  const [resendCooldown, setResendCooldown] = useState(0);

  const recaptchaRef = useRef<HTMLDivElement | null>(null);
  const resendRecaptchaRef = useRef<HTMLDivElement | null>(null);
  const tRef = useRef(t);
  tRef.current = t;

  const clearRecaptcha = () => {
    if (window.recaptchaVerifier) {
      try {
        window.recaptchaVerifier.clear();
      } catch {
        // Ignore cleanup error
      }
      window.recaptchaVerifier = undefined;
    }
    if (recaptchaRef.current) {
      recaptchaRef.current.innerHTML = "";
    }
    if (resendRecaptchaRef.current) {
      resendRecaptchaRef.current.innerHTML = "";
    }
  };

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = window.setInterval(() => {
      setResendCooldown((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [resendCooldown]);

  useEffect(() => {
    if (signInMethod !== "phone" || confirmationResult) {
      clearRecaptcha();
      setRecaptchaVerified(false);
      setRecaptchaReady(false);
      return;
    }

    const container = recaptchaRef.current;
    if (!container) return;

    let active = true;
    clearRecaptcha();
    setRecaptchaVerified(false);
    setRecaptchaReady(false);
    auth.languageCode = lang === "te" ? "te" : "en";

    const verifier = new RecaptchaVerifier(auth, container, {
      size: recaptchaMode,
      theme: "light",
      callback: () => {
        if (!active) return;
        setRecaptchaVerified(true);
        setErrorMsg(null);
      },
      "expired-callback": () => {
        if (!active) return;
        setRecaptchaVerified(false);
        setErrorMsg(tRef.current.authRecaptchaExpired);
      },
      "error-callback": () => {
        if (!active) return;
        setRecaptchaVerified(false);
        setErrorMsg(tRef.current.authCaptchaFailed);
      },
    });
    window.recaptchaVerifier = verifier;

    verifier
      .render()
      .then(() => {
        if (active) {
          setRecaptchaReady(true);
        }
      })
      .catch((err) => {
        if (active) {
          setRecaptchaReady(false);
          setErrorMsg(mapAuthError(err, tRef.current));
        }
      });

    return () => {
      active = false;
      try {
        verifier.clear();
      } catch {
        // Ignore cleanup error
      }
      if (window.recaptchaVerifier === verifier) {
        window.recaptchaVerifier = undefined;
      }
      container.innerHTML = "";
    };
  }, [signInMethod, confirmationResult, lang, recaptchaMode, recaptchaResetNonce]);

  const getFormattedPhone = () => {
    const trimmedInput = phoneDigits.trim();
    if (trimmedInput.startsWith("+")) {
      return `+${trimmedInput.replace(/\D/g, "")}`;
    }
    const cleanCode = `+${countryCode.replace(/\D/g, "")}`;
    let cleanDigits = trimmedInput.replace(/\D/g, "");
    if (cleanCode === "+91" && cleanDigits.length === 11 && cleanDigits.startsWith("0")) {
      cleanDigits = cleanDigits.slice(1);
    }
    return `${cleanCode}${cleanDigits}`;
  };

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const formattedPhone = getFormattedPhone();
    if (!/^\+[0-9]{7,15}$/.test(formattedPhone)) {
      setErrorMsg(t.authInvalidPhone);
      return;
    }

    if (!window.recaptchaVerifier) {
      setRecaptchaResetNonce((n) => n + 1);
      setErrorMsg(t.authRecaptchaRequired);
      return;
    }

    if (recaptchaMode === "normal" && !recaptchaVerified) {
      setErrorMsg(t.authRecaptchaRequired);
      return;
    }

    setLoading(true);
    try {
      const result = await signInWithPhoneNumber(
        auth,
        formattedPhone,
        window.recaptchaVerifier
      );
      setConfirmationResult(result);
      setOtpCode("");
      setRecaptchaVerified(false);
      setResendCooldown(30);
    } catch (err) {
      setErrorMsg(mapAuthError(err, t));
      setRecaptchaVerified(false);
      setRecaptchaResetNonce((n) => n + 1);
    } finally {
      setLoading(false);
    }
  };

  const handleResendOtp = async () => {
    if (loading || resendCooldown > 0) return;
    setErrorMsg(null);

    const formattedPhone = getFormattedPhone();
    if (!/^\+[0-9]{7,15}$/.test(formattedPhone)) {
      setErrorMsg(t.authInvalidPhone);
      return;
    }

    const container = resendRecaptchaRef.current;
    if (!container) return;

    setLoading(true);
    try {
      clearRecaptcha();
      auth.languageCode = lang === "te" ? "te" : "en";
      const verifier = new RecaptchaVerifier(auth, container, {
        size: "invisible",
      });
      window.recaptchaVerifier = verifier;

      const result = await signInWithPhoneNumber(auth, formattedPhone, verifier);
      setConfirmationResult(result);
      setOtpCode("");
      setResendCooldown(30);
    } catch (err) {
      setErrorMsg(mapAuthError(err, t));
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
      setErrorMsg(mapAuthError(err, t));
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
      setErrorMsg(mapAuthError(err, t));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      <header className="min-h-14 py-1.5 bg-white border-b border-slate-200">
        <div className="max-w-5xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-4 sm:gap-8">
          <div className="flex flex-col justify-center min-w-0">
            <span className="text-xs sm:text-sm font-bold tracking-tight text-indigo-900 leading-tight truncate">
              {t.deptBanner}
            </span>
            <span className="text-sm sm:text-base font-bold tracking-tight text-slate-900 leading-tight truncate">
              {t.brandTitle}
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
            <p className="text-xs sm:text-sm font-bold text-indigo-900 mb-1 leading-snug">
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
                <option value="">{t.authSectionAuto}</option>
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
                    setResendCooldown(0);
                  }}
                  className="text-indigo-700 hover:underline inline-flex items-center gap-1 font-medium whitespace-nowrap"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>{t.authChangeNumber}</span>
                </button>
              </div>

              <div>
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <label
                    htmlFor="login-otp"
                    className="block text-xs font-semibold text-slate-800"
                  >
                    {t.authOtpLabel}
                  </label>
                  <button
                    type="button"
                    disabled={loading || resendCooldown > 0}
                    onClick={() => void handleResendOtp()}
                    className="text-[11px] font-semibold text-indigo-700 hover:underline disabled:text-slate-400 disabled:no-underline whitespace-nowrap"
                  >
                    {resendCooldown > 0
                      ? t.authResendIn(resendCooldown)
                      : t.authResendOtp}
                  </button>
                </div>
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

              <div ref={resendRecaptchaRef} />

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

              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                    {recaptchaVerified ? (
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    ) : (
                      <ShieldCheck className="w-3.5 h-3.5 text-indigo-700 shrink-0" />
                    )}
                    <span>
                      {recaptchaVerified
                        ? t.authRecaptchaVerified
                        : t.authRecaptchaLabel}
                    </span>
                  </span>

                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        setErrorMsg(null);
                        setRecaptchaMode((m) =>
                          m === "normal" ? "invisible" : "normal"
                        );
                      }}
                      className="text-[11px] font-medium text-slate-600 hover:text-indigo-700 hover:underline whitespace-nowrap"
                    >
                      {recaptchaMode === "normal"
                        ? t.authRecaptchaModeAuto
                        : t.authRecaptchaModeBox}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setErrorMsg(null);
                        setRecaptchaResetNonce((n) => n + 1);
                      }}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-indigo-700 hover:underline whitespace-nowrap"
                    >
                      <RefreshCw className="w-3 h-3" />
                      <span>{t.authRecaptchaReload}</span>
                    </button>
                  </div>
                </div>

                <div
                  className={
                    recaptchaMode === "normal"
                      ? "relative min-h-[86px] flex items-center justify-center overflow-x-auto rounded-xl border border-slate-200 bg-slate-50/70 p-2"
                      : "min-h-0"
                  }
                >
                  {recaptchaMode === "normal" && !recaptchaReady && (
                    <span className="text-[11px] text-slate-500">
                      {t.authRecaptchaLoading}
                    </span>
                  )}
                  <div ref={recaptchaRef} id="recaptcha-container" />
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
        </div>
      </main>
    </div>
  );
};
