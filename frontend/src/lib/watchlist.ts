"use client";

import { useCallback, useEffect, useState } from "react";

const WATCHLIST_KEY = "orakel:watchlist:v1";
const ALERTS_KEY = "orakel:alert-preferences:v1";
const CHANGE_EVENT = "orakel:watchlist-change";

export interface AlertPreferences {
  marketLocks: boolean;
  outcomeProposed: boolean;
  disputeDeadline: boolean;
  marketResolved: boolean;
  claimablePayout: boolean;
}

export const DEFAULT_ALERT_PREFERENCES: AlertPreferences = {
  marketLocks: true,
  outcomeProposed: true,
  disputeDeadline: true,
  marketResolved: true,
  claimablePayout: true,
};

function readIds(): number[] {
  if (typeof window === "undefined") return [];
  try {
    const parsed = JSON.parse(window.localStorage.getItem(WATCHLIST_KEY) ?? "[]");
    if (!Array.isArray(parsed)) return [];
    return Array.from(
      new Set(
        parsed.filter(
          (value): value is number =>
            Number.isSafeInteger(value) && value >= 0
        )
      )
    );
  } catch {
    return [];
  }
}

function readPreferences(): AlertPreferences {
  if (typeof window === "undefined") return DEFAULT_ALERT_PREFERENCES;
  try {
    const parsed = JSON.parse(window.localStorage.getItem(ALERTS_KEY) ?? "{}");
    return { ...DEFAULT_ALERT_PREFERENCES, ...parsed };
  } catch {
    return DEFAULT_ALERT_PREFERENCES;
  }
}

function notifyChange() {
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

export function useWatchlist() {
  const [ids, setIds] = useState<number[]>([]);
  const [preferences, setPreferencesState] = useState<AlertPreferences>(
    DEFAULT_ALERT_PREFERENCES
  );
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const sync = () => {
      setIds(readIds());
      setPreferencesState(readPreferences());
      setReady(true);
    };
    sync();
    window.addEventListener("storage", sync);
    window.addEventListener(CHANGE_EVENT, sync);
    return () => {
      window.removeEventListener("storage", sync);
      window.removeEventListener(CHANGE_EVENT, sync);
    };
  }, []);

  const toggle = useCallback((marketId: number) => {
    const current = new Set(readIds());
    if (current.has(marketId)) current.delete(marketId);
    else current.add(marketId);
    window.localStorage.setItem(
      WATCHLIST_KEY,
      JSON.stringify(Array.from(current).sort((a, b) => a - b))
    );
    notifyChange();
  }, []);

  const setPreferences = useCallback((next: AlertPreferences) => {
    window.localStorage.setItem(ALERTS_KEY, JSON.stringify(next));
    notifyChange();
  }, []);

  return {
    ids,
    ready,
    preferences,
    isWatched: (marketId: number) => ids.includes(marketId),
    toggle,
    setPreferences,
  };
}
