import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { VisitorMap } from "./VisitorLocation";

type AdminUser = {
  id: number;
  email: string;
  display_name: string;
  is_admin: boolean;
};
type AdminTab = "overview" | "visitors" | "dataset";
type DomainStat = { domain: string; count: number };
type Overview = {
  generated_at: string;
  metrics: {
    total_users: number;
    verified_users: number;
    signups_last_7_days: number;
    total_problems: number;
    pending_translations: number;
    recorded_attempts: number;
    shared_locations: number;
  };
  domains: DomainStat[];
  system: { api: string; database: string };
};

async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(path, {
    credentials: "same-origin",
    cache: "no-store",
    ...init,
    headers: {
      ...(init.body ? { "Content-Type": "application/json" } : {}),
      ...init.headers,
    },
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(payload.error || "Request failed (" + response.status + ")");
  }
  return payload as T;
}

function readTab(): AdminTab {
  const value = new URLSearchParams(window.location.search).get("tab");
  return value === "visitors" || value === "dataset" ? value : "overview";
}

function MetricCard({ label, value, detail, icon }: {
  label: string;
  value: number | string;
  detail: string;
  icon: string;
}) {
  return (
    <article className="oi-admin-metric">
      <div className="oi-admin-metric-top">
        <span>{label}</span>
        <b aria-hidden="true">{icon}</b>
      </div>
      <strong>{typeof value === "number" ? value.toLocaleString() : value}</strong>
      <p>{detail}</p>
    </article>
  );
}

export default function AdminApp() {
  const [phase, setPhase] = useState<"checking" | "signed-out" | "forbidden" | "ready">("checking");
  const [user, setUser] = useState<AdminUser | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loginBusy, setLoginBusy] = useState(false);
  const [loginError, setLoginError] = useState("");
  const [overview, setOverview] = useState<Overview | null>(null);
  const [overviewError, setOverviewError] = useState("");
  const [overviewBusy, setOverviewBusy] = useState(false);
  const [tab, setTab] = useState<AdminTab>(readTab);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  useEffect(() => {
    let active = true;
    api<AdminUser>("/api/me")
      .then((session) => {
        if (!active) return;
        if (!session.is_admin) {
          setPhase("forbidden");
          return;
        }
        setUser(session);
        setPhase("ready");
      })
      .catch(() => {
        if (active) setPhase("signed-out");
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const url = new URL(window.location.href);
    if (tab === "overview") url.searchParams.delete("tab");
    else url.searchParams.set("tab", tab);
    window.history.replaceState({}, "", url.pathname + url.search + url.hash);
  }, [tab]);

  const loadOverview = useCallback(async () => {
    setOverviewBusy(true);
    setOverviewError("");
    try {
      const result = await api<Overview>("/api/admin/overview");
      setOverview(result);
    } catch (reason) {
      setOverviewError(reason instanceof Error ? reason.message : "Dashboard data could not be loaded.");
    } finally {
      setOverviewBusy(false);
    }
  }, []);

  useEffect(() => {
    if (phase === "ready" && (tab === "overview" || tab === "dataset")) {
      void loadOverview();
    }
  }, [phase, tab, loadOverview]);

  async function submitLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loginBusy) return;
    setLoginBusy(true);
    setLoginError("");
    try {
      await api<{ user: AdminUser }>("/api/auth/login", {
        method: "POST",
        body: JSON.stringify({ email: email.trim(), password }),
      });
      const session = await api<AdminUser>("/api/me");
      if (!session.is_admin) {
        await api("/api/auth/logout", { method: "POST", body: JSON.stringify({}) }).catch(() => undefined);
        setPhase("forbidden");
        setLoginError("This account is not on the administrator allowlist.");
        setPassword("");
        return;
      }
      setUser(session);
      setPassword("");
      setPhase("ready");
    } catch (reason) {
      setLoginError(reason instanceof Error ? reason.message : "Sign-in could not be completed.");
    } finally {
      setLoginBusy(false);
    }
  }

  async function logout() {
    try {
      await api("/api/auth/logout", { method: "POST", body: JSON.stringify({}) });
    } catch {
      // The session may already have expired.
    }
    setUser(null);
    setPhase("signed-out");
    setTab("overview");
  }

  const domains = useMemo(() => overview?.domains ?? [], [overview]);

  if (phase === "checking") {
    return <main className="oi-admin-loading"><span className="oi-admin-mark">OI</span><p>Restoring administrator session…</p></main>;
  }

  if (phase !== "ready" || !user) {
    return (
      <main className="oi-admin-auth-shell">
        <section className="oi-admin-login-card">
          <div className="oi-admin-mark">OI</div>
          <span className="oi-admin-kicker">OLYMPIAD INTELLIGENCE · PRIVATE</span>
          <h1>Administrator access</h1>
          <p className="oi-admin-login-copy">
            Sign in with the account explicitly authorized for the administrator console.
          </p>
          {phase === "forbidden" && (
            <div className="oi-admin-alert">
              This account is not authorized to use the administrator console. Sign out and use the designated administrator account.
            </div>
          )}
          <form onSubmit={submitLogin} className="oi-admin-login-form">
            <label htmlFor="admin-email">Email address</label>
            <input id="admin-email" type="email" autoComplete="username" value={email} onChange={(event) => setEmail(event.target.value)} required />
            <label htmlFor="admin-password">Password</label>
            <input id="admin-password" type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} required />
            {loginError && <p className="oi-admin-error" role="alert">{loginError}</p>}
            <button type="submit" disabled={loginBusy}>{loginBusy ? "Signing in…" : "Sign in securely"}</button>
          </form>
          <a className="oi-admin-back-link" href="https://olympiad-intelligence.vercel.app/en">← Back to Olympiad Intelligence</a>
        </section>
      </main>
    );
  }

  return (
    <main className="oi-admin-shell">
      <aside className={"oi-admin-sidebar" + (mobileNavOpen ? " is-open" : "")}>
        <a className="oi-admin-brand" href="/en" aria-label="Admin overview">
          <span className="oi-admin-brand-mark">OI</span>
          <span><strong>OLYMPIAD</strong><small>INTELLIGENCE / ADMIN</small></span>
        </a>
        <div className="oi-admin-sidebar-label">ADMINISTRATION</div>
        <nav className="oi-admin-nav" aria-label="Administrator navigation">
          <button className={tab === "overview" ? "active" : ""} onClick={() => { setTab("overview"); setMobileNavOpen(false); }}>Overview</button>
          <button className={tab === "visitors" ? "active" : ""} onClick={() => { setTab("visitors"); setMobileNavOpen(false); }}>Visitor map</button>
          <button className={tab === "dataset" ? "active" : ""} onClick={() => { setTab("dataset"); setMobileNavOpen(false); }}>Dataset health</button>
        </nav>
        <div className="oi-admin-sidebar-foot">
          <span>RESTRICTED CONSOLE</span>
          <small>Access is checked by the API on every request.</small>
        </div>
      </aside>

      <section className="oi-admin-main">
        <header className="oi-admin-topbar">
          <button type="button" className="oi-admin-mobile-toggle" onClick={() => setMobileNavOpen((open) => !open)} aria-label="Toggle navigation">☰</button>
          <div><span className="oi-admin-kicker">ADMIN CONTROL CENTER</span><strong>{tab === "visitors" ? "Visitor intelligence" : tab === "dataset" ? "Dataset health" : "Overview"}</strong></div>
          <div className="oi-admin-account">
            <span><b>{user.display_name}</b><small>{user.email}</small></span>
            <button type="button" onClick={logout}>Log out</button>
          </div>
        </header>

        <div className="oi-admin-content">
          {tab === "overview" && (
            <section>
              <div className="oi-admin-page-heading">
                <div><span className="oi-admin-kicker">PLATFORM SNAPSHOT</span><h1>Good to see you.</h1><p>Operational signals for the Olympiad Intelligence platform.</p></div>
                <button type="button" className="oi-admin-refresh" onClick={() => void loadOverview()} disabled={overviewBusy}>{overviewBusy ? "Refreshing…" : "↻ Refresh data"}</button>
              </div>
              {overviewError && <div className="oi-admin-alert" role="alert">{overviewError}</div>}
              <div className="oi-admin-metrics-grid">
                <MetricCard label="TOTAL ACCOUNTS" value={overview?.metrics.total_users ?? "—"} detail={`${overview?.metrics.verified_users ?? 0} verified accounts`} icon="◎" />
                <MetricCard label="NEW THIS WEEK" value={overview?.metrics.signups_last_7_days ?? "—"} detail="Sign-ups in the last 7 days" icon="↗" />
                <MetricCard label="PROBLEMS IN BANK" value={overview?.metrics.total_problems ?? "—"} detail={`${overview?.metrics.pending_translations ?? 0} awaiting translation`} icon="∑" />
                <MetricCard label="RECORDED ATTEMPTS" value={overview?.metrics.recorded_attempts ?? "—"} detail="Student practice records" icon="⌁" />
                <MetricCard label="SHARED AREAS" value={overview?.metrics.shared_locations ?? "—"} detail="Voluntary approximate locations" icon="⌖" />
              </div>
              <div className="oi-admin-overview-grid">
                <article className="oi-admin-panel">
                  <div className="oi-admin-panel-heading"><div><span className="oi-admin-kicker">SERVICE STATUS</span><h2>Platform health</h2></div><span className="oi-admin-status-dot">OPERATIONAL</span></div>
                  <div className="oi-admin-health-row"><span>Backend API</span><b><i />{overview?.system.api ?? "Checking"}</b></div>
                  <div className="oi-admin-health-row"><span>Database connection</span><b><i />{overview?.system.database ?? "Checking"}</b></div>
                  <div className="oi-admin-health-row"><span>Admin authorization</span><b><i />Verified for this session</b></div>
                  <p className="oi-admin-panel-foot">Updated {overview ? new Date(overview.generated_at).toLocaleString() : "—"}</p>
                </article>
                <article className="oi-admin-panel oi-admin-quick-panel">
                  <span className="oi-admin-kicker">QUICK ACTION</span>
                  <h2>Visitor map</h2>
                  <p>Review approximate areas shared voluntarily by visitors. No exact GPS points or continuous tracking.</p>
                  <button type="button" onClick={() => setTab("visitors")}>Open visitor map ↗</button>
                </article>
              </div>
            </section>
          )}

          {tab === "visitors" && <VisitorMap />}

          {tab === "dataset" && (
            <section>
              <div className="oi-admin-page-heading">
                <div><span className="oi-admin-kicker">CONTENT OPERATIONS</span><h1>Dataset health</h1><p>High-level dataset counts without exposing student records.</p></div>
                <button type="button" className="oi-admin-refresh" onClick={() => void loadOverview()} disabled={overviewBusy}>{overviewBusy ? "Refreshing…" : "↻ Refresh data"}</button>
              </div>
              <div className="oi-admin-metrics-grid oi-admin-metrics-grid-small">
                <MetricCard label="TOTAL PROBLEMS" value={overview?.metrics.total_problems ?? "—"} detail="Across all domains" icon="∑" />
                <MetricCard label="PENDING TRANSLATIONS" value={overview?.metrics.pending_translations ?? "—"} detail="Awaiting translation" icon="文" />
                <MetricCard label="RECORDED ATTEMPTS" value={overview?.metrics.recorded_attempts ?? "—"} detail="Aggregate practice records" icon="⌁" />
              </div>
              <article className="oi-admin-panel oi-admin-domain-panel">
                <div className="oi-admin-panel-heading"><div><span className="oi-admin-kicker">PROBLEM DISTRIBUTION</span><h2>Domains represented</h2></div></div>
                {domains.length === 0 && <p className="oi-admin-empty">No dataset distribution is available yet.</p>}
                {domains.map((item) => {
                  const maximum = Math.max(...domains.map((entry) => entry.count), 1);
                  return <div className="oi-admin-domain-row" key={item.domain}><span>{item.domain}</span><div><i style={{ width: `${item.count / maximum * 100}%` }} /></div><b>{item.count.toLocaleString()}</b></div>;
                })}
              </article>
            </section>
          )}
        </div>
      </section>
    </main>
  );
}
