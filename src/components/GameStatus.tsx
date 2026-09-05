import { useState } from "react";
import { GamePanel } from "./GamePanel";
import { Box, Collapse, Stack, Typography } from "@mui/material";
import ExpandMoreRoundedIcon from "@mui/icons-material/ExpandMoreRounded";
import type { PieceColor } from "../data/pieceThemes";
import { uiPieceSrc } from "../data/pieceAssets";
import type { Opening } from "../data/openings";
import { COLOR_ERROR, SURFACE_BLACK, TEXT_PRIMARY, TEXT_SECONDARY } from "../constants";

interface GameStatusProps {
  /** Whose turn it currently is. */
  turn: PieceColor;
  /** Detected opening for the current position; null = off-book, undefined = hide the row (variants). */
  opening?: Opening | null;
  /**
   * Terminal/threat state for the side to move. "kingExhausted" (hit points
   * only) is the one exception to "for the side to move" — the LOSER there is
   * whoever just moved, the opposite of every other value here, since it's
   * their own king that ran out of attacks. "hordeEliminated" (a kingless side,
   * e.g. Horde's pawn army, out of legal moves) follows the same polarity as
   * checkmate: the side to move has lost.
   */
  outcome?: "check" | "checkmate" | "stalemate" | "kingExhausted" | "hordeEliminated" | null;
}

/**
 * The Board Explorer's control panel — a fully controlled presentational
 * component. It owns no state; the page passes current values and change
 * handlers.
 */
export function GameStatus({ turn, opening, outcome }: GameStatusProps) {
  const [expanded, setExpanded] = useState(true);

  const banner =
    outcome === "checkmate"
      ? { text: `Checkmate — ${turn === "white" ? "Black" : "White"} wins`, color: COLOR_ERROR }
      : outcome === "stalemate"
        ? { text: "Stalemate — draw", color: TEXT_SECONDARY }
        : outcome === "kingExhausted"
          // The loser here is whoever just moved — the opposite of checkmate's
          // "turn" (the side to move), which already flipped past them.
          ? { text: `King Exhausted — ${turn === "white" ? "White" : "Black"} wins`, color: COLOR_ERROR }
          : outcome === "hordeEliminated"
            ? { text: `Horde Eliminated — ${turn === "white" ? "Black" : "White"} wins`, color: COLOR_ERROR }
            : outcome === "check"
              ? { text: "Check", color: COLOR_ERROR }
              : null;

  return (
    <GamePanel
      // The frame clears 17-19px; inset 3 stands in for the p:2.5 these
      // panels used.
      inset={3}
      surface={SURFACE_BLACK}
      sx={{
        flexShrink: 0,
        width: { xs: "100%", md: 220 },
        minWidth: "350px",
        // Square, to match the gilt corner scrolls.
        borderRadius: 0,
      }}
    >
      <Stack
        direction="row"
        role="button"
        aria-expanded={expanded}
        onClick={() => setExpanded((e) => !e)}
        sx={{
          alignItems: "center",
          justifyContent: "space-between",
          cursor: "pointer",
          userSelect: "none",
          mb: expanded ? 2 : 0,
        }}
      >
        <Typography variant="subtitle2" sx={{ color: TEXT_PRIMARY }}>
          Game Status
        </Typography>
        <ExpandMoreRoundedIcon
          sx={{
            color: TEXT_SECONDARY,
            transition: "transform 0.2s ease",
            transform: expanded ? "rotate(0deg)" : "rotate(-90deg)",
          }}
        />
      </Stack>
      <Collapse in={expanded}>
        <Stack direction="column" sx={{ gap: 2 }}>
          {banner && (
            <Typography variant="body2" sx={{ color: banner.color, fontWeight: 700, textAlign: "center" }}>
              {banner.text}
            </Typography>
          )}
          <Stack direction="row" sx={{ alignItems: "center", justifyContent: "space-between" }}>
            <Typography variant="body2" sx={{ color: TEXT_SECONDARY }}>
              Turn
            </Typography>
            <Stack direction="row" sx={{ alignItems: "center", gap: 1 }}>
              <Box
                component="img"
                src={uiPieceSrc(turn, "pawn")}
                alt={`${turn} pawn`}
                sx={{ height: 24, width: "auto", display: "block" }}
              />
              <Typography variant="body2" sx={{ color: TEXT_PRIMARY, fontWeight: 600 }}>
                {turn === "white" ? "White" : "Black"}
              </Typography>
            </Stack>
          </Stack>

          {opening && (
            <Stack direction="row" sx={{ alignItems: "baseline", justifyContent: "space-between", gap: 2 }}>
              <Typography variant="body2" sx={{ color: TEXT_SECONDARY, flexShrink: 0 }}>
                Opening
              </Typography>
              <Typography variant="body2" sx={{ color: TEXT_PRIMARY, fontWeight: 600, textAlign: "right" }}>
                {` ${opening.name}`}
              </Typography>
            </Stack>
          )}
        </Stack>
      </Collapse>
    </GamePanel>
  );
}
