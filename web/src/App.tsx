import { lazy, Suspense, useEffect, useState } from "react";
import PublicLanding from "./PublicLanding";
import LogoGallery from "./LogoGallery";
import { useLanguage } from "./i18n";

type AuthMode = "login" | "signup" | "reset";
type VerificationState = "loading" | "success" | "error" | null;

// The private workspace is downloaded only when the visitor chooses to authenticate.
const AuthApp = lazy(() => import("./AuthApp"));

async function verifyEmail(token: string) {
  const response = await fetch("/api/auth/verify-email", {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token }),
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(payload.error || "This verification link is invalid or has expired.");
  }
  return payload as { message: string };
}

export default function App() {
  const { t } = useLanguage();
  const search = new URLSearchParams(window.location.search);
  const verificationToken = search.get("verify");
  const resetToken = search.get("reset") || undefined;
  const logoGalleryMode = search.get("logo-gallery") === "1";
  const [authMode, setAuthMode] = useState<AuthMode | null>(() => resetToken ? "reset" : null);
  const [restoredSession, setRestoredSession] = useState<{
    id: number;
    email: string;
    display_name: string;
  } | null>(null);

  // Restore sessions in the background; never make the public site wait for the API.
  useEffect(() => {
    if (verificationToken || resetToken || logoGalleryMode) return;
    let active = true;
    fetch("/api/me", { credentials: "same-origin" })
      .then((response) => {
        if (!response.ok) return null;
        return response.json() as Promise<{
          id: number;
          email: string;
          display_name: string;
        }>;
      })
      .then((session) => {
        if (!active || !session?.id) return;
        setRestoredSession(session);
        setAuthMode((currentMode) => currentMode === null ? "login" : currentMode);
      })
      .catch(() => {
        // The public landing page remains usable when the API is asleep or unavailable.
      });
    return () => {
      active = false;
    };
  }, [verificationToken, resetToken, logoGalleryMode]);
  const [verificationState, setVerificationState] = useState<VerificationState>(
    () => verificationToken ? "loading" : null,
  );
  const [verificationMessage, setVerificationMessage] = useState(
    t("Checking your verification link…"),
  );

  useEffect(() => {
    if (!verificationToken) return;
    let active = true;
    verifyEmail(verificationToken)
      .then((result) => {
        if (!active) return;
        setVerificationMessage(result.message);
        setVerificationState("success");
      })
      .catch((reason: unknown) => {
        if (!active) return;
        setVerificationMessage(
          reason instanceof Error ? reason.message : "Email verification could not be completed.",
        );
        setVerificationState("error");
      });
    return () => {
      active = false;
    };
  }, [verificationToken]);

  function clearLinkAndContinue() {
    window.history.replaceState({}, "", window.location.pathname);
    setVerificationState(null);
    setAuthMode("login");
  }

  if (verificationState) {
    return (
      <main className="oi-verification-page">
        <section className="oi-verification-card">
          <img className="oi-public-brand-mark" src="/favicon.svg" alt="Olympiad Intelligence" />
          <span className="oi-public-section-kicker">OLYMPIAD INTELLIGENCE</span>
          <h1>
            {verificationState === "loading"
              ? t("Verifying your email")
              : verificationState === "success"
                ? t("Email verified")
                : t("Verification link unavailable")}
          </h1>
          <p>{t(verificationMessage)}</p>
          {verificationState !== "loading" && (
            <button className="oi-public-primary" type="button" onClick={clearLinkAndContinue}>
              {verificationState === "success" ? t("Continue to your account") : t("Go to sign in")}
              <span>↗</span>
            </button>
          )}
        </section>
      </main>
    );
  }

  if (logoGalleryMode) return <LogoGallery />;

  if (authMode) {
    return (
      <Suspense
        fallback={
          <main className="oi-public-loading" role="status">
            <img className="oi-public-loading-mark" src="/favicon.svg" alt="" />
            <span>Opening your workspace…</span>
          </main>
        }
      >
        <AuthApp
          key={restoredSession?.id ?? "anonymous"}
          initialMode={authMode}
          initialSession={restoredSession}
          resetToken={resetToken}
          onExit={() => {
            setRestoredSession(null);
            setAuthMode(null);
          }}
        />
      </Suspense>
    );
  }

  return (
    <PublicLanding
      onLogin={() => setAuthMode("login")}
      onSignup={() => setAuthMode("signup")}
    />
  );
}
