import { lazy, Suspense, useState } from "react";
import PublicLanding from "./PublicLanding";

type AuthMode = "login" | "signup";

// The private workspace (including its charts and mathematical rendering code)
// is downloaded only after a visitor chooses to authenticate.
const AuthApp = lazy(() => import("./AuthApp"));

export default function App() {
  const [authMode, setAuthMode] = useState<AuthMode | null>(null);

  if (authMode) {
    return (
      <Suspense
        fallback={
          <main className="oi-public-loading" role="status">
            <span className="oi-public-loading-mark">∑</span>
            <span>Opening your workspace…</span>
          </main>
        }
      >
        <AuthApp initialMode={authMode} onExit={() => setAuthMode(null)} />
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
