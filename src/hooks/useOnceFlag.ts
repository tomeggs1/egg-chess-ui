import { useCallback, useState } from "react";
import { STORAGE_PREFIX } from "../constants";

/**
 * A "has the player seen this yet" flag, persisted in localStorage.
 *
 * For one-time explainers — a first-hint note, a new-feature tip — where the cost of being
 * wrong is that someone reads one sentence twice. Kept client-side rather than on the player
 * record, matching the board theme, piece theme and last-used Academy difficulty, all of which
 * live in localStorage today (see `data/academyDifficulty.ts`). The trade is deliberate: this
 * is per-device and per-browser, and clearing site data resets it. Anything CONSEQUENTIAL
 * should be on the server instead.
 *
 * The initialiser is a function, so localStorage is read once on mount rather than on every
 * render, and a private-mode / disabled-storage browser falls through to "not yet seen"
 * instead of throwing.
 */
export function useOnceFlag(key: string): { seen: boolean; markSeen: () => void } {
  const storageKey = `${STORAGE_PREFIX}.seen.${key}`;

  const [seen, setSeen] = useState(() => {
    try {
      return localStorage.getItem(storageKey) === "true";
    } catch {
      // localStorage unavailable — treat as unseen, and the write below will no-op too.
      return false;
    }
  });

  const markSeen = useCallback(() => {
    setSeen(true);
    try {
      localStorage.setItem(storageKey, "true");
    } catch {
      // Unavailable — the flag still holds for this session, it just won't persist.
    }
  }, [storageKey]);

  return { seen, markSeen };
}

/** Flag keys in use. Central so two features can't collide on a string. */
export const ONCE_FLAGS = {
  /** The "hints and skips count as a loss" explainer, shown before the first hint or skip. */
  puzzleRatingHintCost: "puzzle-rating-hint-cost",
  /** The HP-variant onboarding wizard, auto-shown the first time a player opens one of these games. */
  hpOnboarding: "hp-onboarding",
} as const;
