import { Box, Dialog, DialogContent, DialogTitle, Stack, Typography } from "@mui/material";
import { GameButton } from "./GameButton";
import { GemCost } from "./GemCost";
import { SmallIcon } from "./SmallIcon";
import {
  ACCENT_BRIGHT,
  ACCENT_PRIMARY,
  COLOR_ERROR,
  SURFACE_900,
  SURFACE_BLACK,
  SURFACE_BORDER,
  TEXT_PRIMARY,
  TEXT_SECONDARY,
} from "../constants";

interface PuzzleRatingCostDialogProps {
  open: boolean;
  /** Confirm and continue with the action that opened this (the hint, or the skip). */
  onContinue: () => void;
  /** Back out without spending the hint or skipping. */
  onCancel: () => void;
  /** Which action is being explained, so the copy and the button match it. */
  action: "hint" | "skip";
  /**
   * Gems this hint will cost, or 0 when it's free (the daily's per-puzzle charge cap
   * is spent). Ignored for a skip, which never costs gems.
   *
   * Stated here rather than in a second dialog: a player meeting the rating cost for
   * the first time is the same player meeting the gem cost for the first time, and two
   * one-time explainers back to back is two dialogs in front of an escape hatch.
   */
  gemCost?: number;
}

/**
 * The one-time explainer shown before a player's FIRST hint or skip: both count the puzzle as
 * a loss for their puzzle rating.
 *
 * Shown once ever, then never again — see `useOnceFlag`. A dialog every time would be a
 * confirmation in front of an escape hatch, which defeats having one (the Academy's skip
 * button documents exactly that). The standing captions on the buttons themselves are what
 * carry the reminder afterwards.
 *
 * It exists because nothing at hint time reports the rating movement. Mastery points DISCOUNT a
 * hinted solve, so a player reasonably expects the rating to work the same way — and it doesn't,
 * because a rating is a claim about what you can find unaided. That difference is worth one
 * dialog, once.
 */
export function PuzzleRatingCostDialog({
  open,
  onContinue,
  onCancel,
  action,
  gemCost = 0,
}: PuzzleRatingCostDialogProps) {
  const isHint = action === "hint";
  const charges = isHint && gemCost > 0;

  return (
    <Dialog
      open={open}
      onClose={onCancel}
      maxWidth="xs"
      fullWidth
      slotProps={{ paper: { sx: { backgroundColor: SURFACE_900, backgroundImage: "none" } } }}
    >
      <DialogTitle sx={{ pb: 1 }}>
        <Stack direction="row" sx={{ alignItems: "center", gap: 1.25 }}>
          <SmallIcon name="puzzle" size={26} />
          <Typography
            sx={{
              color: TEXT_PRIMARY,
              fontSize: "1.05rem",
              fontWeight: 800,
              letterSpacing: "0.05em",
              textTransform: "uppercase",
            }}
          >
            About your puzzle rating
          </Typography>
        </Stack>
      </DialogTitle>

      <DialogContent>
        <Typography sx={{ color: TEXT_SECONDARY, fontSize: "0.92rem", lineHeight: 1.6 }}>
          {isHint
            ? "Taking a hint counts this puzzle as a loss for your puzzle rating, even if you go on to solve it."
            : "Skipping counts this puzzle as a loss for your puzzle rating."}
        </Typography>

        <Box
          sx={{
            mt: 2,
            p: 1.5,
            borderRadius: "8px",
            backgroundColor: SURFACE_BLACK,
            border: `1px solid ${SURFACE_BORDER}`,
          }}
        >
          <Typography
            sx={{
              color: ACCENT_PRIMARY,
              fontSize: "0.7rem",
              fontWeight: 700,
              letterSpacing: "0.07em",
              textTransform: "uppercase",
              mb: 0.75,
            }}
          >
            How a puzzle is scored
          </Typography>
          <Stack sx={{ gap: 0.5 }}>
            <ScoreLine tone={ACCENT_BRIGHT} label="Win" detail="Solved first time, no hints" />
            <ScoreLine tone={TEXT_PRIMARY} label="Draw" detail="Solved, with a few wrong moves" />
            <ScoreLine tone={COLOR_ERROR} label="Loss" detail="A hint, a skip, or too many wrong moves" />
          </Stack>
        </Box>

        {charges && (
          <Stack
            direction="row"
            sx={{
              mt: 2,
              alignItems: "center",
              justifyContent: "space-between",
              gap: 1,
              p: 1.5,
              borderRadius: "8px",
              backgroundColor: SURFACE_BLACK,
              border: `1px solid ${SURFACE_BORDER}`,
            }}
          >
            <Typography sx={{ color: TEXT_SECONDARY, fontSize: "0.85rem" }}>
              Each hint you reveal also costs
            </Typography>
            {/* Sized explicitly: on a plain surface nothing overrides SmallIcon's 24px
                default, which dwarfs this row's 0.85rem text. */}
            <GemCost amount={gemCost} size={18} />
          </Stack>
        )}

        <Typography sx={{ color: TEXT_SECONDARY, fontSize: "0.85rem", lineHeight: 1.6, mt: 2 }}>
          {/* The reassurance is the point of the last paragraph: a player who has just learned
              that help is costly needs to know the other rewards are untouched, or they'll stop
              using a feature that exists to teach them.

              The skip line appears ONLY in the skip copy. This dialog is shared with the daily
              puzzle, which has no skip button at all, so telling a daily solver that "skipping is
              free" would point at something that isn't there. What keeps a broke player unstuck is
              context-specific (the Academy's skip, the daily's unlimited tries), so it belongs on
              the button caption where the context is known — not here. */}
          Your mastery points and XP are unaffected{isHint ? "" : ", and skipping never costs gems"}.
          You won't see this message again.
        </Typography>
      </DialogContent>

      <Stack direction="row" sx={{ gap: 1.5, px: 3, pb: 3, pt: 0.5, justifyContent: "flex-end" }}>
        <GameButton variant="secondary" onClick={onCancel}>
          Never mind
        </GameButton>
        <GameButton variant="primary" onClick={onContinue}>
          {isHint ? "Show hint" : "Skip puzzle"}
        </GameButton>
      </Stack>
    </Dialog>
  );
}

/** One row of the win/draw/loss key. */
function ScoreLine({ tone, label, detail }: { tone: string; label: string; detail: string }) {
  return (
    <Stack direction="row" sx={{ alignItems: "baseline", gap: 1 }}>
      <Typography sx={{ color: tone, fontSize: "0.82rem", fontWeight: 700, minWidth: 42, flexShrink: 0 }}>
        {label}
      </Typography>
      <Typography sx={{ color: TEXT_SECONDARY, fontSize: "0.82rem" }}>{detail}</Typography>
    </Stack>
  );
}
