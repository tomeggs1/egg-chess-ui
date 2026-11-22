import { Box } from "@mui/material";
import { evaluationToWhiteFraction } from "../board/evaluate";
import { PIECE_EBONY, PIECE_IVORY, RADIUS, SURFACE_BORDER } from "../constants";

interface EvaluationBarProps {
  /** Material score in centipawns, signed from White's perspective (see board/evaluate.ts). */
  scoreCp: number;
}

/**
 * A chess.com-style eval bar: one strip, split white/black at the fraction
 * EvaluationBar's own score implies. Half-half at 0.0, more white fill as
 * White's advantage grows, more black as Black's does — never fully empty on
 * either side (see evaluationToWhiteFraction's tanh curve).
 */
export function EvaluationBar({ scoreCp }: EvaluationBarProps) {
  const whitePct = evaluationToWhiteFraction(scoreCp) * 100;

  return (
    <Box
      sx={{
        display: "flex",
        width: "100%",
        height: 10,
        borderRadius: `${RADIUS.sm}px`,
        overflow: "hidden",
        border: `1px solid ${SURFACE_BORDER}`,
      }}
    >
      <Box sx={{ width: `${whitePct}%`, backgroundColor: PIECE_IVORY, transition: "width 0.25s ease" }} />
      <Box sx={{ width: `${100 - whitePct}%`, backgroundColor: PIECE_EBONY, transition: "width 0.25s ease" }} />
    </Box>
  );
}
