import { useCallback, useEffect, useRef, useState } from "react";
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
const AUTO_PROMPT_SKIP_KEY = "oi_approx_location_auto_prompt_skipped";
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

export function LocationShareCard() {
  const [shareId, setShareId] = useState(readShareId);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const shareApproximateLocation = useCallback(() => {
    setError("");
    setMessage("");
    if (!("geolocation" in navigator)) {
      setError("This browser does not support location sharing.");
      return;
    }

    try {
      window.localStorage.removeItem(AUTO_PROMPT_SKIP_KEY);
    } catch {
      // The location can still be shared, but the browser may ask again next visit.
    }

    setBusy(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        void (async () => {
          try {
            const id = shareId || createShareId();
            try {
              // Keep the removal token on this device before creating a server record.
              window.localStorage.setItem(SHARE_ID_KEY, id);
            } catch {
              throw new Error("Enable local storage in this browser so you can remove a shared location later.");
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
            setShareId(id);
            setMessage("Your approximate area was shared. You can remove it at any time.");
          } catch (reason) {
            setError(reason instanceof Error ? reason.message : "Your location could not be saved.");
          } finally {
            setBusy(false);
          }
        })();
      },
      (reason) => {
        setBusy(false);
        if (reason.code === reason.PERMISSION_DENIED) {
          try {
            window.localStorage.setItem(AUTO_PROMPT_SKIP_KEY, "1");
          } catch {
            // The browser itself remembers a denied permission.
          }
          setError("Location access is blocked in your browser settings. Nothing was shared. You can allow it in the site permissions and try again.");
        } else if (reason.code === reason.TIMEOUT) {
          setError("The location request timed out. You can try again.");
        } else {
          setError("Your approximate location is unavailable right now.");
        }
      },
      { enableHighAccuracy: false, maximumAge: 300000, timeout: 15000 },
    );
  }, [shareId]);

  // Ask for the browser's native permission as the homepage opens, once per browser.
  // The browser still controls the prompt and no coordinates are sent unless permission is granted.
  useEffect(() => {
    if (shareId) return;

    let skipPrompt = false;
    try {
      skipPrompt = window.localStorage.getItem(AUTO_PROMPT_SKIP_KEY) === "1";
    } catch {
      // Continue with the browser-managed permission flow if storage is unavailable.
    }
    if (skipPrompt) return;

    let active = true;
    const requestLocation = () => {
      if (active) shareApproximateLocation();
    };

    if (!("geolocation" in navigator)) {
      void Promise.resolve().then(() => {
        if (active) setError("This browser does not support location sharing.");
      });
      return () => {
        active = false;
      };
    }

    if (navigator.permissions?.query) {
      void navigator.permissions
        .query({ name: "geolocation" })
        .then((permission) => {
          if (!active) return;
          if (permission.state === "denied") {
            try {
              window.localStorage.setItem(AUTO_PROMPT_SKIP_KEY, "1");
            } catch {
              // The denied state is also remembered by the browser.
            }
            setError("Location access is blocked in your browser settings. You can enable it there and use the share button below.");
            return;
          }
          requestLocation();
        })
        .catch(requestLocation);
    } else {
      // Defer one microtask so React StrictMode's development cleanup can cancel
      // its first effect setup before the browser permission request is started.
      void Promise.resolve().then(requestLocation);
    }

    return () => {
      active = false;
    };
  }, [shareId, shareApproximateLocation]);

  async function removeSharedLocation() {
    if (!shareId) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch("/api/visitor-locations/delete", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ share_id: shareId }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || "Your shared location could not be removed.");
      window.localStorage.removeItem(SHARE_ID_KEY);
      window.localStorage.setItem(AUTO_PROMPT_SKIP_KEY, "1");
      setShareId("");
      setMessage("Your shared location has been removed.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Your shared location could not be removed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="oi-location-share" aria-labelledby="oi-location-share-title">
      <div className="oi-location-share-icon" aria-hidden="true">⌖</div>
      <div className="oi-location-share-copy">
        <span className="oi-public-section-kicker">OPTIONAL COMMUNITY FEATURE</span>
        <h2 id="oi-location-share-title">Share your approximate area</h2>
        <p>
          Help us see where the Olympiad Intelligence community is visiting from.
          The first time you open this page, your browser will ask whether to share
          an approximate area. Nothing is sent unless you choose Allow in that browser prompt.
        </p>
        <p className="oi-location-share-notice">
          Your coordinates are rounded to a roughly 10 km area before leaving your
          device and shown only to the site administrator. They expire after 30 days
          and are removed from storage the next time the location service is accessed.
          This is a one-time share, not live tracking. You can remove your saved point at any time.
        </p>
        <div className="oi-location-share-actions">
          <button type="button" onClick={shareApproximateLocation} disabled={busy}>
            {busy ? "Please wait…" : shareId ? "Update my shared area" : "Share approximate location"}
            <span aria-hidden="true">↗</span>
          </button>
          {shareId && (
            <button
              type="button"
              className="oi-location-remove"
              onClick={() => void removeSharedLocation()}
              disabled={busy}
            >
              Remove my location
            </button>
          )}
        </div>
        {message && <p className="oi-location-feedback" role="status">{message}</p>}
        {error && <p className="oi-location-error" role="alert">{error}</p>}
      </div>
    </section>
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
