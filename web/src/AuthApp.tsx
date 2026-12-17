import { useCallback, useEffect, useId, useRef, useState, type FormEvent, type ChangeEvent } from "react";
import { createPortal } from "react-dom";
import { downloadElementsAsPdf } from "./utils/downloadPdf";
import "./AuthApp.css";
import { LanguageSwitcher, useLanguage } from "./i18n";
import ProblemText from "./components/ProblemText";
import MockContestPrint from "./components/MockContestPrint";
import SolutionNotebookPage from "./SolutionNotebookPage";
import AdvancedOverview from "./AdvancedOverview";
import TrainingRoadmap from "./TrainingRoadmap";
import ModerationCenter from "./ModerationCenter";
import FeatureHub from "./FeatureHub";
import { hasLegacyLocationConsent, LocationShareCard, revokeLegacyLocationShare } from "./VisitorLocation";
import type { StudentIntelligence } from "./types/student";

type User = { id: number; email: string; display_name: string };
type Problem = {
  problem_id: string; title: string; competition?: string | null; country?: string | null;
  language?: string | null; domain: string; problem_type: string; problem_text: string;
  difficulty_score: number; translation_status: string; display_language: string;
  is_machine_translated: boolean; images: string[]; last_result?: "solved" | "attempted" | null;
  final_answer?: string | null; source?: string; source_booklet?: string | null; booklet_source?: string | null;
};
type ProblemsResponse = { problems: Problem[]; total: number; limit: number; offset: number; unseen: boolean; competitions?: string[] };
type Tab = "home" | "overview" | "training" | "roadmap" | "practice" | "sets" | "community" | "notebooks" | "moderation" | "profile" | "card" | "settings";
const SKILLS = [
  ["algebra", "ALG", "Algebra"], ["geometry", "GEO", "Geometry"],
  ["number_theory", "NTH", "Number theory"], ["discrete_mathematics", "DIS", "Discrete mathematics"],
  ["proof", "PRO", "Proof"], ["reasoning", "REA", "Reasoning"],
  ["calculation", "CAL", "Calculation"], ["case_analysis", "CAS", "Case analysis"],
] as const;

async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(path, {
    credentials: "same-origin", ...init,
    headers: { ...(init.body ? { "Content-Type": "application/json" } : {}), ...init.headers },
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload.error || "Request failed (" + response.status + ")");
  return payload as T;
}
function tierFor(rating: number) {
  if (rating >= 95) return "ICON";
  if (rating >= 90) return "ELITE";
  if (rating >= 85) return "SPECIAL";
  if (rating >= 80) return "RARE";
  if (rating >= 70) return "SILVER";
  return "BRONZE";
}
function xml(value: string) {
  return value.replace(/[<>&'"]/g, (ch) => ({ "<":"&lt;", ">":"&gt;", "&":"&amp;", "'":"&apos;", '"':"&quot;" }[ch] || ch));
}
async function downloadCard(profile: StudentIntelligence) {
  const rating = Math.round(profile.overall_rating || 55);
  const tier = tierFor(rating);
  const themes: Record<string, string[]> = {
    BRONZE:["#2b160f","#985b36","#f2c18c"], SILVER:["#202733","#8c9bab","#f4f7fc"],
    RARE:["#091a3d","#326bb4","#a9dbff"], SPECIAL:["#170c32","#7045ac","#e0c2ff"],
    ELITE:["#2b1242","#9d4bd0","#ffdb8a"], ICON:["#392707","#b9871e","#fff1a8"],
  };
  const colors = themes[tier];
  const stats = SKILLS.map((item, i) => {
    const y = 790 + i * 75;
    const score = Math.round(Number(profile.skill_ratings?.[item[0]] ?? 55));
    return '<g><text x="115" y="' + y + '" fill="' + colors[2] + '" font-size="25" font-weight="700">' + item[1] +
      '</text><rect x="215" y="' + (y - 22) + '" width="430" height="14" rx="7" fill="#fff" opacity=".18"/><rect x="215" y="' +
      (y - 22) + '" width="' + (4.3 * score) + '" height="14" rx="7" fill="' + colors[2] +
      '"/><text x="690" y="' + y + '" fill="#fff" font-size="26" text-anchor="end" font-weight="700">' + score + '</text></g>';
  }).join("");
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="900" height="1200" viewBox="0 0 900 1200">' +
    '<defs><linearGradient id="bg" x2="0" y2="1"><stop stop-color="' + colors[0] + '"/><stop offset="1" stop-color="' + colors[1] +
    '"/></linearGradient><pattern id="grid" width="36" height="36" patternUnits="userSpaceOnUse"><path d="M0 0H36M0 0V36" stroke="' +
    colors[2] + '" stroke-opacity=".11" fill="none"/></pattern><clipPath id="avatarClip"><circle cx="450" cy="285" r="142"/></clipPath></defs><rect x="18" y="18" width="864" height="1164" rx="48" fill="url(#bg)" stroke="' +
    colors[2] + '" stroke-width="6"/><rect x="34" y="34" width="832" height="1132" rx="36" fill="url(#grid)"/><circle cx="450" cy="285" r="150" fill="none" stroke="' +
    colors[2] + '" stroke-width="3"/>' +
    (profile.avatar_data ? '<image href="' + xml(profile.avatar_data) + '" x="308" y="143" width="284" height="284" preserveAspectRatio="xMidYMid slice" clip-path="url(#avatarClip)"/>' : '<circle cx="450" cy="248" r="72" fill="' + colors[2] + '"/><path d="M285 438c8-90 72-137 165-137s157 47 165 137" fill="' + colors[2] + '"/>') +
    '<text x="450" y="82" fill="' + colors[2] +
    '" text-anchor="middle" font-size="26" letter-spacing="7">OLYMPIAD INTELLIGENCE</text><text x="120" y="250" fill="' + colors[2] +
    '" font-size="50" font-weight="800">' + rating + '</text><text x="120" y="291" fill="#fff" font-size="22" letter-spacing="3">OVR</text>' +
    '<text x="450" y="505" fill="#fff" font-size="48" text-anchor="middle" font-weight="800">' + xml(profile.student_name || "Olympiad Student") +
    '</text><text x="450" y="552" fill="' + colors[2] + '" font-size="26" text-anchor="middle" letter-spacing="5">' + tier +
    ' MATHEMATICS CARD</text><text x="115" y="680" fill="' + colors[2] + '" font-size="23" letter-spacing="5">SKILL PROFILE</text>' +
    stats + '<path d="M115 1070H785" stroke="' + colors[2] + '" opacity=".55"/>' +
    (profile.show_solved_on_card === false ? '' : '<text x="450" y="1115" fill="#fff" opacity=".82" font-size="20" text-anchor="middle">' + profile.problems_solved + ' solved · </text>') +
    '<text x="450" y="1150" fill="' + colors[2] +
    '" font-size="15" text-anchor="middle" letter-spacing="3">PERSONAL PRACTICE PROFILE · ' + profile.problems_attempted + ' ATTEMPTS</text></svg>';
  const svgUrl = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml;charset=utf-8" }));
  try {
    const image = new Image();
    image.decoding = "async";
    image.src = svgUrl;
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () => reject(new Error("The player card could not be rendered."));
    });
    const canvas = document.createElement("canvas");
    canvas.width = 1800;
    canvas.height = 2400;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("PNG export is not supported in this browser.");
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const png = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error("PNG export failed.")), "image/png");
    });
    const pngUrl = URL.createObjectURL(png);
    const anchor = document.createElement("a");
    anchor.href = pngUrl;
    anchor.download = "olympiad-intelligence-" + profile.student_name.toLowerCase().replace(/[^a-z0-9]+/g, "-") + "-card.png";
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(pngUrl), 1000);
  } finally {
    URL.revokeObjectURL(svgUrl);
  }
}

type AuthMode = "login" | "signup" | "forgot" | "reset" | "resend";

// Keep Google authentication dormant until the owner is ready to configure Google Cloud.
const GOOGLE_AUTH_UI_ENABLED = false;


type GoogleCredentialResponse = { credential?: string };
type GoogleIdentityApi = {
  accounts: {
    id: {
      initialize: (options: {
        client_id: string;
        callback: (response: GoogleCredentialResponse) => void;
      }) => void;
      renderButton: (
        element: HTMLElement,
        options: {
          theme: "filled_black";
          size: "large";
          text: "signin_with" | "signup_with";
          shape: "pill";
          logo_alignment: "left";
          width: number;
        },
      ) => void;
    };
  };
};

type GoogleWindow = Window & { google?: GoogleIdentityApi };

function GoogleSignInButton({
  clientId,
  mode,
  onCredential,
  onError,
}: {
  clientId: string;
  mode: "login" | "signup";
  onCredential: (credential: string) => void;
  onError: () => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const credentialHandler = useRef(onCredential);
  const errorHandler = useRef(onError);

  useEffect(() => {
    credentialHandler.current = onCredential;
    errorHandler.current = onError;
  }, [onCredential, onError]);

  useEffect(() => {
    let active = true;
    let script: HTMLScriptElement | null = null;

    const renderButton = () => {
      const google = (window as GoogleWindow).google;
      const container = containerRef.current;
      if (!active || !google || !container) return;

      container.replaceChildren();
      google.accounts.id.initialize({
        client_id: clientId,
        callback: (response) => {
          if (!response.credential) {
            errorHandler.current();
            return;
          }
          credentialHandler.current(response.credential);
        },
      });
      const availableWidth = Math.floor(container.getBoundingClientRect().width || 320);
      google.accounts.id.renderButton(container, {
        theme: "filled_black",
        size: "large",
        text: mode === "signup" ? "signup_with" : "signin_with",
        shape: "pill",
        logo_alignment: "left",
        width: Math.max(200, Math.min(400, availableWidth)),
      });
    };

    const handleScriptLoad = () => renderButton();
    const handleScriptError = () => errorHandler.current();
    const loadedGoogle = (window as GoogleWindow).google;

    if (loadedGoogle) {
      renderButton();
    } else {
      script = document.querySelector<HTMLScriptElement>(
        'script[data-oi-google-identity="true"]',
      );
      if (script) {
        script.addEventListener("load", handleScriptLoad);
        script.addEventListener("error", handleScriptError);
      } else {
        script = document.createElement("script");
        script.src = "https://accounts.google.com/gsi/client";
        script.async = true;
        script.defer = true;
        script.dataset.oiGoogleIdentity = "true";
        script.addEventListener("load", handleScriptLoad);
        script.addEventListener("error", handleScriptError);
        document.head.appendChild(script);
      }
    }

    return () => {
      active = false;
      script?.removeEventListener("load", handleScriptLoad);
      script?.removeEventListener("error", handleScriptError);
    };
  }, [clientId, mode]);

  return <div className="oi-google-button-slot" ref={containerRef} />;
}

function AuthScreen({
  onAuthenticated,
  initialMode,
  resetToken,
  onExit,
}: {
  onAuthenticated: (user: User) => void;
  initialMode: "login" | "signup" | "reset";
  resetToken?: string;
  onExit?: () => void;
}) {
  const { t } = useLanguage();
  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [googleClientId, setGoogleClientId] = useState("");

  useEffect(() => {
    if (!GOOGLE_AUTH_UI_ENABLED) return;
    let active = true;
    api<{ enabled: boolean; client_id?: string | null }>("/api/auth/google/config")
      .then((config) => {
        if (active && config.enabled && config.client_id) {
          setGoogleClientId(config.client_id);
        }
      })
      .catch(() => {
        // Keep password sign-in available if the optional Google config is unavailable.
      });
    return () => {
      active = false;
    };
  }, []);

  const handleGoogleCredential = useCallback(async (credential: string) => {
    setError("");
    setMessage("");
    setBusy(true);
    try {
      const result = await api<{ user: User }>("/api/auth/google", {
        method: "POST",
        body: JSON.stringify({ credential }),
      });
      onAuthenticated(result.user);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Google sign-in could not be completed.");
    } finally {
      setBusy(false);
    }
  }, [onAuthenticated]);

  const handleGoogleError = useCallback(() => {
    setError("Google sign-in could not be loaded. Please check your connection and try again.");
  }, []);

  function changeMode(next: AuthMode) {
    setMode(next);
    setError("");
    setMessage("");
    setPassword("");
    setShowPassword(false);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setMessage("");
    setBusy(true);
    try {
      if (mode === "signup") {
        const result = await api<{ message: string }>("/api/auth/signup", {
          method: "POST",
          body: JSON.stringify({ name, email, password }),
        });
        changeMode("login");
        setMessage(result.message);
      } else if (mode === "login") {
        const result = await api<{ user: User }>("/api/auth/login", {
          method: "POST",
          body: JSON.stringify({ email, password }),
        });
        onAuthenticated(result.user);
      } else if (mode === "forgot") {
        const result = await api<{ message: string }>("/api/auth/forgot-password", {
          method: "POST",
          body: JSON.stringify({ email }),
        });
        changeMode("login");
        setMessage(result.message);
      } else if (mode === "resend") {
        const result = await api<{ message: string }>("/api/auth/resend-verification", {
          method: "POST",
          body: JSON.stringify({ email }),
        });
        changeMode("login");
        setMessage(result.message);
      } else {
        const result = await api<{ message: string }>("/api/auth/reset-password", {
          method: "POST",
          body: JSON.stringify({ token: resetToken, password }),
        });
        setPassword("");
        window.history.replaceState({}, "", window.location.pathname);
        changeMode("login");
        setMessage(result.message);
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The request could not be completed.");
    } finally {
      setBusy(false);
    }
  }

  const heading = mode === "signup"
    ? "Make progress measurable."
    : mode === "forgot"
      ? "Forgot your password?"
      : mode === "reset"
        ? "Choose a new password."
        : mode === "resend"
          ? "Verify your email."
          : "Welcome back.";

  const description = mode === "signup"
    ? "Create your own workspace. Your practice history, skill ratings, and player card belong to your account."
    : mode === "forgot"
      ? "Enter the email address connected to your account. We will send a reset link if a verified account matches."
      : mode === "reset"
        ? "Choose a new password for your Olympiad Intelligence account."
        : mode === "resend"
          ? "Enter the email address you used to register and we will resend the verification link if needed."
          : "Sign in to continue your personalized olympiad training.";

  const submitLabel = mode === "signup"
    ? "Create account"
    : mode === "forgot"
      ? "Send reset link"
      : mode === "reset"
        ? "Save new password"
        : mode === "resend"
          ? "Resend verification"
          : "Sign in";

  return <main className="oi-auth-screen">
    <div className="oi-auth-language"><LanguageSwitcher /></div>
    {onExit && <button className="oi-auth-back" type="button" onClick={onExit}>← {t("Back to website")}</button>}
    <div className="oi-auth-orbit oi-auth-orbit-a"/><div className="oi-auth-orbit oi-auth-orbit-b"/>
    <section className="oi-auth-card">
      <div className="oi-auth-brand"><img src="/favicon.svg" alt="" /><div><strong>OLYMPIAD</strong><small>INTELLIGENCE</small></div></div>
      <div className="oi-auth-eyebrow">{t("YOUR PERSONAL MATHEMATICS PROFILE")}</div>
      <h1>{t(heading)}</h1>
      <p className="oi-auth-intro">{t(description)}</p>

      {(mode === "login" || mode === "signup") ? (
        <div className="oi-auth-tabs">
          <button className={mode === "signup" ? "active" : ""} type="button" onClick={() => changeMode("signup")}>{t("Create account")}</button>
          <button className={mode === "login" ? "active" : ""} type="button" onClick={() => changeMode("login")}>{t("Sign in")}</button>
        </div>
      ) : (
        <button className="oi-auth-return-link" type="button" onClick={() => changeMode("login")}>← {t("Back to sign in")}</button>
      )}

      <form onSubmit={submit} className="oi-auth-form">
        {mode === "signup" && <label>{t("Your name")}<input autoComplete="name" value={name} onChange={(e)=>setName(e.target.value)} placeholder={t("How should we call you?")} minLength={2} maxLength={60} required/></label>}
        {mode !== "reset" && <label>{t("Email address")}<input type="email" autoComplete="email" value={email} onChange={(e)=>setEmail(e.target.value)} placeholder="you@example.com" maxLength={254} required/></label>}
        {(mode === "login" || mode === "signup" || mode === "reset") && (
          <label>{mode === "reset" ? t("New password") : t("Password")}
            <div className="oi-password-field">
              <input
                type={showPassword ? "text" : "password"}
                autoComplete={mode === "login" ? "current-password" : "new-password"}
                value={password}
                onChange={(e)=>setPassword(e.target.value)}
                placeholder={mode === "login" ? t("Your password") : t("At least 10 characters")}
                minLength={mode === "login" ? 1 : 10}
                maxLength={200}
                required
              />
              <button
                className="oi-password-toggle"
                type="button"
                onClick={() => setShowPassword((visible) => !visible)}
                aria-label={showPassword ? t("Hide password") : t("Show password")}
                aria-pressed={showPassword}
                title={showPassword ? t("Hide password") : t("Show password")}
              >
                <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                  {showPassword ? (
                    <>
                      <path d="M3 3l18 18" />
                      <path d="M10.6 10.6a2 2 0 0 0 2.8 2.8" />
                      <path d="M9.9 5.2A10.8 10.8 0 0 1 12 5c6.4 0 10 7 10 7a16 16 0 0 1-4.1 4.8" />
                      <path d="M6.2 6.2C3.4 8.1 2 12 2 12s3.6 7 10 7a10.7 10.7 0 0 0 3-.4" />
                    </>
                  ) : (
                    <>
                      <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z" />
                      <circle cx="12" cy="12" r="2.5" />
                    </>
                  )}
                </svg>
              </button>
            </div>
          </label>
        )}
        {message && <div className="oi-auth-success" role="status">{t(message)}</div>}
        {error && <div className="oi-inline-error" role="alert">{t(error)}</div>}
        <button className="oi-primary-cta" type="submit" disabled={busy}>
          {busy ? t("Please wait…") : t(submitLabel)} <span>↗</span>
        </button>
      </form>

      {GOOGLE_AUTH_UI_ENABLED && (mode === "login" || mode === "signup") && (
        <div className={"oi-google-auth" + (busy ? " is-busy" : "")}>
          <div className="oi-google-divider"><span>OR</span></div>
          {googleClientId ? (
            <GoogleSignInButton
              clientId={googleClientId}
              mode={mode}
              onCredential={handleGoogleCredential}
              onError={handleGoogleError}
            />
          ) : (
            <p className="oi-google-unconfigured">
              Google sign-in will appear here once the OAuth client is configured.
            </p>
          )}
        </div>
      )}

      {mode === "login" && (
        <div className="oi-auth-assistance">
          <button type="button" onClick={() => changeMode("forgot")}>{t("Forgot password?")}</button>
          <button type="button" onClick={() => changeMode("resend")}>{t("Resend verification email")}</button>
        </div>
      )}
      <div className="oi-auth-foot"><span>✦</span> {t("Your data is kept separate from other student profiles.")}</div>
    </section>
    <div className="oi-auth-footer">{t("A PERSONAL PRACTICE SPACE · BUILT AROUND MATHEMATICAL THINKING")}</div>
  </main>;
}
function PlayerCard({ profile, onDownload }: { profile: StudentIntelligence; onDownload: () => void }) {
  const { t } = useLanguage();
  const rating = Math.round(profile.overall_rating || 55); const tier = tierFor(rating);
  const [expanded, setExpanded] = useState(false);
  return <section className="oi-card-page">
    <div className="oi-section-heading"><div><span className="oi-eyebrow">{t("YOUR PLAYER IDENTITY")}</span><h2>{t("MathNet player card")}</h2><p>{t("Built from your own recorded practice. It changes as your skill ratings develop.")}</p></div>
      <button className="oi-primary-cta compact" type="button" onClick={onDownload}>↓ {t("Download card")}</button></div>
    <div className={"oi-fifa-card tier-" + tier.toLowerCase()}>
      <div className="oi-fifa-topline"><span>✦ OLYMPIAD INTELLIGENCE</span><span>{tier}</span></div>
      <div className="oi-fifa-main"><div className="oi-fifa-rating"><strong>{rating}</strong><span>OVR</span></div><div className="oi-fifa-emblem"><img src={profile.avatar_data || "/default-avatar.svg"} alt={t("Profile photo")} /></div></div>
      <h3>{profile.student_name}</h3><div className="oi-fifa-subtitle">{t("MATHEMATICS · PERSONAL PROFILE")}</div><div className="oi-fifa-divider"/>
      <div className="oi-fifa-stats">{SKILLS.map(([key,code,label])=><div key={key}><span>{code}</span><strong>{Math.round(profile.skill_ratings?.[key] ?? 55)}</strong><small>{t(label)}</small></div>)}</div>
      <div className="oi-fifa-bottom">{profile.show_solved_on_card !== false && <span>{profile.problems_solved} {t("SOLVED")}</span>}<span>{profile.problems_attempted} {t("ATTEMPTS")}</span></div>
    </div>
    <div className="oi-card-note"><strong>{t("About this rating")}</strong><p>{t("Your overall rating is a personal practice index based on your eight skill areas. It is not an official contest score or a comparison with other students.")}</p></div>
    <button className="oi-secondary-cta oi-card-expand" onClick={()=>setExpanded(v=>!v)} type="button">{expanded ? t("Hide card details −") : t("How the card is calculated +")}</button>
    {expanded && <div className="oi-card-note"><p>{t("New accounts begin with a neutral baseline. Recording a problem as solved or attempted updates the corresponding domain rating. Repeated submissions of the same problem are prevented so one task cannot inflate your score indefinitely.")}</p></div>}
  </section>;
}


type ProfileProblem = {
  problem_id: string;
  title: string;
  result: "solved" | "attempted";
  skill: string;
  rating_after: number;
  domain: string | null;
  competition: string | null;
  country: string | null;
  difficulty_score: number;
  created_at: string;
};

function formatProfileDate(value?: string) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleDateString();
}

async function prepareAvatar(file: File): Promise<string> {
  if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
    throw new Error("Use a PNG, JPEG or WebP image.");
  }
  if (file.size > 6 * 1024 * 1024) {
    throw new Error("Choose an image smaller than 6 MB.");
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = objectUrl;
    await image.decode();

    const canvas = document.createElement("canvas");
    canvas.width = 512;
    canvas.height = 512;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Image editing is not supported in this browser.");

    // Fit the full source image into a square without stretching or cropping it.
    const scale = Math.min(512 / image.naturalWidth, 512 / image.naturalHeight);
    const drawWidth = Math.round(image.naturalWidth * scale);
    const drawHeight = Math.round(image.naturalHeight * scale);
    const drawX = Math.round((512 - drawWidth) / 2);
    const drawY = Math.round((512 - drawHeight) / 2);
    context.fillStyle = "#111a2b";
    context.fillRect(0, 0, 512, 512);
    context.drawImage(image, drawX, drawY, drawWidth, drawHeight);

    const encode = (type: string, quality: number) => new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error("The image could not be prepared.")), type, quality);
    });
    let blob = await encode("image/webp", 0.82);
    if (blob.size > 256 * 1024) blob = await encode("image/jpeg", 0.68);
    if (blob.size > 256 * 1024) blob = await encode("image/jpeg", 0.48);
    if (blob.size > 256 * 1024) throw new Error("The compressed image is still too large. Choose a simpler image.");

    return await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => typeof reader.result === "string" ? resolve(reader.result) : reject(new Error("The image could not be read."));
      reader.onerror = () => reject(new Error("The image could not be read."));
      reader.readAsDataURL(blob);
    });
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

type MockContestDay = {
  day_number: number;
  status: "not_started" | "in_progress" | "submitted" | "expired" | "evaluated";
  started_at: string | null;
  deadline_at: string | null;
  submitted_at: string | null;
};
type MockContestSummary = {
  id: number;
  duration_minutes: number;
  problem_count: number;
  exam_days: number;
  status: string;
  started_at: string;
  submitted_at: string | null;
  assessed_at: string | null;
  score: number | null;
  days: MockContestDay[];
};
type MockQuestion = {
  problem_id: string;
  title: string;
  competition: string | null;
  domain: string;
  problem_text: string;
  images: string[];
  difficulty_score: number;
  source_booklet: string | null;
  solution_text: string;
  solution_images: string[];
  score: number | null;
};
type MockProblemOption = {
  problem_id: string;
  title: string;
  competition: string | null;
  domain: string | null;
  difficulty_score: number;
  problem_text: string;
  images: string[];
};
type ActiveMockDay = {
  contest_id: number;
  day_number: number;
  exam_days: number;
  deadline_at: string;
  questions: MockQuestion[];
};

function countdownFor(deadline: string) {
  const seconds = Math.max(0, Math.floor((Date.parse(deadline) - Date.now()) / 1000));
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const secs = seconds % 60;
  return [hours, minutes, secs].map((value) => String(value).padStart(2, "0")).join(":");
}

function ProblemPreviewModal({ title, meta, problemText, images, onClose }: {
  title: string; meta: string; problemText: string; images: string[]; onClose: () => void;
}) {
  const { t } = useLanguage();
  useEffect(() => {
    const oldOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKeyDown);
    return () => { document.body.style.overflow = oldOverflow; window.removeEventListener("keydown", onKeyDown); };
  }, [onClose]);
  return createPortal(
    <div className="oi-problem-preview-backdrop" role="presentation" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose();
    }}>
      <section className="oi-problem-preview-dialog" role="dialog" aria-modal="true" aria-label={t("Problem preview")}>
        <header><div><span className="oi-eyebrow">{t("PROBLEM PREVIEW")}</span><h2>{title}</h2><small>{meta}</small></div>
          <button type="button" onClick={onClose} aria-label={t("Close preview")}>×</button>
        </header>
        <div className="oi-problem-preview-content"><ProblemText text={problemText}/>
          {images.map((image, index) => <img key={image + index} src={image} alt={t("Problem illustration")} loading="eager" decoding="async"/>)}
        </div>
      </section>
    </div>,
    document.body,
  );
}

function MockContestCard() {
  const { t } = useLanguage();
  const [contests, setContests] = useState<MockContestSummary[]>([]);
  const [examDays, setExamDays] = useState(1);
  const [generationMode, setGenerationMode] = useState<"system" | "student">("system");
  const [active, setActive] = useState<ActiveMockDay | null>(null);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [remaining, setRemaining] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [problemOptions, setProblemOptions] = useState<MockProblemOption[]>([]);
  const [selectedProblems, setSelectedProblems] = useState<MockProblemOption[]>([]);
  const [selectionQuery, setSelectionQuery] = useState("");
  const [optionsLoading, setOptionsLoading] = useState(false);
  const [previewProblemId, setPreviewProblemId] = useState<string | null>(null);
  const requiredProblemCount = examDays === 1 ? 4 : 6;

  useEffect(() => {
    if (generationMode !== "student") return;
    let mounted = true;
    const timer = window.setTimeout(() => {
      setOptionsLoading(true);
      api<{ problems: MockProblemOption[] }>(
        "/api/mock-contests/problem-options?q=" + encodeURIComponent(selectionQuery.trim()) + "&limit=60",
      ).then((result) => {
        if (mounted) setProblemOptions(result.problems || []);
      }).catch((reason) => {
        if (mounted) setError(reason instanceof Error ? reason.message : "Could not load problem options.");
      }).finally(() => {
        if (mounted) setOptionsLoading(false);
      });
    }, selectionQuery.trim() ? 220 : 0);
    return () => { mounted = false; window.clearTimeout(timer); };
  }, [generationMode, selectionQuery]);

  function toggleSelectedProblem(problem: MockProblemOption) {
    setSelectedProblems((current) => {
      if (current.some((item) => item.problem_id === problem.problem_id)) {
        return current.filter((item) => item.problem_id !== problem.problem_id);
      }
      if (current.length >= requiredProblemCount) return current;
      return [...current, problem];
    });
  }

  const refresh = useCallback(async () => {
    try {
      const result = await api<{ contests: MockContestSummary[] }>("/api/mock-contests");
      setContests(result.contests);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Mock exam history could not be loaded.");
    }
  }, []);

  useEffect(() => {
    let mounted = true;
    api<{ contests: MockContestSummary[] }>("/api/mock-contests")
      .then((result) => {
        if (mounted) setContests(result.contests);
      })
      .catch((reason) => {
        if (mounted) setError(reason instanceof Error ? reason.message : "Mock exam history could not be loaded.");
      });
    return () => { mounted = false; };
  }, []);

  useEffect(() => {
    if (!active) return;
    const interval = window.setInterval(() => {
      const label = countdownFor(active.deadline_at);
      setRemaining(label);
      if (label === "00:00:00") setError("Time is up. Submit this exam day.");
    }, 1000);
    return () => window.clearInterval(interval);
  }, [active]);

  async function openDay(contestId: number, dayNumber: number, examDayCount: number) {
    setBusy(true);
    setError("");
    try {
      const result = await api<{
        contest: { status: string; exam_days: number };
        day: MockContestDay;
        questions: MockQuestion[];
      }>("/api/mock-contests/" + contestId + "/questions?day=" + dayNumber);
      if (result.day.status !== "in_progress" || !result.day.deadline_at) {
        setError("Start this exam day before opening its questions.");
        return;
      }
      setActive({
        contest_id: contestId,
        day_number: dayNumber,
        exam_days: examDayCount,
        deadline_at: result.day.deadline_at,
        questions: result.questions,
      });
      setAnswers(Object.fromEntries(result.questions.map((question) => [
        question.problem_id,
        question.solution_text || "",
      ])));
      setRemaining(countdownFor(result.day.deadline_at));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not open this exam day.");
    } finally {
      setBusy(false);
    }
  }

  async function startExam() {
    setBusy(true);
    setError("");
    try {
      if (generationMode === "student" && selectedProblems.length !== requiredProblemCount) {
        setError("Select exactly " + requiredProblemCount + " problems before starting.");
        return;
      }
      const startPayload: { exam_days: number; problem_ids?: string[] } = { exam_days: examDays };
      if (generationMode === "student") {
        startPayload.problem_ids = selectedProblems.map((item) => item.problem_id);
      }
      const result = await api<{ contest_id: number; exam_days: number }>("/api/mock-contests/start", {
        method: "POST",
        body: JSON.stringify(startPayload),
      });
      await openDay(result.contest_id, 1, result.exam_days);
      await refresh();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not create the mock exam.");
    } finally {
      setBusy(false);
    }
  }

  async function startDay(contestId: number, dayNumber: number, examDayCount: number) {
    setBusy(true);
    setError("");
    try {
      await api("/api/mock-contests/start-day", {
        method: "POST",
        body: JSON.stringify({ contest_id: contestId, day_number: dayNumber }),
      });
      await openDay(contestId, dayNumber, examDayCount);
      await refresh();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not start this exam day.");
    } finally {
      setBusy(false);
    }
  }

  async function saveAnswer(problemId: string) {
    if (!active) return;
    setBusy(true);
    setError("");
    try {
      await api("/api/mock-contests/save-answer", {
        method: "POST",
        body: JSON.stringify({
          contest_id: active.contest_id,
          day_number: active.day_number,
          problem_id: problemId,
          solution_text: answers[problemId] || "",
          images: [],
        }),
      });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not save this solution.");
    } finally {
      setBusy(false);
    }
  }

  async function submitDay() {
    if (!active || busy) return;
    if (!window.confirm("Submit Day " + active.day_number + "? You will not be able to edit its answers afterwards.")) return;
    setBusy(true);
    setError("");
    try {
      for (const question of active.questions) {
        try {
          await api("/api/mock-contests/save-answer", {
            method: "POST",
            body: JSON.stringify({
              contest_id: active.contest_id,
              day_number: active.day_number,
              problem_id: question.problem_id,
              solution_text: answers[question.problem_id] || "",
              images: [],
            }),
          });
        } catch (reason) {
          const message = reason instanceof Error ? reason.message : "";
          if (message.includes("This exam day is not active") || message.includes("This mock contest has ended")) {
            break;
          }
          throw reason;
        }
      }
      const submission = await api<{ day_status: string }>("/api/mock-contests/submit-day", {
        method: "POST",
        body: JSON.stringify({ contest_id: active.contest_id, day_number: active.day_number }),
      });
      setActive(null);
      setAnswers({});
      setRemaining("");
      if (submission.day_status === "expired") setError("Time is up. This exam day has been marked as expired.");
      await refresh();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not submit this exam day.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="oi-panel oi-mock-card" id="mock-contest">
      <div className="oi-panel-heading">
        <div>
          <span className="oi-eyebrow">{t("EXAM PRACTICE")}</span>
          <h2>{t("Mock Contests")}</h2>
        </div>
        <span className="oi-weekly-countdown">{active ? remaining : t("4.5 hours per day")}</span>
      </div>

      {active ? (
        <>
          <MockContestPrint dayNumber={active.day_number} examDays={active.exam_days} questions={active.questions} />
          <div className="oi-mock-active-heading">
            <strong>{t("Day")} {active.day_number} / {active.exam_days}</strong>
            <span>{t("4 hours 30 minutes")} · {active.questions.length} {t("problems")}</span>
          </div>
          <p>{t("Write complete proofs. Your solutions stay private and are reviewed after the exam.")}</p>
          {active.questions.map((question, index) => (
            <article className="oi-mock-question" key={question.problem_id}>
              <span className="oi-eyebrow">{t("QUESTION")} {index + 1} · {t(question.domain)}</span>
              <h3>{question.title}</h3>
              <ProblemText text={question.problem_text} />
              {question.images.map((source, imageIndex) => (
                <img key={imageIndex} src={source} alt={t("Problem illustration")} loading="eager" decoding="async" />
              ))}
              <textarea
                rows={7}
                value={answers[question.problem_id] || ""}
                onChange={(event) => setAnswers((current) => ({ ...current, [question.problem_id]: event.target.value }))}
                placeholder={t("Write your proof or solution…")}
              />
              <button type="button" disabled={busy} onClick={() => void saveAnswer(question.problem_id)}>
                {t("Save answer")}
              </button>
            </article>
          ))}
          <button className="oi-primary-cta" type="button" disabled={busy} onClick={() => void submitDay()}>
            {t("Submit Day")} {active.day_number}
          </button>
        </>
      ) : (
        <>
          <p>{t("Choose a realistic olympiad-style mock exam. Every exam day has its own 4.5-hour timer.")}</p>
          <div className="oi-mock-picker-heading">
            <div><span className="oi-eyebrow">{t("MOCK GENERATOR")}</span><h3>{t("Choose generation mode")}</h3></div>
          </div>
          <div className="oi-mock-mode">
            <button
              type="button"
              className={generationMode === "system" ? "is-active" : ""}
              aria-pressed={generationMode === "system"}
              onClick={() => { setGenerationMode("system"); setSelectedProblems([]); setPreviewProblemId(null); }}
            >
              <strong>System Generated Mock</strong>
              <span>{t("Automatically selects a balanced set of olympiad problems.")}</span>
            </button>
            <button
              type="button"
              className={generationMode === "student" ? "is-active" : ""}
              aria-pressed={generationMode === "student"}
              onClick={() => { setGenerationMode("student"); setSelectedProblems([]); setPreviewProblemId(null); }}
            >
              <strong>Student Generated Mock</strong>
              <span>{t("Browse the problem bank and choose every question yourself.")}</span>
            </button>
          </div>
          <div className="oi-mock-picker-heading">
            <div><span className="oi-eyebrow">{t("EXAM LENGTH")}</span><h3>{t("Choose exam duration")}</h3></div>
          </div>
          <div className="oi-mock-mode">
            <button
              type="button"
              className={examDays === 1 ? "is-active" : ""}
              aria-pressed={examDays === 1}
              onClick={() => { setExamDays(1); setSelectedProblems([]); }}
            >
              <strong>{t("One day")}</strong>
              <span>4 {t("problems")} · 4.5 {t("hours")}</span>
            </button>
            <button
              type="button"
              className={examDays === 2 ? "is-active" : ""}
              aria-pressed={examDays === 2}
              onClick={() => { setExamDays(2); setSelectedProblems([]); }}
            >
              <strong>{t("Two days")}</strong>
              <span>3 + 3 {t("problems")} · 4.5 {t("hours each day")}</span>
            </button>
          </div>
          {generationMode === "student" ? <section className="oi-mock-picker">
            <div className="oi-mock-picker-heading">
              <div><span className="oi-eyebrow">{t("BUILD YOUR PAPER")}</span><h3>{t("Select your mock problems")}</h3></div>
              <strong>{selectedProblems.length} / {requiredProblemCount}</strong>
            </div>
            <input className="oi-mock-picker-search" value={selectionQuery} onChange={(event) => setSelectionQuery(event.target.value)} placeholder={t("Search by title, contest, topic or problem ID…")} aria-label={t("Search mock problems")} />
            <div className="oi-mock-selected-list" aria-live="polite">
              {selectedProblems.map((problem, index) => <button key={problem.problem_id} type="button" onClick={() => toggleSelectedProblem(problem)} title={t("Remove")}><span>{index + 1}</span><strong>{problem.title}</strong><small>×</small></button>)}
              {selectedProblems.length === 0 && <p>{t("Choose problems from the list below. Your selection order is preserved in the paper.")}</p>}
            </div>
            {optionsLoading ? <p className="oi-custom-state">{t("Loading problem options…")}</p> : (
              <div className="oi-mock-picker-results">
                {problemOptions.map((problem) => {
                  const selected = selectedProblems.some((item) => item.problem_id === problem.problem_id);
                  const full = selectedProblems.length >= requiredProblemCount && !selected;
                  return <div key={problem.problem_id} className={"oi-mock-picker-option" + (selected ? " selected" : "")}>
                    <button type="button" className="oi-mock-picker-select" disabled={busy || full} aria-pressed={selected} onClick={() => toggleSelectedProblem(problem)}>
                      <span className="oi-mock-picker-check">{selected ? "✓" : "+"}</span>
                      <span className="oi-mock-picker-copy"><strong>{problem.title}</strong><small>{problem.problem_id} · {problem.competition || t("Olympiad mathematics")} · {problem.domain || t("Mathematics")}</small></span>
                      <b>{Math.round(problem.difficulty_score)}</b>
                    </button>
                    <button type="button" className="oi-mock-picker-preview-button" onClick={() => setPreviewProblemId((current) => current === problem.problem_id ? null : problem.problem_id)}>{previewProblemId === problem.problem_id ? t("Hide") : t("Preview")}</button>
                  </div>;
                })}
                {!problemOptions.length && <p>{t("No matching problems were found.")}</p>}
              </div>
            )}
            {previewProblemId && (() => {
              const preview = problemOptions.find((item) => item.problem_id === previewProblemId) || selectedProblems.find((item) => item.problem_id === previewProblemId);
              return preview ? <ProblemPreviewModal title={preview.title}
                meta={preview.problem_id + " · " + (preview.competition || t("Olympiad mathematics"))}
                problemText={preview.problem_text} images={preview.images}
                onClose={() => setPreviewProblemId(null)}/> : null;
            })()}
            <p className="oi-mock-picker-hint">{t("One-day mocks need 4 questions; two-day mocks need 6 questions (3 per day).")}</p>
          </section> : (
            <p className="oi-mock-picker-hint">{t("The system will choose the questions automatically, balancing olympiad topics and increasing difficulty.")}</p>
          )}
          <button
            className="oi-primary-cta"
            type="button"
            disabled={busy || (generationMode === "student" && selectedProblems.length !== requiredProblemCount)}
            onClick={() => void startExam()}
          >
            {t("Create mock exam")}
          </button>

          {contests.length > 0 && (
            <div className="oi-mock-history">
              <h3>{t("Recent mock exams")}</h3>
              {contests.map((contest) => (
                <article className="oi-mock-history-item" key={contest.id}>
                  <div className="oi-mock-history-main">
                    <strong>#{contest.id} · {contest.exam_days === 1 ? t("One day") : t("Two days")}</strong>
                    <span>{contest.problem_count} {t("problems")} · 4.5 {t("hours per day")}</span>
                    <b>
                      {contest.status === "evaluated"
                        ? contest.score + " / " + (contest.problem_count * 7)
                        : t(contest.status)}
                    </b>
                  </div>
                  {contest.days.map((day) => (
                    <div className="oi-mock-day-row" key={day.day_number}>
                      <span>{t("Day")} {day.day_number}: {t(day.status)}</span>
                      {contest.status === "in_progress" && day.status === "in_progress" && (
                        <button type="button" disabled={busy} onClick={() => void openDay(contest.id, day.day_number, contest.exam_days)}>
                          {t("Resume")}
                        </button>
                      )}
                      {contest.status === "in_progress" && day.status === "not_started" && (
                        <button type="button" disabled={busy} onClick={() => void startDay(contest.id, day.day_number, contest.exam_days)}>
                          {t("Start Day")} {day.day_number}
                        </button>
                      )}
                    </div>
                  ))}
                </article>
              ))}
            </div>
          )}
        </>
      )}
      {error && <p className="oi-daily-error">{t(error)}</p>}
    </section>
  );
}

type ProblemSetSummary = {
  id: number;
  name: string;
  description: string;
  items_count: number;
  created_at: string;
  updated_at: string;
  visibility: "private" | "public" | "hidden";
  published_at?: string | null;
};
type ProblemSetItem = {
  problem_id: string;
  position: number;
  title: string;
  competition?: string | null;
  domain?: string | null;
  difficulty_score: number;
  problem_text: string;
  images: string[];
  source_booklet?: string | null;
};
type ProblemSetSearchProblem = {
  problem_id: string;
  title: string;
  competition?: string | null;
  domain?: string | null;
  difficulty_score: number;
};
type ProblemSetDetail = {
  set: Omit<ProblemSetSummary, "items_count">;
  items: ProblemSetItem[];
};

function CustomProblemSetsPage() {
  const { t } = useLanguage();
  const [sets, setSets] = useState<ProblemSetSummary[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [detail, setDetail] = useState<ProblemSetDetail | null>(null);
  const [viewingProblemId, setViewingProblemId] = useState<string | null>(null);
  const [pdfBusy, setPdfBusy] = useState(false);
  const pdfRootRef = useRef<HTMLDivElement>(null);
  const [loading, setLoading] = useState(true);
  const [detailLoading, setDetailLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [newName, setNewName] = useState("");
  const [newDescription, setNewDescription] = useState("");
  const [editName, setEditName] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [searchTerm, setSearchTerm] = useState("");
  const [searchResults, setSearchResults] = useState<ProblemSetSearchProblem[]>([]);
  const [searching, setSearching] = useState(false);

  const loadSets = useCallback(async (preferredId?: number) => {
    const result = await api<{ sets: ProblemSetSummary[] }>("/api/problem-sets");
    setSets(result.sets);
    setSelectedId((current) => {
      const wanted = preferredId ?? current;
      return result.sets.some((item) => item.id === wanted)
        ? wanted
        : result.sets[0]?.id ?? null;
    });
  }, []);

  const loadSelectedSet = useCallback(async (setId: number) => {
    const result = await api<ProblemSetDetail>("/api/problem-sets/" + setId);
    setDetail(result);
    setEditName(result.set.name);
    setEditDescription(result.set.description || "");
  }, []);

  useEffect(() => {
    let mounted = true;
    api<{ sets: ProblemSetSummary[] }>("/api/problem-sets")
      .then((result) => {
        if (!mounted) return;
        setSets(result.sets);
        const firstSetId = result.sets[0]?.id ?? null;
        setDetailLoading(firstSetId !== null);
        setSelectedId(firstSetId);
      })
      .catch((reason) => {
        if (mounted) setError(reason instanceof Error ? t(reason.message) : t("Could not load problem sets."));
      })
      .finally(() => { if (mounted) setLoading(false); });
    return () => { mounted = false; };
  }, [t]);

  useEffect(() => {
    if (selectedId === null) return;
    let mounted = true;
    api<ProblemSetDetail>("/api/problem-sets/" + selectedId)
      .then((result) => {
        if (!mounted) return;
        setDetail(result);
        setEditName(result.set.name);
        setEditDescription(result.set.description || "");
      })
      .catch((reason) => {
        if (mounted) {
          setDetail(null);
          setError(reason instanceof Error ? t(reason.message) : t("Could not load problem sets."));
        }
      })
      .finally(() => { if (mounted) setDetailLoading(false); });
    return () => { mounted = false; };
  }, [selectedId, t]);

  async function createSet(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      const result = await api<{ set_id: number }>("/api/problem-sets", {
        method: "POST",
        body: JSON.stringify({ name: newName, description: newDescription }),
      });
      setNewName("");
      setNewDescription("");
      setDetailLoading(true);
      await loadSets(result.set_id);
      setSuccess(t("Problem set created."));
    } catch (reason) {
      setError(reason instanceof Error ? t(reason.message) : t("Could not save this problem set."));
    } finally {
      setBusy(false);
    }
  }

  async function updateSet(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (selectedId === null || busy) return;
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      await api("/api/problem-sets/" + selectedId + "/update", {
        method: "POST",
        body: JSON.stringify({ name: editName, description: editDescription }),
      });
      await loadSets(selectedId);
      await loadSelectedSet(selectedId);
      setSuccess(t("Problem set updated."));
    } catch (reason) {
      setError(reason instanceof Error ? t(reason.message) : t("Could not update this problem set."));
    } finally {
      setBusy(false);
    }
  }

  async function searchProblemBank(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSearching(true);
    setError("");
    try {
      const result = await api<{ problems: ProblemSetSearchProblem[] }>(
        "/api/problem-sets/search?q=" + encodeURIComponent(searchTerm.trim())
      );
      setSearchResults(result.problems);
    } catch (reason) {
      setError(reason instanceof Error ? t(reason.message) : t("Could not load problems."));
    } finally {
      setSearching(false);
    }
  }

  async function addProblem(problemId: string) {
    if (selectedId === null || busy) return;
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      await api("/api/problem-sets/" + selectedId + "/items", {
        method: "POST",
        body: JSON.stringify({ problem_id: problemId }),
      });
      await loadSelectedSet(selectedId);
      await loadSets(selectedId);
      setViewingProblemId(problemId);
      setSuccess(t("Problem added to the set."));
    } catch (reason) {
      setError(reason instanceof Error ? t(reason.message) : t("Could not add this problem."));
    } finally {
      setBusy(false);
    }
  }

  async function removeProblem(problemId: string) {
    if (selectedId === null || busy) return;
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      await api("/api/problem-sets/" + selectedId + "/items/remove", {
        method: "POST",
        body: JSON.stringify({ problem_id: problemId }),
      });
      await loadSelectedSet(selectedId);
      await loadSets(selectedId);
      setSuccess(t("Problem removed from the set."));
    } catch (reason) {
      setError(reason instanceof Error ? t(reason.message) : t("Could not remove this problem."));
    } finally {
      setBusy(false);
    }
  }

  async function togglePublishing() {
    if (selectedId === null || !detail || busy || detail.set.visibility === "hidden") return;
    setBusy(true);
    setError("");
    setSuccess("");
    const action = detail.set.visibility === "public" ? "unpublish" : "publish";
    try {
      await api("/api/problem-sets/" + selectedId + "/" + action, {
        method: "POST", body: JSON.stringify({}),
      });
      await loadSelectedSet(selectedId);
      await loadSets(selectedId);
      setSuccess(action === "publish" ? t("Your collection is now public.") : t("Your collection is private."));
    } catch (reason) {
      setError(reason instanceof Error ? t(reason.message) : t("Could not update collection visibility."));
    } finally {
      setBusy(false);
    }
  }

  async function deleteSet() {
    if (selectedId === null || busy || !window.confirm(t("Delete this problem set and all its saved entries?"))) return;
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      const remaining = sets.find((item) => item.id !== selectedId)?.id;
      await api("/api/problem-sets/" + selectedId + "/delete", {
        method: "POST",
        body: JSON.stringify({}),
      });
      setDetail(null);
      setDetailLoading(remaining !== undefined);
      await loadSets(remaining);
      setSuccess(t("Problem set deleted."));
    } catch (reason) {
      setError(reason instanceof Error ? t(reason.message) : t("Could not delete this problem set."));
    } finally {
      setBusy(false);
    }
  }

  async function downloadSetPdf() {
    const currentDetail = detail;
    const root = pdfRootRef.current;
    if (!currentDetail || pdfBusy || !root) return;
    setPdfBusy(true);
    setError("");
    try {
      const pages = Array.from(root.querySelectorAll<HTMLElement>(".oi-custom-set-pdf-page"));
      await downloadElementsAsPdf(
        pages,
        currentDetail.set.name || "olympiad-intelligence-problem-set",
        "problem_set",
      );
    } catch (reason) {
      setError(reason instanceof Error ? t(reason.message) : t("PDF export failed."));
    } finally {
      setPdfBusy(false);
    }
  }

  return (
    <section className="oi-custom-sets-page">
      <div className="oi-section-heading">
        <div>
          <span className="oi-eyebrow">{t("PERSONAL PRACTICE")}</span>
          <h2>{t("My problem sets")}</h2>
          <p>{t("Build focused practice lists using problems from the existing Problem Bank.")}</p>
        </div>
        <div className="oi-problem-count">
          <strong>{sets.length}</strong>
          <span>{t("SAVED SETS")}</span>
        </div>
      </div>

      <article className="oi-panel oi-custom-set-create">
        <div className="oi-panel-heading">
          <div><span className="oi-eyebrow">{t("PRIVATE WORKSPACE")}</span><h3>{t("Create a problem set")}</h3></div>
          <span className="oi-custom-private-label">{t("Private by default")}</span>
        </div>
        <form onSubmit={(event) => void createSet(event)}>
          <label>{t("Set name")}
            <input value={newName} onChange={(event) => setNewName(event.target.value)} minLength={3} maxLength={80} required placeholder={t("Name your set")} />
          </label>
          <label>{t("Description (optional)")}
            <textarea value={newDescription} onChange={(event) => setNewDescription(event.target.value)} rows={2} maxLength={280} placeholder={t("What will you practise in this set?")} />
          </label>
          <button className="oi-primary-cta compact" type="submit" disabled={busy}>{busy ? t("Saving…") : t("Create set")}</button>
        </form>
      </article>

      <article className="oi-panel oi-custom-set-manager">
        <div className="oi-panel-heading">
          <div><span className="oi-eyebrow">{t("YOUR LIBRARY")}</span><h3>{t("Your problem sets")}</h3></div>
          <span className="oi-custom-set-count">{sets.reduce((sum, item) => sum + item.items_count, 0)} {t("PROBLEMS")}</span>
        </div>
        {loading ? <p className="oi-custom-state">{t("Loading…")}</p> : sets.length === 0 ? (
          <div className="oi-empty-bank">
            <span>∑</span><strong>{t("No problem sets yet.")}</strong><p>{t("Create your first set above, then add problems from the Problem Bank.")}</p>
          </div>
        ) : (
          <>
            <label className="oi-custom-set-select">{t("Select a set")}
              <select value={selectedId ?? ""} onChange={(event) => { setDetailLoading(Boolean(event.target.value)); setSelectedId(event.target.value ? Number(event.target.value) : null); }}>
                {sets.map((item) => <option key={item.id} value={item.id}>{item.name} · {item.items_count}</option>)}
              </select>
            </label>
            {detailLoading ? <p className="oi-custom-state">{t("Loading…")}</p> : detail && (
              <>
                <div className="oi-community-visibility-row">
                  <span>{t("Visibility")}: <b>{detail.set.visibility === "public" ? t("Public") : detail.set.visibility === "hidden" ? t("Hidden by moderator") : t("Private")}</b></span>
                  {detail.set.visibility !== "hidden" && <button type="button" className="oi-secondary-cta" disabled={busy || detail.items.length === 0} onClick={() => void togglePublishing()}>{detail.set.visibility === "public" ? t("Make private") : t("Publish collection")}</button>}
                </div>
                <form className="oi-custom-set-edit" onSubmit={(event) => void updateSet(event)}>
                  <div className="oi-custom-set-edit-fields">
                    <label>{t("Set name")}<input value={editName} onChange={(event) => setEditName(event.target.value)} minLength={3} maxLength={80} required /></label>
                    <label>{t("Description (optional)")}<textarea value={editDescription} onChange={(event) => setEditDescription(event.target.value)} rows={2} maxLength={280} /></label>
                  </div>
                  <div className="oi-custom-set-edit-actions">
                    <button type="submit" className="oi-secondary-cta" disabled={busy}>{t("Save changes")}</button>
                    <button type="button" className="oi-custom-delete" disabled={busy} onClick={() => void deleteSet()}>{t("Delete set")}</button>
                  </div>
                </form>

                <div className="oi-custom-set-search">
                  <div><span className="oi-eyebrow">{t("ADD FROM PROBLEM BANK")}</span><h4>{t("Find problems")}</h4></div>
                  <form onSubmit={(event) => void searchProblemBank(event)}>
                    <input value={searchTerm} onChange={(event) => setSearchTerm(event.target.value)} maxLength={120} placeholder={t("Search by title, competition, domain or ID…")} />
                    <button type="submit" className="oi-secondary-cta" disabled={searching}>{searching ? t("Searching…") : t("Search")}</button>
                  </form>
                  {searchResults.length > 0 && (
                    <div className="oi-custom-search-results">
                      {searchResults.map((problem) => {
                        const alreadyAdded = detail.items.some((item) => item.problem_id === problem.problem_id);
                        return <div className="oi-custom-search-row" key={problem.problem_id}>
                          <div><strong>{problem.title}</strong><span>{problem.problem_id} · {problem.competition || t("Olympiad mathematics")} · {problem.domain || t("Mathematics")} · {Math.round(problem.difficulty_score)}</span></div>
                          <button type="button" disabled={busy || alreadyAdded} onClick={() => void addProblem(problem.problem_id)}>{alreadyAdded ? t("Added") : t("Add")}</button>
                        </div>;
                      })}
                    </div>
                  )}
                </div>

                <div className="oi-custom-set-items">
                  <div className="oi-custom-set-items-heading"><h4>{t("Problems in this set")}</h4><div><span>{detail.items.length} / 250</span><button type="button" className="oi-secondary-cta" disabled={!detail.items.length || pdfBusy} onClick={() => void downloadSetPdf()}>Save as PDF</button></div></div>
                  {detail.items.length === 0 ? <p className="oi-custom-state">{t("This set is empty. Search the Problem Bank above and add problems.")}</p> :
                    detail.items.map((item, index) => <div className="oi-custom-set-item" key={item.problem_id}>
                      <span className="oi-custom-set-item-index">{String(index + 1).padStart(2, "0")}</span>
                      <div><strong>{item.title}</strong><small>{item.problem_id} · {item.competition || t("Olympiad mathematics")} · {item.domain || t("Mathematics")} · {Math.round(item.difficulty_score)}</small></div>
                      <div className="oi-custom-set-item-actions">
                        <button type="button" className="oi-secondary-cta" onClick={() => setViewingProblemId((current) => current === item.problem_id ? null : item.problem_id)}>{viewingProblemId === item.problem_id ? t("Hide") : t("View problem")}</button>
                        <button type="button" disabled={busy} onClick={() => void removeProblem(item.problem_id)}>{t("Remove")}</button>
                      </div>
                    </div>)
                  }
                  {viewingProblemId && (() => {
                    const problem = detail.items.find((item) => item.problem_id === viewingProblemId);
                    return problem ? <ProblemPreviewModal title={problem.title}
                      meta={problem.problem_id + " · " + (problem.competition || t("Olympiad mathematics"))}
                      problemText={problem.problem_text} images={problem.images}
                      onClose={() => setViewingProblemId(null)}/> : null;
                  })()}
                </div>
              </>
            )}
          </>
        )}
        {error && <p className="oi-daily-error" role="alert">{error}</p>}
        {success && <p className="oi-custom-success" role="status">{success}</p>}
      </article>
      <div className="oi-custom-set-pdf-root" ref={pdfRootRef} aria-hidden="true">
        {detail?.items.map((problem, index) => <article className="oi-custom-set-pdf-page" key={problem.problem_id}>
          <header><p>OLYMPIAD INTELLIGENCE</p><h1>{detail?.set.name || ""}</h1><span>{t("Question")} {index + 1} / {detail?.items.length || 0}</span></header>
          <h2>{problem.title}</h2>
          <p>{problem.competition || t("Olympiad mathematics")} · {problem.domain || t("Mathematics")} · {t("Difficulty")} {problem.difficulty_score.toFixed(1)}</p>
          <ProblemText text={problem.problem_text}/>
          {problem.images.map((image, imageIndex) => <img key={image + imageIndex} src={image} alt={t("Problem illustration")} loading="eager" decoding="async"/>)}
        </article>)}
      </div>
    </section>
  );
}


type PublicCollectionSummary = {
  id: number;
  name: string;
  description: string;
  creator_name: string;
  published_at: string;
  problem_count: number;
  likes_count: number;
  average_difficulty: number;
  topics: string[];
  liked_by_me: boolean;
};
type PublicCollectionItem = {
  problem_id: string;
  position: number;
  title: string;
  competition?: string | null;
  domain?: string | null;
  difficulty_score: number;
};
type PublicCollectionDetail = PublicCollectionSummary & {
  items: PublicCollectionItem[];
};

function CommunityCollectionsPage({ onOpenMySets }: { onOpenMySets: () => void }) {
  const { t } = useLanguage();
  const [collections, setCollections] = useState<PublicCollectionSummary[]>([]);
  const [selected, setSelected] = useState<PublicCollectionDetail | null>(null);
  const [query, setQuery] = useState("");
  const [topic, setTopic] = useState("");
  const [competition, setCompetition] = useState("");
  const [difficulty, setDifficulty] = useState("");
  const [sort, setSort] = useState("popular");
  const [loading, setLoading] = useState(true);
  const [detailLoading, setDetailLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState("spam");
  const [reportDetails, setReportDetails] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);

  async function loadCollections(filters?: { query: string; topic: string; competition: string; difficulty: string; sort: string; page: number }) {
    const current = filters || { query, topic, competition, difficulty, sort, page };
    const params = new URLSearchParams({
      q: current.query, topic: current.topic, competition: current.competition,
      difficulty: current.difficulty, sort: current.sort, page: String(current.page),
    });
    setLoading(true);
    setError("");
    try {
      const result = await api<{ collections: PublicCollectionSummary[]; total: number; page: number; pages: number }>(
        "/api/community-collections?" + params.toString()
      );
      setCollections(result.collections);
      setTotal(result.total);
      setPage(result.page);
      setPages(result.pages);
      setSelected(null);
    } catch (reason) {
      setError(reason instanceof Error ? t(reason.message) : t("Community collections could not be loaded."));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let mounted = true;
    api<{ collections: PublicCollectionSummary[]; total: number; page: number; pages: number }>("/api/community-collections")
      .then((result) => {
        if (!mounted) return;
        setCollections(result.collections);
        setTotal(result.total);
        setPage(result.page);
        setPages(result.pages);
      })
      .catch((reason) => {
        if (mounted) setError(reason instanceof Error ? t(reason.message) : t("Community collections could not be loaded."));
      })
      .finally(() => { if (mounted) setLoading(false); });
    return () => { mounted = false; };
  }, [t]);

  async function openCollection(id: number) {
    setSelected(null);
    setDetailLoading(true);
    setError("");
    setSuccess("");
    try {
      const result = await api<{ collection: PublicCollectionDetail }>("/api/community-collections/" + id);
      setSelected(result.collection);
      setReportOpen(false);
      setReportDetails("");
    } catch (reason) {
      setError(reason instanceof Error ? t(reason.message) : t("This collection is no longer available."));
    } finally {
      setDetailLoading(false);
    }
  }

  async function toggleLike(id: number) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const result = await api<{ liked: boolean; likes_count: number }>("/api/community-collections/" + id + "/like", {
        method: "POST", body: JSON.stringify({}),
      });
      setCollections((current) => current.map((item) => item.id === id
        ? { ...item, liked_by_me: result.liked, likes_count: result.likes_count }
        : item));
      setSelected((current) => current?.id === id
        ? { ...current, liked_by_me: result.liked, likes_count: result.likes_count }
        : current);
    } catch (reason) {
      setError(reason instanceof Error ? t(reason.message) : t("Sign in to like a collection."));
    } finally {
      setBusy(false);
    }
  }

  async function copyCollection() {
    if (!selected || busy) return;
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      const result = await api<{ set_id: number; name: string; items_count: number }>(
        "/api/community-collections/" + selected.id + "/copy",
        { method: "POST", body: JSON.stringify({}) },
      );
      setSuccess(t("Copied to My Sets.") + " " + result.name);
    } catch (reason) {
      setError(reason instanceof Error ? t(reason.message) : t("Could not copy this collection."));
    } finally {
      setBusy(false);
    }
  }

  async function submitReport(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected || busy) return;
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      await api("/api/community-collections/" + selected.id + "/report", {
        method: "POST",
        body: JSON.stringify({ reason: reportReason, details: reportDetails }),
      });
      setReportOpen(false);
      setReportDetails("");
      setSuccess(t("Report sent for review."));
    } catch (reason) {
      setError(reason instanceof Error ? t(reason.message) : t("The report could not be submitted."));
    } finally {
      setBusy(false);
    }
  }

  const collectionCards = collections.map((item) => (
    <article className="oi-community-card" key={item.id}>
      <div className="oi-community-card-top">
        <span>{t("PUBLIC COLLECTION")}</span>
        <strong>{item.problem_count} {t("problems")}</strong>
      </div>
      <h3>{item.name}</h3>
      {item.description && <p>{item.description}</p>}
      <div className="oi-community-topics">{item.topics.map((value) => <span key={value}>{value}</span>)}</div>
      <div className="oi-community-card-meta">
        <span>{t("Created by")} <b>{item.creator_name}</b></span>
        <span>{t("Average difficulty")} · {Math.round(item.average_difficulty)}</span>
      </div>
      <div className="oi-community-card-actions">
        <button type="button" className="oi-secondary-cta" onClick={() => void openCollection(item.id)}>{t("View collection")}</button>
        <button type="button" className={"oi-community-like" + (item.liked_by_me ? " is-liked" : "")} disabled={busy} onClick={() => void toggleLike(item.id)}>{item.liked_by_me ? "♥" : "♡"} {item.likes_count}</button>
      </div>
    </article>
  ));

  return (
    <section className="oi-community-page">
      <div className="oi-section-heading">
        <div><span className="oi-eyebrow">{t("SHARED BY THE COMMUNITY")}</span><h2>{t("Community collections")}</h2><p>{t("Browse, like and copy public problem sets into your own library.")}</p></div>
        <div className="oi-problem-count"><strong>{total}</strong><span>{t("PUBLIC COLLECTIONS")}</span></div>
      </div>

      <form className="oi-panel oi-community-filters" onSubmit={(event) => { event.preventDefault(); void loadCollections({ query, topic, competition, difficulty, sort, page: 1 }); }}>
        <label>{t("Search collections")}<input value={query} onChange={(event) => setQuery(event.target.value)} maxLength={120} placeholder={t("Search by title, description or problem…")} /></label>
        <label>{t("Topic")}<input value={topic} onChange={(event) => setTopic(event.target.value)} maxLength={80} placeholder={t("Any topic")} /></label>
        <label>{t("Competition")}<input value={competition} onChange={(event) => setCompetition(event.target.value)} maxLength={100} placeholder={t("Any competition")} /></label>
        <label>{t("Difficulty")}<select value={difficulty} onChange={(event) => setDifficulty(event.target.value)}><option value="">{t("Any difficulty")}</option><option value="easy">{t("Easy")}</option><option value="intermediate">{t("Intermediate")}</option><option value="advanced">{t("Advanced")}</option></select></label>
        <label>{t("Sort")}<select value={sort} onChange={(event) => setSort(event.target.value)}><option value="popular">{t("Most liked")}</option><option value="recent">{t("Recently published")}</option></select></label>
        <button type="submit" className="oi-primary-cta compact" disabled={loading}>{loading ? t("Searching…") : t("Search")}</button>
      </form>

      {error && <p className="oi-daily-error" role="alert">{error}</p>}
      {success && <p className="oi-custom-success" role="status">{success}</p>}
      <div className="oi-community-grid">
        {loading ? <p className="oi-custom-state">{t("Loading…")}</p> : collections.length === 0 ? <div className="oi-empty-bank"><span>∑</span><strong>{t("No public collections match these filters.")}</strong><p>{t("Try a broader search or a different filter.")}</p></div> : collectionCards}
      </div>
      {!loading && pages > 1 && <div className="oi-community-pagination">
        <span>{t("Page")} {page} / {pages} · {total.toLocaleString()} {t("PUBLIC COLLECTIONS")}</span>
        <div>
          <button type="button" disabled={page <= 1} onClick={() => void loadCollections({ query, topic, competition, difficulty, sort, page: page - 1 })}>{t("Previous")}</button>
          <button type="button" disabled={page >= pages} onClick={() => void loadCollections({ query, topic, competition, difficulty, sort, page: page + 1 })}>{t("Next")}</button>
        </div>
      </div>}

      {detailLoading && <article className="oi-panel oi-community-detail"><p>{t("Loading…")}</p></article>}
      {selected && (
        <article className="oi-panel oi-community-detail">
          <div className="oi-panel-heading">
            <div><span className="oi-eyebrow">{t("PUBLIC COLLECTION")}</span><h2>{selected.name}</h2><p>{t("Created by")} {selected.creator_name} · {selected.problem_count} {t("problems")}</p></div>
            <button type="button" className="oi-secondary-cta" onClick={() => setSelected(null)}>{t("Close")}</button>
          </div>
          {selected.description && <p className="oi-community-description">{selected.description}</p>}
          <div className="oi-community-topics">{selected.topics.map((value) => <span key={value}>{value}</span>)}</div>
          <div className="oi-community-detail-actions">
            <button type="button" className="oi-primary-cta compact" disabled={busy} onClick={() => void copyCollection()}>{busy ? t("Saving…") : t("Copy to My Sets")}</button>
            <button type="button" className={"oi-community-like" + (selected.liked_by_me ? " is-liked" : "")} disabled={busy} onClick={() => void toggleLike(selected.id)}>{selected.liked_by_me ? "♥" : "♡"} {selected.likes_count} · {t("Like")}</button>
            <button type="button" className="oi-text-button" onClick={() => setReportOpen((open) => !open)}>{t("Report collection")}</button>
          </div>
          {reportOpen && <form className="oi-community-report" onSubmit={(event) => void submitReport(event)}>
            <label>{t("Reason")}<select value={reportReason} onChange={(event) => setReportReason(event.target.value)}><option value="spam">{t("Spam or misleading")}</option><option value="copyright">{t("Copyright concern")}</option><option value="unsafe">{t("Unsafe content")}</option><option value="harassment">{t("Harassment")}</option><option value="other">{t("Other")}</option></select></label>
            <label>{t("Details (optional)")}<textarea rows={3} maxLength={800} value={reportDetails} onChange={(event) => setReportDetails(event.target.value)} /></label>
            <button type="submit" className="oi-secondary-cta" disabled={busy}>{busy ? t("Submitting…") : t("Submit report")}</button>
          </form>}
          <div className="oi-custom-set-items">
            <div className="oi-custom-set-items-heading"><h4>{t("Problems in this collection")}</h4><span>{selected.items.length}</span></div>
            {selected.items.map((item, index) => <div className="oi-custom-set-item" key={item.problem_id}>
              <span className="oi-custom-set-item-index">{String(index + 1).padStart(2, "0")}</span>
              <div><strong>{item.title}</strong><small>{item.competition || t("Olympiad mathematics")} · {item.domain || t("Mathematics")} · {Math.round(item.difficulty_score)}</small></div>
              <span className="oi-community-problem-id">{item.problem_id}</span>
            </div>)}
          </div>
          <button type="button" className="oi-community-open-sets" onClick={onOpenMySets}>{t("Open My Sets")}</button>
        </article>
      )}
    </section>
  );
}

function HomePage({ onOverview, onProblemBank }: { onOverview: () => void; onProblemBank: () => void }) {
  const { t } = useLanguage();
  const features = [
    {
      number: "01",
      mark: "∑",
      title: "Understand your strengths",
      description: "Build a personal picture of your mathematical skills across algebra, geometry, number theory, proof, and more.",
    },
    {
      number: "02",
      mark: "⌕",
      title: "Find your next problem",
      description: "Explore an olympiad problem bank by topic, competition, and estimated difficulty.",
    },
    {
      number: "03",
      mark: "↗",
      title: "Make progress visible",
      description: "Record your practice, follow your progress, and develop a player card that reflects your work.",
    },
  ];

  return (
    <section className="oi-home-page">
      <DailyProblemCard />
      <WeeklyChallengeCard />
      <MockContestCard />
      <div className="oi-home-hero oi-panel">
        <div className="oi-home-hero-copy">
          <span className="oi-home-kicker">{t("A focused space for mathematical growth")}</span>
          <h1>{t("Think deeper.")}<br /><em>{t("Go further.")}</em></h1>
          <p>{t("Olympiad Intelligence helps students explore challenging mathematics, understand their skills, and make every practice session count.")}</p>
          <div className="oi-home-actions">
            <button className="oi-primary-cta" type="button" onClick={onProblemBank}>{t("Explore the problem bank ↗")}</button>
            <button className="oi-home-secondary" type="button" onClick={onOverview}>{t("Open your overview")}</button>
          </div>
          <div className="oi-home-proofline">
            <span>✦</span><span>{t("Practice with purpose")}</span><i /><span>{t("Learn from every problem")}</span>
          </div>
        </div>
        <div className="oi-home-visual" aria-hidden="true">
          <div className="oi-home-orbit oi-home-orbit-one" />
          <div className="oi-home-orbit oi-home-orbit-two" />
          <div className="oi-home-symbol"><img src="/favicon.svg" alt={t("Olympiad Intelligence")} /></div>
          <span className="oi-home-coordinate">MATHEMATICS / DATA / PROGRESS</span>
          <span className="oi-home-index">OI — 01</span>
        </div>
      </div>

      <section className="oi-home-section" aria-labelledby="oi-home-features-title">
        <div className="oi-home-section-heading">
          <div><span className="oi-eyebrow">{t("THE PLATFORM")}</span><h2 id="oi-home-features-title">{t("A better way to approach")} <em>{t("every challenge.")}</em></h2></div>
          <span className="oi-home-section-index">01 / 03</span>
        </div>
        <div className="oi-home-feature-grid">
          {features.map((feature) => (
            <article className="oi-home-feature" key={feature.number}>
              <div className="oi-home-feature-top"><span>{feature.number} / 03</span><b>{feature.mark}</b></div>
              <h3>{t(feature.title)}</h3>
              <p>{t(feature.description)}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="oi-home-about oi-panel">
        <div>
          <span className="oi-eyebrow">{t("ABOUT THE PROJECT / 01")}</span>
          <h2>{t("A more intelligent way to approach mathematical olympiads.")}</h2>
        </div>
        <div>
          <p>{t("Olympiad Intelligence is an independent educational technology project exploring how mathematics, programming, and data can make olympiad preparation more structured. It helps students discover problems, reflect on their skills, and make their practice more purposeful. Its indicators are learning tools, not official contest ratings.")}</p>
          <div className="oi-home-tags"><span>{t("MATHEMATICS")}</span><span>{t("DATA & AI")}</span><span>{t("PROBLEM SOLVING")}</span></div>
        </div>
      </section>
    </section>
  );
}

type DailyProblemPayload = {
  ok: boolean;
  utc_date: string;
  next_reset_at: string;
  problem: Problem | null;
  participation: "solved" | "attempted" | "skipped" | null;
  streak: { current: number; longest: number; participation_days: number };
  previous_official_solution: { date: string; text: string; verified_at: string } | null;
};

function DailyProblemCard() {
  const { t } = useLanguage();
  const [daily, setDaily] = useState<DailyProblemPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [remaining, setRemaining] = useState("");

  const refresh = useCallback(async () => {
    try {
      const result = await api<DailyProblemPayload>("/api/daily-problem");
      setDaily(result);
      setError("");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Daily Problem could not be loaded.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    api<DailyProblemPayload>("/api/daily-problem")
      .then((result) => { if (active) { setDaily(result); setError(""); } })
      .catch((reason) => { if (active) setError(reason instanceof Error ? reason.message : "Daily Problem could not be loaded."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);
  useEffect(() => {
    if (!daily?.next_reset_at) return;
    const update = () => {
      const seconds = Math.max(0, Math.floor((Date.parse(daily.next_reset_at) - Date.now()) / 1000));
      const hours = Math.floor(seconds / 3600);
      const minutes = Math.floor((seconds % 3600) / 60);
      const secs = seconds % 60;
      setRemaining([hours, minutes, secs].map((part) => String(part).padStart(2, "0")).join(":"));
      if (seconds === 0) void refresh();
    };
    update();
    const timer = window.setInterval(update, 1000);
    return () => window.clearInterval(timer);
  }, [daily?.next_reset_at, refresh]);

  async function setParticipation(status: "solved" | "attempted" | "skipped") {
    if (saving) return;
    setSaving(true);
    setError("");
    try {
      await api("/api/daily-problem/participation", {
        method: "POST", body: JSON.stringify({ status }),
      });
      await refresh();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Your participation could not be saved.");
    } finally {
      setSaving(false);
    }
  }

  return <section className="oi-daily-card oi-panel" id="daily-problem" aria-labelledby="oi-daily-title">
    <div className="oi-daily-topline">
      <div><span className="oi-eyebrow">{t("DAILY PRACTICE")}</span><h2 id="oi-daily-title">{t("Daily Problem")}</h2></div>
      <div className="oi-daily-countdown"><small>{t("NEW PROBLEM IN")}</small><strong>{remaining || "--:--:--"}</strong><span>UTC</span></div>
    </div>
    {loading ? <p className="oi-daily-state">{t("Loading today's problem…")}</p> :
      error && !daily ? <p className="oi-daily-error">{t(error)}</p> :
      daily?.problem ? <>
        <div className="oi-daily-meta">{daily.problem.competition || t("Olympiad mathematics")} · {daily.problem.domain} · {Math.round(daily.problem.difficulty_score)}</div>
        <h3>{daily.problem.title}</h3>
        <div className="oi-daily-statement"><ProblemText text={daily.problem.problem_text} /></div>
        {daily.problem.images?.length > 0 && <div className="oi-daily-images">{daily.problem.images.map((src, index) =>
          <img key={src} src={src} alt={t("Daily Problem figure") + " " + (index + 1)} loading="eager" decoding="async" />
        )}</div>}
        {daily.problem.source_booklet && <small className="oi-daily-source">{daily.problem.source_booklet}</small>}
        <div className="oi-daily-actions">
          {(["solved", "attempted", "skipped"] as const).map((status) => <button
            key={status} type="button" disabled={saving}
            className={(daily.participation === status ? "active " : "") + "oi-daily-choice"}
            onClick={() => void setParticipation(status)}
          >{t(status === "solved" ? "Solved" : status === "attempted" ? "Attempted" : "Skip")}</button>)}
        </div>
        <div className="oi-daily-footer">
          <span>{t("Current streak")}: <b>{daily.streak.current}</b> · {t("Longest")}: <b>{daily.streak.longest}</b></span>
          {daily.participation && <small>{t("Today's participation")}: {t(daily.participation)}</small>}
        </div>
        {error && <p className="oi-daily-error">{t(error)}</p>}
      </> : <p className="oi-daily-state">{t("No Daily Problem is available yet.")}</p>}
  </section>;
}

function readWeeklyImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => typeof reader.result === "string" ? resolve(reader.result) : reject(new Error("The image could not be read."));
    reader.onerror = () => reject(new Error("The image could not be read."));
    reader.readAsDataURL(file);
  });
}

type WeeklyChallengePayload = {
  ok: boolean;
  week_start: string;
  week_end: string;
  next_reset_at: string;
  status: "open" | "closed" | "finalized";
  problem: Problem | null;
  submission: {
    id: number; solution_text: string; images: string[]; score: number | null;
    verification_status: "pending" | "verified" | "rejected";
    leaderboard_opt_in: number; submitted_at: string;
  } | null;
  leaderboard: { display_name: string; score: number; rank: number; verification_status: "verified" }[];
  leaderboard_count: number;
  leaderboard_opt_in: boolean;
};

function WeeklyChallengeCard() {
  const { t } = useLanguage();
  const [challenge, setChallenge] = useState<WeeklyChallengePayload | null>(null);
  const [solution, setSolution] = useState("");
  const [images, setImages] = useState<string[]>([]);
  const [optIn, setOptIn] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [remaining, setRemaining] = useState("");

  const refresh = useCallback(async () => {
    try {
      const result = await api<WeeklyChallengePayload>("/api/weekly-challenge");
      setChallenge(result);
      setSolution(result.submission?.solution_text || "");
      setImages(result.submission?.images || []);
      setOptIn(Boolean(result.submission?.leaderboard_opt_in));
      setError("");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Weekly Challenge could not be loaded.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    api<WeeklyChallengePayload>("/api/weekly-challenge")
      .then((result) => {
        if (!active) return;
        setChallenge(result);
        setSolution(result.submission?.solution_text || "");
        setImages(result.submission?.images || []);
        setOptIn(Boolean(result.submission?.leaderboard_opt_in));
      })
      .catch((reason) => {
        if (active) setError(reason instanceof Error ? reason.message : "Weekly Challenge could not be loaded.");
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!challenge?.next_reset_at) return;
    const update = () => {
      const seconds = Math.max(0, Math.floor((Date.parse(challenge.next_reset_at) - Date.now()) / 1000));
      const days = Math.floor(seconds / 86400);
      const hours = Math.floor((seconds % 86400) / 3600);
      const minutes = Math.floor((seconds % 3600) / 60);
      const secs = seconds % 60;
      setRemaining(days + "d " + [hours, minutes, secs].map((part) => String(part).padStart(2, "0")).join(":"));
      if (seconds === 0) void refresh();
    };
    update();
    const timer = window.setInterval(update, 1000);
    return () => window.clearInterval(timer);
  }, [challenge?.next_reset_at, refresh]);

  async function selectImages(event: ChangeEvent<HTMLInputElement>) {
    const selected = Array.from(event.target.files || []);
    event.target.value = "";
    if (selected.length + images.length > 3) {
      setError("Upload no more than three solution images.");
      return;
    }
    if (selected.some((file) => !["image/png", "image/jpeg", "image/webp"].includes(file.type) || file.size > 1024 * 1024)) {
      setError("Use PNG, JPEG, or WebP images up to 1 MB each.");
      return;
    }
    try {
      const encoded = await Promise.all(selected.map(readWeeklyImage));
      setImages((current) => [...current, ...encoded].slice(0, 3));
      setError("");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "A solution image could not be read.");
    }
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (saving || !solution.trim()) return;
    setSaving(true);
    setError("");
    try {
      await api("/api/weekly-challenge/submit", {
        method: "POST",
        body: JSON.stringify({ solution_text: solution, images, leaderboard_opt_in: optIn }),
      });
      await refresh();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Your solution could not be submitted.");
    } finally {
      setSaving(false);
    }
  }

  return <section className="oi-weekly-card oi-panel" id="weekly-challenge" aria-labelledby="oi-weekly-title">
    <div className="oi-weekly-heading">
      <div><span className="oi-eyebrow">{t("WEEKLY PRACTICE")}</span><h2 id="oi-weekly-title">{t("Weekly Challenge")}</h2>
        <p>{t("One shared olympiad problem. Solve it, submit your reasoning, and compare verified results.")}</p></div>
      <div className="oi-weekly-countdown"><small>{t("WEEK ENDS IN")}</small><strong>{remaining || "--"}</strong><span>UTC</span></div>
    </div>
    {loading ? <p>{t("Loading Weekly Challenge…")}</p> : error && !challenge ? <p className="oi-daily-error">{t(error)}</p> :
      challenge?.problem ? <div className="oi-weekly-content">
        <div className="oi-daily-meta">{challenge.problem.competition || t("Olympiad mathematics")} · {challenge.problem.domain}</div>
        <h3>{challenge.problem.title}</h3>
        <div className="oi-daily-statement"><ProblemText text={challenge.problem.problem_text} /></div>
        {challenge.problem.images?.length > 0 && <div className="oi-daily-images">{challenge.problem.images.map((src, index) =>
          <img key={src} src={src} alt={t("Weekly Challenge figure") + " " + (index + 1)} loading="eager" decoding="async" />
        )}</div>}
        {challenge.status === "open" ? <form className="oi-weekly-submit" onSubmit={(event) => void submit(event)}>
          <label htmlFor="oi-weekly-solution">{t("Your solution")}</label>
          <textarea id="oi-weekly-solution" value={solution} onChange={(event) => setSolution(event.target.value)}
            maxLength={30000} rows={7} required placeholder={t("Write your proof or solution here. LaTeX is supported.")} />
          {solution.trim() && <div className="oi-weekly-preview"><small>{t("SOLUTION PREVIEW")}</small><ProblemText text={solution} /></div>}
          <label className="oi-weekly-upload">{t("Attach handwritten solution images")} <small>{t("Up to 3 PNG, JPEG, or WebP files; 1 MB each. Private to you and reviewers.")}</small>
            <input type="file" accept="image/png,image/jpeg,image/webp" multiple disabled={images.length >= 3 || saving} onChange={(event) => void selectImages(event)} />
          </label>
          {images.length > 0 && <div className="oi-weekly-upload-previews">{images.map((src, index) =>
            <div key={index}><img src={src} alt={t("Your solution image") + " " + (index + 1)} /><button type="button" onClick={() => setImages((current) => current.filter((_, i) => i !== index))}>{t("Remove")}</button></div>
          )}</div>}
          <label className="oi-weekly-optin"><input type="checkbox" checked={optIn} onChange={(event) => setOptIn(event.target.checked)} />
            <span>{t("Show my display name and verified score on the public leaderboard")}</span></label>
          <button type="submit" className="oi-primary-cta" disabled={saving || !solution.trim()}>{saving ? t("Submitting…") : t("Submit solution")}</button>
          {challenge.submission && <small>{t("You can update your submission until the challenge closes. Each update returns it to review.")}</small>}
        </form> : <p className="oi-weekly-closed">{t("Submissions are closed. Final results are published after assessment.")}</p>}
        {challenge.submission && <div className="oi-weekly-status">
          <b>{t("Your submission")}: {t(challenge.submission.verification_status)}</b>
          {challenge.submission.score !== null && <span>{t("Verified score")}: {challenge.submission.score}/10</span>}
        </div>}
        <div className="oi-weekly-leaderboard">
          <div className="oi-weekly-leaderboard-head"><h3>{t("Verified leaderboard")}</h3><span>{challenge.leaderboard_count}</span></div>
          {challenge.leaderboard.length ? <ol>{challenge.leaderboard.map((entry, index) =>
            <li key={entry.rank + "-" + entry.display_name + "-" + index}>
              <b>{entry.rank}</b><span>{entry.display_name}</span><strong>{entry.score}/10</strong>
            </li>)}</ol> : <p>{t("No verified public results yet. Opt in to appear after your score is verified.")}</p>}
        </div>
      </div> : <p>{t("No Weekly Challenge is available yet.")}</p>}
    {error && challenge && <p className="oi-daily-error">{t(error)}</p>}
  </section>;
}

function ProfilePage({ profile, onSettings, onCard }: { profile: StudentIntelligence; onSettings: () => void; onCard: () => void }) {
  const { t } = useLanguage();
  const [filter, setFilter] = useState<"solved" | "attempted">("solved");
  const [problems, setProblems] = useState<ProfileProblem[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    api<{ problems: ProfileProblem[]; total: number }>("/api/profile/problems?result=" + filter + "&limit=100")
      .then((result) => {
        if (!active) return;
        setProblems(result.problems);
        setTotal(result.total);
      })
      .catch((reason) => {
        if (active) setError(reason instanceof Error ? reason.message : "Problem history could not be loaded.");
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [filter]);

  const avatar = profile.avatar_data;
  return <section className="oi-profile-page">
    <div className="oi-profile-hero oi-panel">
      <div className="oi-profile-identity">
        <div className="oi-profile-avatar-large"><img src={avatar || "/default-avatar.svg"} alt={t("Profile photo")} /></div>
        <div className="oi-profile-name">
          <span className="oi-eyebrow">{t("YOUR PROFILE")}</span>
          <h1>{profile.student_name}</h1>
          {profile.bio && <p>{profile.bio}</p>}
          <small>{t("Member since")} {formatProfileDate(profile.created_at)}</small>
        </div>
      </div>
      <div className="oi-profile-hero-actions">
        <button type="button" className="oi-secondary-cta" onClick={onCard}>{t("My card")} ↗</button>
        <button type="button" className="oi-secondary-cta" onClick={onSettings}>{t("Edit profile")} ↗</button>
      </div>
    </div>

    <div className="oi-stats-grid oi-profile-stat-grid">
      <article className="oi-stat-card oi-stat-primary"><span>{t("OVERALL RATING")}</span><strong>{profile.overall_rating}<small> OVR</small></strong><p>{profile.tier}</p></article>
      <article className="oi-stat-card"><span>{t("PROBLEMS SOLVED")}</span><strong>{profile.problems_solved}</strong><p>{t("Recorded as solved")}</p></article>
      <article className="oi-stat-card"><span>{t("ATTEMPTS RECORDED")}</span><strong>{profile.problems_attempted}</strong><p>{t("Unique problems")}</p></article>
      <article className="oi-stat-card"><span>{t("SKILLS MEASURED")}</span><strong>{8 - profile.unknown_skills.length}<small> / 8</small></strong><p>{t("Practice areas")}</p></article>
    </div>

    <article className="oi-panel oi-profile-history">
      <div className="oi-panel-heading">
        <div><span className="oi-eyebrow">{t("YOUR PRACTICE HISTORY")}</span><h2>{t("Recorded problems")}</h2></div>
        <div className="oi-profile-filter">
          <button type="button" className={filter === "solved" ? "active" : ""} onClick={() => { setLoading(true); setError(""); setFilter("solved"); }}>{t("Solved")}</button>
          <button type="button" className={filter === "attempted" ? "active" : ""} onClick={() => { setLoading(true); setError(""); setFilter("attempted"); }}>{t("Attempted")}</button>
        </div>
      </div>
      <div className="oi-profile-history-caption">{total.toLocaleString()} {filter === "solved" ? t("solved problems") : t("attempted problems")}</div>
      {error && <div className="oi-inline-error">{t(error)}</div>}
      {loading ? <div className="oi-profile-empty">{t("Loading…")}</div> :
        problems.length === 0 ? <div className="oi-profile-empty"><span>∑</span><strong>{filter === "solved" ? t("No solved problems yet") : t("No attempted problems yet")}</strong><p>{t("Your recorded practice will appear here.")}</p></div> :
        <div className="oi-profile-problem-list">
          {problems.map((problem) => <article className="oi-profile-problem-row" key={problem.problem_id}>
            <div className="oi-profile-problem-mark">{problem.result === "solved" ? "✓" : "·"}</div>
            <div className="oi-profile-problem-info">
              <strong>{problem.title}</strong>
              <span>{problem.problem_id} · {titleCaseProfile(problem.domain || problem.skill)}{problem.competition ? " · " + problem.competition : ""}</span>
            </div>
            <div className="oi-profile-problem-meta"><b>{Math.round(problem.rating_after)}</b><small>{formatProfileDate(problem.created_at)}</small></div>
          </article>)}
        </div>
      }
    </article>
  </section>;
}

function titleCaseProfile(value: string) {
  return value.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function ProfileSettings({ profile, onProfileUpdated }: {
  profile: StudentIntelligence;
  onProfileUpdated: (profile: StudentIntelligence) => void;
}) {
  const { t } = useLanguage();
  const [displayName, setDisplayName] = useState(profile.student_name);
  const [bio, setBio] = useState(profile.bio || "");
  const [avatarData, setAvatarData] = useState<string | null>(profile.avatar_data || null);
  const [avatarChanged, setAvatarChanged] = useState(false);
  const [showSolved, setShowSolved] = useState(profile.show_solved_on_card !== false);
  const [locationEnabled, setLocationEnabled] = useState(Boolean(profile.location_sharing_enabled) || hasLegacyLocationConsent());
  const [saving, setSaving] = useState(false);
  const [locationBusy, setLocationBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const avatarInputId = useId();

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    setError("");
    setSuccess("");
    try {
      const body: Record<string, unknown> = {
        display_name: displayName.trim(),
        bio: bio.trim(),
        show_solved_on_card: showSolved,
      };
      if (avatarChanged) body.avatar_data = avatarData;
      const result = await api<{ ok: boolean; profile: StudentIntelligence }>("/api/profile/update", {
        method: "POST", body: JSON.stringify(body),
      });
      onProfileUpdated(result.profile);
      setAvatarChanged(false);
      setSuccess(t("Your profile has been saved."));
    } catch (reason) {
      setError(reason instanceof Error ? t(reason.message) : t("Your profile could not be saved."));
    } finally {
      setSaving(false);
    }
  }

  async function selectAvatar(file?: File) {
    if (!file) return;
    setError("");
    setSuccess("");
    try {
      setAvatarData(await prepareAvatar(file));
      setAvatarChanged(true);
    } catch (reason) {
      setError(reason instanceof Error ? t(reason.message) : t("The profile photo could not be prepared."));
    }
  }

  async function toggleLocationSharing() {
    if (locationBusy) return;
    setLocationBusy(true);
    setError("");
    setSuccess("");
    try {
      if (locationEnabled) {
        await api("/api/profile/location-sharing", {
          method: "POST", body: JSON.stringify({ enabled: false }),
        });
        await revokeLegacyLocationShare();
        setLocationEnabled(false);
      } else {
        if (!("geolocation" in navigator)) throw new Error("This browser does not support location sharing.");
        const position = await new Promise<GeolocationPosition>((resolve, reject) => {
          navigator.geolocation.getCurrentPosition(resolve, reject, {
            enableHighAccuracy: false, maximumAge: 300000, timeout: 15000,
          });
        });
        await api("/api/profile/location-sharing", {
          method: "POST",
          body: JSON.stringify({
            enabled: true,
            latitude: Math.round(position.coords.latitude * 10) / 10,
            longitude: Math.round(position.coords.longitude * 10) / 10,
          }),
        });
        await revokeLegacyLocationShare().catch(() => undefined);
        setLocationEnabled(true);
      }
      const updated = await api<StudentIntelligence>("/api/profile");
      onProfileUpdated(updated);
      setSuccess(locationEnabled ? t("Location sharing has been turned off.") : t("Location sharing has been turned on."));
    } catch (reason) {
      const geoCode = typeof reason === "object" && reason !== null && "code" in reason
        ? Number((reason as { code: number }).code)
        : 0;
      const message = geoCode === 1
        ? "Location access is blocked in your browser settings. Nothing was shared."
        : geoCode === 2 || geoCode === 3
          ? "Your approximate location is unavailable right now."
          : reason instanceof Error ? reason.message : "Location settings could not be updated.";
      setError(t(message));
    } finally {
      setLocationBusy(false);
    }
  }

  return <section className="oi-settings-page">
    <div className="oi-section-heading"><div><span className="oi-eyebrow">{t("ACCOUNT PREFERENCES")}</span><h2>{t("Profile settings")}</h2><p>{t("Manage your profile details, Player Card and privacy preferences.")}</p></div></div>

    <form className="oi-panel oi-settings-panel" onSubmit={saveProfile}>
      <div className="oi-panel-heading"><div><span className="oi-eyebrow">{t("PROFILE IDENTITY")}</span><h2>{t("Your profile")}</h2></div></div>
      <div className="oi-avatar-editor">
        <div className="oi-profile-avatar-large"><img src={avatarData || "/default-avatar.svg"} alt={t("Profile photo")} /></div>
        <div className="oi-avatar-actions">
          <strong>{t("Profile photo")}</strong>
          <p>{t("A square image works best. It will be cropped to a circle on your Player Card.")}</p>
          <div className="oi-avatar-buttons">
            <label htmlFor={avatarInputId} className="oi-secondary-cta">{t("Choose photo")}</label>
            <input id={avatarInputId} type="file" accept="image/png,image/jpeg,image/webp" onChange={(event) => { void selectAvatar(event.target.files?.[0]); event.target.value = ""; }} />
            {avatarData && <button type="button" className="oi-text-button" onClick={() => { setAvatarData(null); setAvatarChanged(true); }}>{t("Remove photo")}</button>}
          </div>
          <small>{t("PNG, JPEG or WebP · up to 256 KB after compression")}</small>
        </div>
      </div>
      <div className="oi-settings-form-grid">
        <label>{t("Display name")}<input value={displayName} onChange={(event) => setDisplayName(event.target.value)} minLength={2} maxLength={48} required /></label>
        <label>{t("Email address")}<input value={profile.email || ""} readOnly disabled /><small>{t("Email changes are not available in profile settings.")}</small></label>
        <label className="oi-settings-full">{t("About me")}<textarea value={bio} onChange={(event) => setBio(event.target.value)} rows={3} maxLength={180} placeholder={t("Write a short introduction…")} /><small>{bio.length}/180</small></label>
      </div>
      <label className="oi-settings-checkbox"><input type="checkbox" checked={showSolved} onChange={(event) => setShowSolved(event.target.checked)} /><span><b>{t("Show solved count on Player Card")}</b><small>{t("Turn this off to hide the solved total from your card and its image export.")}</small></span></label>
      {error && <div className="oi-inline-error" role="alert">{error}</div>}
      {success && <div className="oi-settings-success" role="status">{success}</div>}
      <div className="oi-settings-save-row"><span>{t("Your profile is private. Other students cannot view it.")}</span><button type="submit" className="oi-primary-cta compact" disabled={saving}>{saving ? t("Saving…") : t("Save changes")}</button></div>
    </form>

    <article className="oi-panel oi-settings-panel oi-location-settings-panel">
      <div className="oi-panel-heading"><div><span className="oi-eyebrow">{t("PRIVACY")}</span><h2>{t("Location sharing")}</h2></div><span className={"oi-settings-status" + (locationEnabled ? " is-enabled" : "")}>{locationEnabled ? t("Enabled") : t("Disabled")}</span></div>
      <p>{t("Share only an approximate area with the site administrator. Your coordinates are rounded on this device to an area of roughly 10 km and are removed automatically after 30 days. This is not live tracking.")}</p>
      <div className="oi-location-settings-row"><div><b>{t("Share my approximate area")}</b><small>{t("You can turn this off at any time. Turning it off removes your saved location.")}</small></div><button type="button" className={"oi-settings-toggle" + (locationEnabled ? " is-on" : "")} role="switch" aria-checked={locationEnabled} onClick={() => void toggleLocationSharing()} disabled={locationBusy}><span />{locationBusy ? t("Updating…") : locationEnabled ? t("Turn off") : t("Turn on")}</button></div>
      <div className="oi-settings-privacy-note">{t("Browser permission and account sharing are separate. You must approve access in your browser when enabling location sharing. You can also revoke browser permission in your browser’s site settings.")}</div>
    </article>
  </section>;
}

function ProblemDialog({ problem, onClose, onRecorded }: {
  problem: Problem; onClose: () => void; onRecorded: (profile: StudentIntelligence) => void;
}) {
  const { t } = useLanguage();
  const [busy,setBusy]=useState(false); const [error,setError]=useState(""); const [showAnswer,setShowAnswer]=useState(false);
  async function record(result:"solved"|"attempted") {
    setBusy(true);setError("");
    try {
      const payload=await api<{profile:StudentIntelligence}>("/api/attempts",{method:"POST",body:JSON.stringify({problem_id:problem.problem_id,result})});
      onRecorded(payload.profile);
    } catch(reason) {setError(reason instanceof Error?reason.message:t("Could not save this attempt."));}
    finally {setBusy(false);}
  }
  return <div className="oi-dialog-backdrop" role="presentation" onMouseDown={e=>{if(e.target===e.currentTarget)onClose();}}>
    <section className="oi-problem-dialog-new" role="dialog" aria-modal="true" aria-labelledby="oi-dialog-title">
      <header><div><span className="oi-eyebrow">{t("PROBLEM")} · {problem.problem_id}</span><h2 id="oi-dialog-title">{problem.title}</h2><p>{[problem.competition,problem.country,problem.domain].filter(Boolean).join(" · ")}</p></div><button type="button" onClick={onClose} aria-label={t("Close")}>×</button></header>
      <div className="oi-dialog-tags"><span>{t(problem.domain)}</span><span>{t(problem.problem_type)}</span><span>{t("Difficulty estimate")} {Math.round(problem.difficulty_score)}</span></div>
      {problem.translation_status==="pending" && <div className="oi-translation-notice"><strong>{t("English translation pending")}</strong><span>{t("This item is displayed in its source language ({language}). Run the translation step in the setup guide to create an English display text.".replace("{language}", problem.display_language))}</span></div>}
      {problem.is_machine_translated && <div className="oi-translation-notice"><strong>{t("Machine translation · review recommended")}</strong><span>{t("Mathematical wording should be checked against the original source.")}</span></div>}
      <div className="oi-problem-statement"><ProblemText text={problem.problem_text || t("The source does not provide a text statement for this record.")}/></div>
      {problem.images.length>0 && <div className="oi-problem-images">{problem.images.map(src=><img src={src} alt={t("Problem figure")} key={src} loading="lazy" decoding="async"/>)}</div>}
      {problem.final_answer && <div className="oi-answer-area"><button className="oi-secondary-cta" type="button" onClick={()=>setShowAnswer(v=>!v)}>{showAnswer?t("Hide extracted answer"):t("Reveal extracted answer")}</button>{showAnswer&&<p>{problem.final_answer}</p>}</div>}
      <footer><div className="oi-source-meta"><span>{t("SOURCE")}</span><strong>{problem.source||"MathNet"}</strong><small>{problem.booklet_source||problem.source_booklet||t("Dataset source")}</small></div>
        <div className="oi-record-actions">{error&&<span className="oi-inline-error">{error}</span>}{problem.last_result?<span className="oi-recorded-label">{t("Recorded: ")}{t(problem.last_result === "solved" ? "Solved" : "Attempted")}</span>:<><button type="button" className="oi-secondary-cta" disabled={busy} onClick={()=>record("attempted")}>{t("Attempted")}</button><button type="button" className="oi-primary-cta compact" disabled={busy} onClick={()=>record("solved")}>{busy?t("Saving…"):t("Solved ✓")}</button></>}</div></footer>
    </section>
  </div>;
}

const COMPETITION_SEARCH_NAMES: Record<string, { fullName: string; aliases?: string[] }> = {
  "IMO": { fullName: "International Mathematical Olympiad", aliases: ["International Math Olympiad"] },
  "IMO TST": { fullName: "International Mathematical Olympiad Team Selection Test", aliases: ["IMO Team Selection Test"] },
  "HMMT": { fullName: "Harvard-MIT Mathematics Tournament" },
  "USAJMO": { fullName: "United States of America Junior Mathematical Olympiad" },
  "USAMO": { fullName: "United States of America Mathematical Olympiad" },
  "AMC 8": { fullName: "American Mathematics Competition 8", aliases: ["American Mathematics Competitions 8"] },
  "AMC 10": { fullName: "American Mathematics Competition 10", aliases: ["American Mathematics Competitions 10"] },
  "AMC 12": { fullName: "American Mathematics Competition 12", aliases: ["American Mathematics Competitions 12"] },
  "AIME": { fullName: "American Invitational Mathematics Examination" },
  "JBMO": { fullName: "Junior Balkan Mathematical Olympiad" },
  "EGMO": { fullName: "European Girls' Mathematical Olympiad" },
  "APMO": { fullName: "Asia Pacific Mathematical Olympiad" },
  "RMM": { fullName: "Romanian Master of Mathematics" },
  "PUMaC": { fullName: "Princeton University Mathematics Competition" },
  "ARML": { fullName: "American Regions Mathematics League" },
  "Putnam": { fullName: "William Lowell Putnam Mathematical Competition" },
  "Balkan MO": { fullName: "Balkan Mathematical Olympiad" },
};

function normalizeCompetitionSearch(value: string) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
}

function competitionMatchesSearch(competition: string, query: string) {
  const details = COMPETITION_SEARCH_NAMES[competition];
  const candidates = [
    competition,
    details?.fullName || "",
    ...(details?.aliases || []),
  ];
  return candidates.some((candidate) => normalizeCompetitionSearch(candidate).startsWith(query));
}

function competitionDisplayName(competition: string) {
  const fullName = COMPETITION_SEARCH_NAMES[competition]?.fullName;
  return fullName ? `${fullName} (${competition})` : competition;
}

function PracticeBank({ onProfileUpdated }: { onProfileUpdated:(profile:StudentIntelligence)=>void }) {
  const { t } = useLanguage();
  const [items,setItems]=useState<Problem[]>([]);
  const [query,setQuery]=useState("");
  const [domain,setDomain]=useState("");
  const [ratingRanges,setRatingRanges]=useState<string[]>([]);
  const [competitions,setCompetitions]=useState<string[]>([]);
  const [availableCompetitions,setAvailableCompetitions]=useState<string[]>([]);
  const [competitionSearchOpen,setCompetitionSearchOpen]=useState(false);
  const [competitionSearch,setCompetitionSearch]=useState("");
  const [pageIndex,setPageIndex]=useState(0);
  const [total,setTotal]=useState(0);
  const [selected,setSelected]=useState<Problem|null>(null);
  const [loading,setLoading]=useState(false);
  const [error,setError]=useState("");
  const pageSize=24;
  const ratingOptions=Array.from({length:10},(_,index)=>({value:`${index*10}-${(index+1)*10}`,label:`${index*10}–${(index+1)*10}`}));
  const domains=["","Algebra","Geometry","Number Theory","Discrete","Combinatorics","Calculus"];

  useEffect(() => {
    let cancelled = false;
    const timer = window.setTimeout(() => {
      setLoading(true);
      setError("");
      const params = new URLSearchParams({
        search: query,
        domain,
        offset: String(pageIndex*pageSize),
        limit: String(pageSize),
        unseen: "1",
      });
      ratingRanges.forEach((range)=>params.append("rating_range",range));
      competitions.forEach((competition)=>params.append("competition",competition));
      api<ProblemsResponse>("/api/problems?"+params.toString())
        .then((result) => {
          if (cancelled) return;
          setItems(result.problems);
          setTotal(result.total);
          setAvailableCompetitions(result.competitions || []);
        })
        .catch((reason: unknown) => {
          if (!cancelled) setError(reason instanceof Error ? reason.message : "Could not load problems.");
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    },180);
    return () => {
      cancelled=true;
      window.clearTimeout(timer);
    };
  },[query,domain,ratingRanges,competitions,pageIndex]);

  function toggleValue(value:string, values:string[], setter:(next:string[])=>void) {
    setter(values.includes(value)?values.filter(item=>item!==value):[...values,value]);
    setPageIndex(0);
  }
  function record(profile:StudentIntelligence) {
    onProfileUpdated(profile);
    setItems(current=>current.filter(problem=>problem.problem_id!==selected?.problem_id));
    setTotal(value=>Math.max(0,value-1));
    setSelected(null);
  }
  const pageCount=Math.max(1,Math.ceil(total/pageSize));
  const activeFilterCount=ratingRanges.length+competitions.length+(domain?1:0);
  const normalizedCompetitionQuery=normalizeCompetitionSearch(competitionSearch);
  const filteredCompetitions=normalizedCompetitionQuery.length>=2
    ?availableCompetitions.filter(competition=>competitionMatchesSearch(competition,normalizedCompetitionQuery))
    :[];
  const hasSearchFilters=Boolean(query.trim()||domain||ratingRanges.length||competitions.length);

  return <section className="oi-practice-page">
    <div className="oi-section-heading">
      <div><span className="oi-eyebrow">{t("PERSONALIZED PROBLEM BANK")}</span><h2>{t("Find your next challenge.")}</h2><p>{t("Each account gets its own practice order and its own rating history.")}</p></div>
      <div className="oi-problem-count"><strong>{total.toLocaleString()}</strong><span>{t("unseen matches")}</span></div>
    </div>
    <div className="oi-bank-controls">
      <label className="oi-bank-search"><span>⌕</span><input value={query} onChange={event=>{setQuery(event.target.value);setPageIndex(0);}} placeholder={t("Search a competition, topic, or statement…")} aria-label={t("Search problems")}/></label>
      <select value={domain} onChange={event=>{setDomain(event.target.value);setPageIndex(0);}} aria-label={t("Filter by domain")}>{domains.map(value=><option value={value} key={value}>{value?t(value):t("All domains")}</option>)}</select>
    </div>

    <div className="oi-bank-filter-panel">
      <div className="oi-bank-filter-heading">
        <div><strong>{t("Filter problems")}</strong><span>{activeFilterCount ? `${activeFilterCount} ${t("filters active")}` : t("Combine any filters")}</span></div>
        {activeFilterCount>0&&<button type="button" onClick={()=>{setRatingRanges([]);setCompetitions([]);setDomain("");setPageIndex(0);}}>{t("Clear all")}</button>}
      </div>
      <div className="oi-bank-filter-group">
        <span className="oi-bank-filter-label">{t("Difficulty rating")}</span>
        <div className="oi-bank-filter-options">
          {ratingOptions.map(option=><label key={option.value} className={"oi-filter-chip"+(ratingRanges.includes(option.value)?" is-active":"")}>
            <input type="checkbox" checked={ratingRanges.includes(option.value)} onChange={()=>toggleValue(option.value,ratingRanges,setRatingRanges)}/>
            <span>{option.label}</span>
          </label>)}
        </div>
      </div>
      <div className="oi-bank-filter-group">
        <div className="oi-bank-competition-heading">
          <span className="oi-bank-filter-label">{t("Olympiad / competition")}</span>
          {availableCompetitions.length>0&&<button
            type="button"
            className="oi-bank-competition-search-toggle"
            aria-label={t("Search competitions")}
            aria-expanded={competitionSearchOpen}
            onClick={()=>{setCompetitionSearchOpen(open=>!open);setCompetitionSearch("");}}
          ><span className="oi-search-icon" aria-hidden="true"/></button>}
        </div>
        {availableCompetitions.length===0
          ?<span className="oi-bank-filter-hint">{t("Competition filters will appear when available.")}</span>
          :competitionSearchOpen&&<div className="oi-bank-competition-search">
            <input
              type="search"
              value={competitionSearch}
              onChange={event=>setCompetitionSearch(event.target.value)}
              placeholder={t("Search by full name or abbreviation…")}
              aria-label={t("Search competitions")}
              autoComplete="off"
            />
            {normalizedCompetitionQuery.length<2
              ?<span className="oi-bank-filter-hint">{t("Type at least 2 characters.")}</span>
              :filteredCompetitions.length===0
                ?<span className="oi-bank-filter-hint">{t("No competitions found.")}</span>
                :<div className="oi-bank-filter-options oi-contest-options">
                  {filteredCompetitions.map(competition=><label key={competition} className={"oi-filter-chip"+(competitions.includes(competition)?" is-active":"")}>
                    <input type="checkbox" checked={competitions.includes(competition)} onChange={()=>toggleValue(competition,competitions,setCompetitions)}/>
                    <span>{competitionDisplayName(competition)}</span>
                  </label>)}
                </div>}
          </div>}
      </div>
      <p className="oi-bank-filter-hint">{t("Selected difficulty ranges and competitions are combined. Multiple choices within each group are included.")}</p>
    </div>

    {error&&<div className="oi-inline-error">{t(error)}</div>}
    {!loading&&items.length===0&&<div className="oi-empty-bank"><span>∑</span><strong>{total===0&&hasSearchFilters?t("No questions match these filters."):total===0?t("No unseen problems match yet."):t("No problems found.")}</strong><p>{t("Try another search or remove a filter. Your recorded problems remain in your profile history.")}</p></div>}
    <div className="oi-bank-grid">{items.map((problem,index)=><article key={problem.problem_id} className="oi-bank-card">
      <div className="oi-bank-card-top"><span>{t(problem.domain)}</span><b>{Math.round(problem.difficulty_score)}</b></div>
      <div className="oi-bank-index">{t("PROBLEM")} {String(pageIndex*pageSize+index+1).padStart(3,"0")}</div>
      <h3>{problem.title}</h3><p>{[problem.competition,problem.country].filter(Boolean).join(" · ")||t("MathNet problem")}</p>
      <div className="oi-bank-card-bottom"><span className={problem.translation_status==="pending"?"is-pending":""}>{problem.translation_status==="pending"?t("Translate · ")+(problem.language||t("unknown")):problem.is_machine_translated?t("Translated · review"):t("English")}</span><button type="button" onClick={()=>setSelected(problem)}>{t("Open problem")} <span>↗</span></button></div>
    </article>)}</div>
    <div className="oi-bank-pagination">
      <button type="button" disabled={pageIndex===0||loading} onClick={()=>setPageIndex(value=>Math.max(0,value-1))}>{t("Previous")}</button>
      <span>{t("Page")} {pageIndex+1} {t("of")} {pageCount} · {total.toLocaleString()} {t("problems")}</span>
      <button type="button" disabled={(pageIndex+1)*pageSize>=total||loading} onClick={()=>setPageIndex(value=>value+1)}>{t("Next")}</button>
    </div>
    {selected&&<ProblemDialog problem={selected} onClose={()=>setSelected(null)} onRecorded={record}/>}
  </section>;
}

export default function AuthApp({ initialMode = "signup", initialSession = null, resetToken, onExit }: { initialMode?: "login" | "signup" | "reset"; initialSession?: User | null; resetToken?: string; onExit?: () => void }) {
  const { t } = useLanguage();
  const [user,setUser]=useState<User|null>(initialSession);const [profile,setProfile]=useState<StudentIntelligence|null>(null);
  const [tab,setTab]=useState<Tab>(() => {
    const requested = new URLSearchParams(window.location.search).get("tab");
    return requested === "home" || requested === "overview" || requested === "training" || requested === "roadmap" || requested === "practice" || requested === "sets" || requested === "community" || requested === "notebooks" || requested === "moderation" || requested === "profile" || requested === "card" || requested === "settings"
      ? requested
      : "home";
  });
  const [error,setError]=useState("");
  const [accountMenuOpen,setAccountMenuOpen]=useState(false);
  const accountMenuRef=useRef<HTMLDivElement|null>(null);

  useEffect(() => {
    const url = new URL(window.location.href);
    if (tab === "home") url.searchParams.delete("tab");
    else url.searchParams.set("tab", tab);
    const nextUrl = url.pathname + url.search + url.hash;
    const state = window.history.state && typeof window.history.state === "object" ? window.history.state : {};
    if (state.oiTab === tab || typeof state.oiTab !== "string") {
      window.history.replaceState({ ...state, oiTab: tab }, "", nextUrl);
    } else {
      window.history.pushState({ ...state, oiTab: tab }, "", nextUrl);
    }
  }, [tab]);

  useEffect(() => {
    if (!accountMenuOpen) return;
    const onPointerDown = (event: PointerEvent) => {
      if (event.target instanceof Node && !accountMenuRef.current?.contains(event.target)) {
        setAccountMenuOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setAccountMenuOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [accountMenuOpen]);

  useEffect(() => {
    const validTabs: Tab[] = ["home", "overview", "training", "roadmap", "practice", "sets", "community", "notebooks", "moderation", "profile", "card", "settings"];
    const onPopState = () => {
      const requested = new URLSearchParams(window.location.search).get("tab") || "home";
      setTab(validTabs.includes(requested as Tab) ? requested as Tab : "home");
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  const refreshProfile=useCallback(async()=>{const result=await api<StudentIntelligence>("/api/profile");setProfile(result);return result;},[]);
  useEffect(() => {
    if (!initialSession) return;
    let active = true;
    api<StudentIntelligence>("/api/profile")
      .then((loaded) => {
        if (active) setProfile(loaded);
      })
      .catch((reason) => {
        if (active) setError(reason instanceof Error ? reason.message : "Profile unavailable.");
      });
    return () => {
      active = false;
    };
  }, [initialSession]);
  async function logout(){try{await api("/api/auth/logout",{method:"POST",body:JSON.stringify({})});}catch{/* clear local view */}setUser(null);setProfile(null);setTab("home");onExit?.();}
  function authenticated(next:User){setUser(next);void refreshProfile().catch(reason=>setError(reason instanceof Error?reason.message:"Profile unavailable."));}
  
  if(!user)return <AuthScreen onAuthenticated={authenticated} initialMode={initialMode} resetToken={resetToken} onExit={onExit}/>;
  return <main className="oi-platform">
    <header className="oi-platform-header">
      <a className="oi-platform-brand" href="#" onClick={e=>{e.preventDefault();setTab("home");}}><img src="/favicon.svg" alt="" /><strong>OLYMPIAD <i>INTELLIGENCE</i></strong></a>
      <nav className="oi-platform-nav" aria-label={t("Workspace")}>
        <button className={tab==="home"?"active":""} onClick={()=>setTab("home")} type="button">{t("Home")}</button>
        <button className={tab==="overview"?"active":""} onClick={()=>setTab("overview")} type="button">{t("Overview")}</button>
        <button className={tab==="practice"?"active":""} onClick={()=>setTab("practice")} type="button">{t("Problem bank")}</button>
        <button className={tab==="training"?"active":""} onClick={()=>setTab("training")} type="button">{t("Training")}</button>
      </nav>
      <div className="oi-platform-user">
        <div className={`oi-account-menu${accountMenuOpen ? " is-open" : ""}`} ref={accountMenuRef}>
          <button type="button" className="oi-user-avatar-button" onClick={()=>setAccountMenuOpen(open=>!open)} aria-label={t("Open account menu")} aria-haspopup="menu" aria-expanded={accountMenuOpen}>
            <img src={profile?.avatar_data || "/default-avatar.svg"} alt="" />
          </button>
          <div className="oi-account-dropdown" role="menu" aria-label={t("Account menu")}>
            <button type="button" role="menuitem" onClick={()=>{setAccountMenuOpen(false);setTab("profile");}}>{t("Account")}</button>
            <button type="button" role="menuitem" onClick={()=>{setAccountMenuOpen(false);setTab("settings");}}>{t("Settings")}</button>
          </div>
        </div>
        <div><strong>{user.display_name}</strong><small>{t("PERSONAL PROFILE")}</small></div>
        <LanguageSwitcher closeDelayMs={350} />
        <button type="button" onClick={logout}>{t("Log out ↗")}</button>
      </div>
    </header>
    <div className="oi-platform-content">
      {tab==="home"&&<HomePage onOverview={()=>setTab("overview")} onProblemBank={()=>setTab("practice")}/>}
      {tab==="overview"&&profile&&<AdvancedOverview profile={profile} onProblemBank={()=>setTab("practice")}/>}
      {tab==="training"&&<FeatureHub onOpen={(target)=>setTab(target as Tab)} onOpenHomeSection={(sectionId)=>{setTab("home");window.setTimeout(()=>document.getElementById(sectionId)?.scrollIntoView({behavior:"smooth",block:"start"}),80);}}/>}
      {tab==="roadmap"&&<TrainingRoadmap onProblemBank={()=>setTab("practice")}/>}
      {tab==="practice"&&<PracticeBank onProfileUpdated={setProfile}/>}
      {tab==="sets"&&<CustomProblemSetsPage/>}
      {tab==="community"&&<CommunityCollectionsPage onOpenMySets={()=>setTab("sets")}/>}
      {tab==="notebooks"&&<SolutionNotebookPage/>}
      {tab==="moderation"&&<ModerationCenter/>}
      {tab==="profile"&&profile&&<ProfilePage profile={profile} onSettings={()=>setTab("settings")} onCard={()=>setTab("card")}/>}
      {tab==="card"&&profile&&<PlayerCard profile={profile} onDownload={()=>downloadCard(profile)}/>}
      {tab==="settings"&&profile&&<ProfileSettings profile={profile} onProfileUpdated={(updated)=>{setProfile(updated);setUser(current=>current?{...current,display_name:updated.student_name}:current);}}/>}
      <LocationShareCard managed />
      {error&&<div className="oi-inline-error">{t(error)}</div>}
    </div>
    <footer className="oi-platform-footer"><strong>OLYMPIAD INTELLIGENCE</strong><span>{t("Personal practice · Mathematical thinking · Progress over time")}</span><span>{user.email}</span></footer>
  </main>;
}
