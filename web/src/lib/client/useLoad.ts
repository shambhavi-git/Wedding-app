"use client";

import { useCallback, useEffect, useState } from "react";
import { api, friendly } from "./api";

/** Load JSON from our API with loading / error state and a reload function. */
export function useLoad<T>(url: string | null) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(Boolean(url));
  const reload = useCallback(async () => {
    if (!url) return;
    try {
      setData(await api<T>(url));
      setError(null);
    } catch (e) {
      setError(friendly(e));
    } finally {
      setLoading(false);
    }
  }, [url]);
  useEffect(() => {
    setLoading(Boolean(url));
    void reload();
  }, [reload, url]);
  return { data, error, loading, reload, setData };
}
