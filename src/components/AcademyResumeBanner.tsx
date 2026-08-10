import { useState } from "react";
import { Box, Stack, Typography } from "@mui/material";
import { ConfirmDialog } from "./ConfirmDialog";
import { GameButton } from "./GameButton";
import { GamePanel } from "./GamePanel";
import { GiltBar } from "./GiltBar";
import { useAbandonAcademySession } from "../hooks/useAcademy";
import type { AcademySession } from "../api/academy";
import { ACCENT_BRIGHT, COLOR_ERROR, SURFACE_800, TEXT_MUTED, TEXT_PRIMARY, TEXT_SECONDARY } from "../constants";
import PuzzleAcademyEmblem from "../assets/images/puzzle-explorer-large.webp";

// NOTE: this carried a 4px gilt edge on its leading side while it was a plain Box. It is
// gone with the move to GamePanel, which owns the outer edge — an absolutely-positioned
// strip at left: 0 would have been painted on top of the frame art. The urgency now comes
// from the SESSION IN PROGRESS label, the emblem and the primary Resume button, which is
// enough on a page whose other panels are quiet.

interface AcademyResumeBannerProps {
  session: AcademySession;
  /** Sends the player back into the session. */
  onResume: () => void;
}

/**
 * The unfinished-session banner: what is in flight, how far in, and the two ways out.
 *
 * It has to exist before a theme card can start a session, not after. The server allows
 * ONE active session per player, so with a session live every other card refuses the
 * click (see `lockedBy`) — and without this banner a player would face a hall of inert
 * cards with no way to clear the block and no explanation.
 *
 * Placement differs by page, deliberately. In a HALL it sits above the difficulty picker,
 * because while a session is in flight the picker cannot start anything and the one
 * actionable thing should lead. On the DASHBOARD it sits below the mastery band, which is
 * that page's headline — but still above "Choose your path", so a live session is seen
 * before a new hall is chosen.
 *
 * Abandon is confirmed, and the confirmation says what it costs: the server credits no
 * mastery for an abandoned session but the puzzles stay marked seen, so those ten are
 * spent. That is not recoverable, and the wording should not imply otherwise.
 */
export function AcademyResumeBanner({ session, onResume }: AcademyResumeBannerProps) {
  const [confirming, setConfirming] = useState(false);
  const abandon = useAbandonAcademySession();

  // `currentOrdinal` is 1-based and becomes size + 1 once every puzzle has an outcome,
  // so the count of FINISHED puzzles is one less — and progress is that over size, not
  // ordinal over size, which would show 10% before a single puzzle was done.
  const finished = Math.max(0, Math.min(session.size, session.currentOrdinal - 1));
  const percent = session.size > 0 ? (100 * finished) / session.size : 0;

  return (
    <>
      <GamePanel
        inset={10}
        surface={SURFACE_800}
        sx={{
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          gap: 2,
          width: "100%",
          // REQUIRED, and the same trap the mastery band documents: GamePanel paints
          // `surface` on a z-index:-1 layer, which lands behind <main>'s tiled stone
          // unless this element is a stacking context. Without it the panel shows the
          // page texture instead of its own fill.
          isolation: "isolate",
        }}
      >
        <Box
          component="img"
          src={PuzzleAcademyEmblem}
          alt=""
          aria-hidden
          sx={{ width: 44, height: 44, flexShrink: 0, objectFit: "contain", display: "block" }}
        />

        <Box sx={{ flex: 1, minWidth: 200 }}>
          <Typography
            sx={{
              color: ACCENT_BRIGHT,
              fontSize: "0.75rem",
              fontWeight: 700,
              letterSpacing: "0.1em",
              textTransform: "uppercase",
            }}
          >
            Session in progress
          </Typography>
          <Typography sx={{ color: TEXT_PRIMARY, fontSize: "1rem", fontWeight: 700, mt: 0.25 }}>
            {session.themeLabel}
            <Box component="span" sx={{ color: TEXT_MUTED, fontWeight: 400 }}>
              {" · "}
              {session.difficultyLabel}
            </Box>
          </Typography>
          {/* Gilt, not ink: this sits on SURFACE_800, where the gold works. The theme
              cards below use tone="ink" only because parchment kills gold. */}
          <GiltBar percent={percent} height={6} sx={{ mt: 0.75 }} />
          <Typography sx={{ color: TEXT_SECONDARY, fontSize: "0.8rem", mt: 0.5 }}>
            {finished} of {session.size} done
            <Box component="span" sx={{ color: TEXT_MUTED }}>
              {" · "}
              {session.solvedSoFar} solved
            </Box>
          </Typography>
        </Box>

        {/* Resume takes the gilt primary; abandon is a quiet text button rather than a
            second plaque. Two equal-weight buttons on an interruption invite the wrong
            one to be clicked, and only one of these is recoverable. */}
        <Stack direction="row" sx={{ alignItems: "center", gap: 1.5, flexShrink: 0 }}>
          <GameButton variant="primary" size="medium" onClick={onResume}>
            Resume
          </GameButton>
          <Box
            component="button"
            type="button"
            onClick={() => setConfirming(true)}
            disabled={abandon.isPending}
            sx={{
              appearance: "none",
              border: "none",
              background: "transparent",
              cursor: "pointer",
              padding: "6px 4px",
              font: "inherit",
              fontSize: "1rem",
              color: TEXT_MUTED,
              textDecoration: "underline",
              textUnderlineOffset: "3px",
              transition: "color 0.15s ease",
              "&:hover": { color: COLOR_ERROR },
              "&:focus-visible": { outline: `2px solid ${ACCENT_BRIGHT}`, outlineOffset: "2px", borderRadius: "4px" },
              "&:disabled": { cursor: "default", opacity: 0.6 },
            }}
          >
            {abandon.isPending ? "Abandoning…" : "Abandon"}
          </Box>
        </Stack>
      </GamePanel>

      {abandon.isError && (
        <Typography sx={{ color: COLOR_ERROR, fontSize: "0.8rem", mt: 0.75 }}>
          Couldn't abandon that session. Try again in a moment.
        </Typography>
      )}

      <ConfirmDialog
        open={confirming}
        emblem={PuzzleAcademyEmblem}
        title="Abandon this session?"
        // States the cost rather than asking "are you sure": the ten puzzles are
        // already marked seen, so they will not come back, and no mastery is credited
        // for the ones already solved.
        message={
          <>
            Your {session.themeLabel} session ends with no mastery earned — including the {session.solvedSoFar}{" "}
            {session.solvedSoFar === 1 ? "puzzle" : "puzzles"} already solved. Its puzzles stay marked as seen, so they
            won't be drawn again.
          </>
        }
        confirmLabel="Abandon"
        cancelLabel="Keep training"
        onConfirm={() => {
          setConfirming(false);
          abandon.mutate();
        }}
        onCancel={() => setConfirming(false)}
      />
    </>
  );
}
