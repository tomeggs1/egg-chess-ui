import { useState } from "react";
import { Box, Stack, Typography } from "@mui/material";
import { GamePanel } from "./GamePanel";
import { GameButton } from "./GameButton";
import { GemCost } from "./GemCost";
import { ApiError } from "../api/client";
import { useRepairStreak } from "../hooks/useGems";
import { STREAK_REPAIR } from "../gems/prices";
import {
  ACCENT_PRIMARY,
  COLOR_ERROR,
  SURFACE_800,
  TEXT_MUTED,
  TEXT_SECONDARY,
  FONT,
} from "../constants";
import StreakIcon from "../assets/images/streak-icon.png";

/**
 * The offer to buy back the day that broke a streak.
 *
 * Rendered only when the server says a repair is actually on offer (a non-null
 * `repairableDate` on the streak response). That flag is computed by the same code
 * that enforces the purchase, so this button cannot be shown for a repair the server
 * would then refuse — which matters more here than almost anywhere, because the
 * player has already decided to spend by the time they click.
 *
 * It takes the streak block's slot rather than sitting beside it: exactly one of the
 * two is ever relevant, and a broken streak has no count worth celebrating.
 */
export function StreakRepairOffer({
  date,
  repairsLeft,
  balance,
}: {
  /** The day a repair would buy back, from the streak response. */
  date: string;
  /** Repairs left this calendar month, for the caption. */
  repairsLeft: number;
  /** Current gem balance, to decide affordability up front. */
  balance: number;
}) {
  const repair = useRepairStreak();
  const [error, setError] = useState<string | null>(null);
  const [repairedTo, setRepairedTo] = useState<number | null>(null);

  const affordable = balance >= STREAK_REPAIR;

  // The success state replaces the offer in place rather than unmounting it. The
  // streak query is invalidated by the mutation, so the parent will swap this for the
  // ordinary streak block on the next render — but that is a round trip away, and a
  // control that vanishes the instant it is clicked reads as a failure.
  if (repairedTo != null) {
    return (
      <GamePanel inset={0} surface={SURFACE_800} sx={{ borderRadius: 0, width: "100%" }}>
        <Stack direction="row" sx={{ alignItems: "center", gap: 2 }}>
          <Box
            component="img"
            src={StreakIcon}
            alt=""
            sx={{ height: 58, width: "auto", flexShrink: 0, display: "block" }}
          />
          <Box>
            <Typography sx={{ color: ACCENT_PRIMARY, fontFamily: FONT.display, fontWeight: 700 }}>
              Streak restored
            </Typography>
            <Typography sx={{ color: TEXT_SECONDARY, fontSize: "0.85rem", mt: 0.25 }}>
              Back to {repairedTo} days. Don't miss today.
            </Typography>
          </Box>
        </Stack>
      </GamePanel>
    );
  }

  return (
    <GamePanel inset={0} surface={SURFACE_800} sx={{ borderRadius: 0, width: "100%" }}>
      <Stack sx={{ gap: 1 }}>
        <Stack direction="row" sx={{ alignItems: "center", gap: 1.5 }}>
          {/* Desaturated: the streak it represents is currently broken, and a bright
              flame beside "your streak broke" reads as a celebration. */}
          <Box
            component="img"
            src={StreakIcon}
            alt=""
            sx={{
              height: 52,
              width: "auto",
              flexShrink: 0,
              display: "block",
              filter: "grayscale(0.7) brightness(0.8)",
            }}
          />
          <Box sx={{ minWidth: 0 }}>
            <Typography sx={{ color: ACCENT_PRIMARY, fontFamily: FONT.display, fontWeight: 700 }}>
              Your streak broke
            </Typography>
            <Typography sx={{ color: TEXT_SECONDARY, fontSize: "0.85rem", mt: 0.25 }}>
              You missed {formatDay(date)}. Buy that day back to keep the streak alive.
            </Typography>
          </Box>
        </Stack>

        <GameButton
          variant="primary"
          block
          disabled={!affordable || repair.isPending}
          onClick={() => {
            setError(null);
            repair.mutate(undefined, {
              onSuccess: (res) => setRepairedTo(res.currentStreak),
              onError: (err) => {
                if (err instanceof ApiError && err.status === 402) {
                  setError("Not enough gems.");
                } else if (err instanceof ApiError && err.status === 409) {
                  // The window closed under us: midnight passed, or another tab repaired
                  // it. Deliberately NOT `err.detail` — the server's message embeds a raw
                  // ISO date, and every other date the player sees here is formatted. The
                  // monthly-cap 409 can't reach this button anyway, since a spent
                  // allowance leaves repairableDate null and the offer never renders.
                  setError("That day can no longer be repaired.");
                } else {
                  setError("Couldn't repair the streak — try again.");
                }
              },
            });
          }}
        >
          {repair.isPending ? "…" : "Repair Streak"}
          {!repair.isPending && <GemCost amount={STREAK_REPAIR} />}
        </GameButton>

        {error ? (
          <Typography sx={{ color: COLOR_ERROR, fontSize: "0.72rem", lineHeight: 1.4 }}>{error}</Typography>
        ) : (
          <Typography sx={{ color: TEXT_MUTED, fontSize: "0.72rem", lineHeight: 1.4 }}>
            {/* Both facts are time-pressure, and both are true: the offer dies at midnight
                and the allowance is monthly. Stated plainly rather than as a countdown —
                a ticking clock on a purchase is a pressure tactic, a date is information. */}
            {affordable
              ? `Only today, and ${repairsLeft === 1 ? "one repair" : `${repairsLeft} repairs`} left this month.`
              : `You need ${STREAK_REPAIR} gems. Only today.`}
          </Typography>
        )}
      </Stack>
    </GamePanel>
  );
}

/** "Aug 11" — short, and never the raw ISO string a player didn't ask to read. */
function formatDay(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

export default StreakRepairOffer;
