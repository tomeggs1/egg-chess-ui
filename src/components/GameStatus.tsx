import { useState } from "react";
import { GamePanel } from "./GamePanel";
import { Box, Collapse, Stack, Typography } from "@mui/material";
import ExpandMoreRoundedIcon from "@mui/icons-material/ExpandMoreRounded";
import type { PieceColor } from "../data/pieceThemes";
import { uiPieceSrc } from "../data/pieceAssets";
import type { Opening } from "../data/openings";
import { formatEvaluation, type EvaluationComponent } from "../board/evaluate";
import { EvaluationBar } from "./EvaluationBar";
import { COLOR_ERROR, COLOR_SUCCESS, SURFACE_BLACK, TEXT_MUTED, TEXT_PRIMARY, TEXT_SECONDARY } from "../constants";

/** Color a signed centipawn score — White-favoring green, Black-favoring red, level neutral. */
function evaluationColor(scoreCp: number): string {
  return scoreCp > 0 ? COLOR_SUCCESS : scoreCp < 0 ? COLOR_ERROR : TEXT_PRIMARY;
}

interface GameStatusProps {
  /** Whose turn it currently is. */
  turn: PieceColor;
  /** Detected opening for the current position; null = off-book, undefined = hide the row (variants). */
  opening?: Opening | null;
  /**
   * Terminal/threat state for the side to move. "kingExhausted" (hit points
   * only) is the one exception to "for the side to move" — the loser isn't
   * necessarily whoever just moved (Poison's once-per-round tick can kill
   * EITHER color's king, not just the mover's own), so the caller passes the
   * loser explicitly via `kingExhaustedWinner` rather than this component
   * inferring it from `turn`'s polarity. "hordeEliminated" (a kingless side,
   * e.g. Horde's pawn army, out of legal moves) follows the same polarity as
   * checkmate: the side to move has lost.
   */
  outcome?: "check" | "checkmate" | "stalemate" | "kingExhausted" | "hordeEliminated" | null;
  /** Required when outcome is "kingExhausted" — which color WON (the other color's king ran out of HP). */
  kingExhaustedWinner?: PieceColor;
  /**
   * The eval function's named terms (see board/evaluate.ts's evaluateComponents),
   * in CENTIPAWNS, signed from White's perspective. The total shown on the bar
   * is their sum — computed here, not passed separately, so it can never drift
   * from the breakdown underneath it. Undefined hides the whole section — only
   * the standard game carries real piece values today (variant pieces fall
   * back to 0).
   */
  evaluationComponents?: EvaluationComponent[];
}

/**
 * The Board Explorer's control panel — a fully controlled presentational
 * component. It owns no state; the page passes current values and change
 * handlers.
 */
export function GameStatus({ turn, opening, outcome, kingExhaustedWinner, evaluationComponents }: GameStatusProps) {
  const [expanded, setExpanded] = useState(true);
  // The breakdown (one row per eval term) starts collapsed — just the bar and
  // total are shown until the player asks for more.
  const [evalExpanded, setEvalExpanded] = useState(false);
  const evaluation = evaluationComponents?.reduce((sum, c) => sum + c.scoreCp, 0);

  const banner =
    outcome === "checkmate"
      ? { text: `Checkmate — ${turn === "white" ? "Black" : "White"} wins`, color: COLOR_ERROR }
      : outcome === "stalemate"
        ? { text: "Stalemate — draw", color: TEXT_SECONDARY }
        : outcome === "kingExhausted"
          ? {
              text: `King Exhausted — ${kingExhaustedWinner === "white" ? "White" : "Black"} wins`,
              color: COLOR_ERROR,
            }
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

          {evaluation !== undefined && (
            <Stack direction="column" sx={{ gap: 0.75 }}>
              <Stack
                direction="row"
                role="button"
                aria-expanded={evalExpanded}
                onClick={() => setEvalExpanded((e) => !e)}
                sx={{ alignItems: "center", justifyContent: "space-between", cursor: "pointer", userSelect: "none" }}
              >
                <Stack direction="row" sx={{ alignItems: "center", gap: 0.5 }}>
                  <Typography variant="body2" sx={{ color: TEXT_SECONDARY }}>
                    Evaluation
                  </Typography>
                  <ExpandMoreRoundedIcon
                    sx={{
                      fontSize: 18,
                      color: TEXT_MUTED,
                      transition: "transform 0.2s ease",
                      transform: evalExpanded ? "rotate(0deg)" : "rotate(-90deg)",
                    }}
                  />
                </Stack>
                <Typography variant="body2" sx={{ color: evaluationColor(evaluation), fontWeight: 700 }}>
                  {formatEvaluation(evaluation)}
                </Typography>
              </Stack>
              <EvaluationBar scoreCp={evaluation} />

              {/* The breakdown behind the number above — one row per term of
                  the eval function, in the order evaluateComponents adds them,
                  so it reads as a running total from Material down. Collapsed
                  by default; the bar + total alone are the common case. */}
              <Collapse in={evalExpanded}>
                <Stack direction="column" sx={{ gap: 0.25, mt: 0.5 }}>
                  {evaluationComponents?.map((component) => (
                    <Stack
                      key={component.label}
                      direction="row"
                      sx={{ alignItems: "center", justifyContent: "space-between" }}
                    >
                      <Typography variant="caption" sx={{ color: TEXT_MUTED }}>
                        {component.label}
                      </Typography>
                      <Typography variant="caption" sx={{ color: evaluationColor(component.scoreCp) }}>
                        {formatEvaluation(component.scoreCp)}
                      </Typography>
                    </Stack>
                  ))}
                </Stack>
              </Collapse>
            </Stack>
          )}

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
