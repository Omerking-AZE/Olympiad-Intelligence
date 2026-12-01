import { useEffect, useRef, useState } from "react";
import "./VisitorLocation.css";

type SharedLocation = {
  id: number;
  latitude: number;
  longitude: number;
  shared_at: string;
};

type LocationsResponse = {
  locations: SharedLocation[];
  count: number;
  retention_days: number;
  precision: string;
};

type LeafletMap = {
  setView(center: [number, number], zoom: number): LeafletMap;
  fitBounds(bounds: [number, number][], options?: Record<string, number>): LeafletMap;
  remove(): void;
  invalidateSize(): void;
};

type LeafletLayer = {
  addTo(map: LeafletMap): LeafletLayer;
  bindPopup(content: string): LeafletLayer;
};

type LeafletApi = {
  map(element: HTMLElement, options?: Record<string, boolean | number>): LeafletMap;
  tileLayer(url: string, options: Record<string, string | number>): LeafletLayer;
  circleMarker(
    coordinates: [number, number],
    options: Record<string, string | number>,
  ): LeafletLayer;
};

declare global {
  interface Window {
    L?: LeafletApi;
  }
}

const SHARE_ID_KEY = "oi_approx_location_share_id";
const CONSENT_KEY = "oi_location_share_consent";
const DECLINED_VISITS_KEY = "oi_location_share_declined_visits";
const CONSENT_VERSION = "approx-location-v1";
const LEAFLET_CSS =
  "https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.css";
const LEAFLET_JS =
  "https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.js";

function readShareId(): string {
  try {
    return window.localStorage.getItem(SHARE_ID_KEY) || "";
  } catch {
    return "";
  }
}

// Shared consent helpers are imported by AuthApp; these exports are utilities, not components.
// eslint-disable-next-line react-refresh/only-export-components
export function hasLegacyLocationConsent(): boolean {
  try {
    return window.localStorage.getItem(CONSENT_KEY) === "yes" && Boolean(readShareId());
  } catch {
    return false;
  }
}

// eslint-disable-next-line react-refresh/only-export-components
export async function revokeLegacyLocationShare(): Promise<void> {
  const shareId = readShareId();
  if (shareId) {
    const response = await fetch("/api/visitor-locations/delete", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ share_id: shareId }),
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(payload.error || "The previous location share could not be removed.");
    }
  }
  try {
    window.localStorage.removeItem(SHARE_ID_KEY);
    window.localStorage.removeItem(CONSENT_KEY);
    window.localStorage.removeItem(DECLINED_VISITS_KEY);
  } catch {
    // Server-side deletion has succeeded; browser storage may still be unavailable.
  }
}

function shouldShowLocationPrompt(): boolean {
  try {
    const choice = window.localStorage.getItem(CONSENT_KEY);
    if (choice === "yes" || readShareId()) return false;
    if (choice !== "no") return true;

    const visits = Number(window.localStorage.getItem(DECLINED_VISITS_KEY) || "0") + 1;
    if (visits >= 3) {
      window.localStorage.setItem(DECLINED_VISITS_KEY, "0");
      return true;
    }

    window.localStorage.setItem(DECLINED_VISITS_KEY, String(visits));
    return false;
  } catch {
    return true;
  }
}

function createShareId(): string {
  if (typeof window.crypto.randomUUID === "function") {
    return window.crypto.randomUUID();
  }
  const bytes = new Uint8Array(16);
  window.crypto.getRandomValues(bytes);
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (value) => value.toString(16).padStart(2, "0"));
  return [
    hex.slice(0, 4).join(""),
    hex.slice(4, 6).join(""),
    hex.slice(6, 8).join(""),
    hex.slice(8, 10).join(""),
    hex.slice(10, 16).join(""),
  ].join("-");
}

async function loadLeaflet(): Promise<void> {
  if (window.L) return;

  if (!document.getElementById("oi-leaflet-css")) {
    const link = document.createElement("link");
    link.id = "oi-leaflet-css";
    link.rel = "stylesheet";
    link.href = LEAFLET_CSS;
    link.integrity = "sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY=";
    link.crossOrigin = "anonymous";
    document.head.appendChild(link);
  }

  await new Promise<void>((resolve, reject) => {
    const existing = document.getElementById("oi-leaflet-js") as HTMLScriptElement | null;
    if (existing) {
      existing.addEventListener("load", () => resolve(), { once: true });
      existing.addEventListener("error", () => reject(new Error("The map library could not be loaded.")), { once: true });
      return;
    }

    const script = document.createElement("script");
    script.id = "oi-leaflet-js";
    script.src = LEAFLET_JS;
    script.integrity = "sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo=";
    script.crossOrigin = "anonymous";
    script.onload = () => resolve();
    script.onerror = () => reject(new Error("The map library could not be loaded."));
    document.body.appendChild(script);
  });

  if (!window.L) throw new Error("The map library did not initialize.");
}

export function LocationShareCard({ managed = false }: { managed?: boolean }) {
  const [isOpen, setIsOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const checkedOnMount = useRef(false);

  useEffect(() => {
    if (managed) return;
    let active = true;
    void Promise.resolve().then(() => {
      if (!active || checkedOnMount.current) return;
      checkedOnMount.current = true;
      setIsOpen(shouldShowLocationPrompt());
    });
    return () => {
      active = false;
    };
  }, [managed]);

  function declineLocationShare() {
    try {
      window.localStorage.setItem(CONSENT_KEY, "no");
      window.localStorage.setItem(DECLINED_VISITS_KEY, "0");
    } catch {
      // The dialog can still be dismissed when browser storage is unavailable.
    }
    setIsOpen(false);
  }

  function shareApproximateLocation() {
    if (busy) return;
    setError("");

    if (!("geolocation" in navigator)) {
      setError("This browser does not support location sharing.");
      return;
    }

    setBusy(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        void (async () => {
          const existingId = readShareId();
          const id = existingId || createShareId();
          try {
            try {
              // Keep the removal token on this device before creating a server record.
              window.localStorage.setItem(SHARE_ID_KEY, id);
            } catch {
              throw new Error("Enable local storage in this browser so your location choice can be remembered.");
            }

            // Round in the browser before sending: exact GPS coordinates never leave the device.
            const latitude = Math.round(position.coords.latitude * 10) / 10;
            const longitude = Math.round(position.coords.longitude * 10) / 10;
            const response = await fetch("/api/visitor-locations", {
              method: "POST",
              credentials: "same-origin",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                share_id: id,
                latitude,
                longitude,
                consent_version: CONSENT_VERSION,
              }),
            });
            const payload = await response.json().catch(() => ({}));
            if (!response.ok) {
              throw new Error(payload.error || "Your location could not be saved.");
            }

            window.localStorage.setItem(CONSENT_KEY, "yes");
            window.localStorage.removeItem(DECLINED_VISITS_KEY);
            setIsOpen(false);
          } catch (reason) {
            if (!existingId) {
              try {
                window.localStorage.removeItem(SHARE_ID_KEY);
              } catch {
                // Leave the original error visible if storage is unavailable.
              }
            }
            setError(reason instanceof Error ? reason.message : "Your location could not be saved.");
          } finally {
            setBusy(false);
          }
        })();
      },
      (reason) => {
        setBusy(false);
        if (reason.code === reason.PERMISSION_DENIED) {
          setError("Location access is blocked in your browser settings. Nothing was shared. Allow location for this site, then try again.");
        } else if (reason.code === reason.TIMEOUT) {
          setError("The location request timed out. You can try again.");
        } else {
          setError("Your approximate location is unavailable right now. You can try again.");
        }
      },
      { enableHighAccuracy: false, maximumAge: 300000, timeout: 15000 },
    );
  }

  if (!isOpen) return null;

  return (
    <div className="oi-location-dialog-backdrop">
      <section
        className="oi-location-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="oi-location-dialog-title"
        aria-describedby="oi-location-dialog-description"
      >
        <div className="oi-location-compass" aria-hidden="true">
          <svg viewBox="0 0 64 64" focusable="false">
            <circle cx="32" cy="32" r="24" />
            <circle cx="32" cy="32" r="18" />
            <path d="M32 3v8M32 53v8M3 32h8M53 32h8" />
            <path d="m32 12 3.4 16.6L32 32l-3.4-3.4L32 12Z" />
            <path d="m32 52-3.4-16.6L32 32l3.4 3.4L32 52Z" />
            <circle cx="32" cy="32" r="2.5" />
          </svg>
        </div>
        <span className="oi-location-dialog-kicker">OPTIONAL COMMUNITY FEATURE</span>
        <h2 id="oi-location-dialog-title">Share your approximate area?</h2>
        <p id="oi-location-dialog-description" className="oi-location-dialog-copy">
          Help us understand where the Olympiad Intelligence community is visiting from.
          Sharing is completely optional.
        </p>
        <div className="oi-location-dialog-privacy">
          Your location is rounded to a roughly 10 km area before it leaves your device,
          visible only to the site administrator, and automatically expires after 30 days.
          This is a one-time share, not live tracking.
        </div>
        {error && <p className="oi-location-dialog-error" role="alert">{error}</p>}
        <div className="oi-location-dialog-actions">
          <button type="button" onClick={shareApproximateLocation} disabled={busy}>
            {busy ? "Requesting permission…" : "Yes, share my area"}
          </button>
          <button type="button" className="oi-location-dialog-decline" onClick={declineLocationShare} disabled={busy}>
            No, thanks
          </button>
        </div>
        <p className="oi-location-dialog-footnote">
          Nothing is sent unless you approve the location request in your browser.
        </p>
      </section>
    </div>
  );
}

export function VisitorMap() {
  const mapElement = useRef<HTMLDivElement>(null);
  const [locations, setLocations] = useState<SharedLocation[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    let map: LeafletMap | null = null;

    async function initialize() {
      try {
        const response = await fetch("/api/admin/visitor-locations", {
          credentials: "same-origin",
          cache: "no-store",
        });
        const payload = await response.json().catch(() => ({})) as Partial<LocationsResponse> & { error?: string };
        if (!response.ok) throw new Error(payload.error || "Administrator access is required.");
        const points = Array.isArray(payload.locations) ? payload.locations : [];
        if (active) setLocations(points);

        await loadLeaflet();
        if (!active || !mapElement.current || !window.L) return;

        const leaflet = window.L;
        map = leaflet.map(mapElement.current, { scrollWheelZoom: false }).setView([24, 10], 2);
        leaflet.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
          maxZoom: 18,
          attribution: "© OpenStreetMap contributors",
        }).addTo(map);

        const bounds: [number, number][] = [];
        points.forEach((point) => {
          const coordinates: [number, number] = [point.latitude, point.longitude];
          bounds.push(coordinates);
          leaflet.circleMarker(coordinates, {
            radius: 7,
            color: "#c4a7ff",
            fillColor: "#9b78ed",
            fillOpacity: 0.85,
            weight: 2,
          })
            .bindPopup(
              "Approximate shared area<br>" +
              new Date(point.shared_at).toLocaleString(),
            )
            .addTo(map!);
        });
        if (bounds.length === 1) {
          map.setView(bounds[0], 7);
        } else if (bounds.length > 1) {
          map.fitBounds(bounds, { maxZoom: 7 });
        }
      } catch (reason) {
        if (active) setError(reason instanceof Error ? reason.message : "The visitor map could not be loaded.");
      } finally {
        if (active) setLoading(false);
      }
    }

    void initialize();
    return () => {
      active = false;
      map?.remove();
    };
  }, []);

  return (
    <section className="oi-visitor-map-page">
      <div className="oi-visitor-map-heading">
        <div>
          <span className="oi-eyebrow">ADMINISTRATOR VIEW</span>
          <h1>Visitor location map</h1>
          <p>Only visitors who chose to share an approximate area appear here.</p>
        </div>
        <div className="oi-visitor-map-count">
          <strong>{locations.length}</strong>
          <span>SHARED AREAS</span>
        </div>
      </div>

      <div className="oi-visitor-map-privacy">
        Approximate areas only · rounded to roughly 10 km · expires after 30 days · no live tracking
      </div>

      {error && <div className="oi-visitor-map-error" role="alert">{error}</div>}
      {loading && <div className="oi-visitor-map-loading" role="status">Loading visitor locations…</div>}
      <div className="oi-visitor-map-canvas" ref={mapElement} aria-label="Map of voluntarily shared approximate visitor areas" />
      {!loading && !error && locations.length === 0 && (
        <p className="oi-visitor-map-empty">No visitors have shared an approximate area yet. Visitors can choose to share from the public homepage.</p>
      )}
      <p className="oi-visitor-map-attribution">
        Map tiles © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap contributors</a>.
        Markers represent approximate areas, not exact device positions.
      </p>
    </section>
  );
}
