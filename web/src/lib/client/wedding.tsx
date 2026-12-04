"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { ApiError, api } from "./api";
import type { Bundle } from "./types";
import { useApplyLook } from "./look";

/**
 * One wedding's data for the current person, cached on the phone so the
 * itinerary, menus and venues open instantly and work with no signal.
 */
type State = {
  bundle: Bundle | null;
  error: ApiError | null;
  loading: boolean;
  offline: boolean;
  refresh: () => Promise<void>;
};

const Ctx = createContext<State | null>(null);
const key = (id: string) => `jh:bundle:${id}`;

function readCache(id: string): Bundle | null {
  try {
    const raw = localStorage.getItem(key(id));
    return raw ? (JSON.parse(raw) as Bundle) : null;
  } catch {
    return null;
  }
}

export function WeddingProvider({ id, children }: { id: string; children: ReactNode }) {
  const [bundle, setBundle] = useState<Bundle | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [loading, setLoading] = useState(true);
  const [offline, setOffline] = useState(false);

  const refresh = useCallback(async () => {
    try {
      const b = await api<Bundle>(`/api/w/${id}`);
      setBundle(b);
      setError(null);
      setOffline(false);
      try {
        localStorage.setItem(key(id), JSON.stringify(b));
        localStorage.setItem("jh:last", id);
      } catch {
        /* storage full or private mode */
      }
    } catch (e) {
      const err = e instanceof ApiError ? e : new ApiError("server_error", 500);
      if (err.code === "offline" || err.status >= 500) setOffline(true);
      else {
        setError(err);
        if (err.status === 404 || err.status === 401) {
          try {
            localStorage.removeItem(key(id));
          } catch {}
          setBundle(null);
        }
      }
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    const cached = readCache(id);
    if (cached) {
      setBundle(cached);
      setLoading(false);
    }
    void refresh();
    const onVisible = () => document.visibilityState === "visible" && refresh();
    const onOnline = () => refresh();
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", onOnline);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", onOnline);
    };
  }, [id, refresh]);

  useApplyLook(bundle?.wedding.theme);
  const value = useMemo(() => ({ bundle, error, loading, offline, refresh }), [bundle, error, loading, offline, refresh]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useWedding() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useWedding outside WeddingProvider");
  return v;
}

/** Bundle that is known to be loaded (use under <RequireBundle>). */
export function useBundle(): Bundle & { refresh: () => Promise<void>; offline: boolean } {
  const v = useWedding();
  if (!v.bundle) throw new Error("bundle not loaded");
  return { ...v.bundle, refresh: v.refresh, offline: v.offline };
}

/** Per-device guest preferences (salutation for the welcome). */
export function getSalutation(weddingId: string): string {
  try {
    return localStorage.getItem(`jh:salutation:${weddingId}`) ?? "";
  } catch {
    return "";
  }
}
export function setSalutation(weddingId: string, s: string) {
  try {
    localStorage.setItem(`jh:salutation:${weddingId}`, s);
  } catch {}
}
