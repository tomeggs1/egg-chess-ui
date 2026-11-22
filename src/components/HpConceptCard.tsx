import { useEffect, useState } from "react";
import { Box, IconButton, Stack, Typography } from "@mui/material";
import { Board } from "../board/Board";
import { lastMoveOf } from "../board/uci";
import { Icon } from "../icons";
import { effectsForStep, piecesForStep, type HpConcept } from "../data/hpConcepts";
import { ACCENT_PRIMARY, TEXT_MUTED, TEXT_PRIMARY, TEXT_SECONDARY } from "../constants";

/**
 * Board size for the demo. Small enough to sit beside the teaching copy on a
 * laptop, big enough that the HP heart badges — 25% of a square — stay legible.
 */
const SQUARE_PX = 44;

/** Caption box height, fixed so stepping does not reflow the page under it. */
const CAPTION_MIN_HEIGHT = 72;

/**
 * A lesson's worked example: the rule in prose, then the position played out
 * one ply at a time with the hearts changing as it goes.
 *
 * Steppable rather than a static before/after pair, deliberately. The moment of
 * learning in HP chess is watching an attacker vanish on its own capture — a
 * pair of stills tells you it happened, the stepper shows it. The same
 * component is the natural home for a post-solve replay later.
 *
 * The positions are purpose-built teaching diagrams, NOT the lesson's own
 * puzzles — see hpConcepts.ts for why that matters.
 */
export function HpConceptCard({ concept }: { concept: HpConcept }) {
  const [step, setStep] = useState(0);

  // Reset when the lesson changes under us — the component is keyed by theme
  // at the call site, but a step index surviving a theme switch would show
  // step 3 of a two-step demo.
  useEffect(() => {
    setStep(0);
  }, [concept.theme]);

  const current = concept.steps[step] ?? concept.steps[0];
  const atStart = step === 0;
  const atEnd = step === concept.steps.length - 1;

  return (
    <Box
      sx={{
        // No surface or border of its own: this renders inside a GameDialog,
        // which already supplies both. Boxing it again read as a panel within
        // a panel.
        display: "flex",
        flexDirection: { xs: "column", md: "row" },
        gap: 2.5,
        alignItems: "flex-start",
      }}
    >
      <Stack sx={{ flex: "1 1 300px", minWidth: 0, gap: 1.5 }}>
        <Typography sx={{ color: TEXT_SECONDARY, lineHeight: 1.6 }}>{concept.concept}</Typography>
        <Box>
          <Typography
            sx={{ color: ACCENT_PRIMARY, fontSize: "0.72rem", fontWeight: 700, letterSpacing: "0.08em" }}
          >
            WHAT TO LOOK FOR
          </Typography>
          <Typography sx={{ color: TEXT_PRIMARY, fontWeight: 600, lineHeight: 1.5, mt: 0.25 }}>
            {concept.lookFor}
          </Typography>
        </Box>
      </Stack>

      <Stack sx={{ flexShrink: 0, gap: 1, width: SQUARE_PX * 8 + 16 }}>
        <Board
          pieces={piecesForStep(current)}
          boardEffects={effectsForStep(current)}
          lastMove={current.lastMove ? lastMoveOf(current.lastMove) : null}
          maxSquareSize={SQUARE_PX}
          framePad={6}
          showCoordinates={false}
        />

        {/* The caption is the teaching line for THIS ply, so it gets a fixed
            box — a caption that grows and shrinks makes the board jump as you
            step, which is exactly the motion the demo is trying to show. */}
        <Typography
          sx={{
            color: TEXT_SECONDARY,
            fontSize: "0.87rem",
            lineHeight: 1.5,
            minHeight: CAPTION_MIN_HEIGHT,
          }}
        >
          {current.caption}
        </Typography>

        <Stack direction="row" sx={{ alignItems: "center", justifyContent: "space-between" }}>
          <IconButton
            onClick={() => setStep((s) => Math.max(0, s - 1))}
            disabled={atStart}
            aria-label="Previous step"
            size="small"
            sx={{ color: TEXT_SECONDARY }}
          >
            <Icon name="flip-board" fontSize="small" sx={{ transform: "rotate(90deg)" }} />
          </IconButton>

          <Stack direction="row" sx={{ gap: 0.75, alignItems: "center" }} aria-hidden>
            {concept.steps.map((_, i) => (
              <Box
                key={i}
                sx={{
                  width: 8,
                  height: 8,
                  borderRadius: "50%",
                  backgroundColor: i === step ? ACCENT_PRIMARY : "transparent",
                  border: `1px solid ${i === step ? ACCENT_PRIMARY : TEXT_MUTED}`,
                }}
              />
            ))}
          </Stack>

          <IconButton
            onClick={() => setStep((s) => Math.min(concept.steps.length - 1, s + 1))}
            disabled={atEnd}
            aria-label="Next step"
            size="small"
            sx={{ color: atEnd ? TEXT_MUTED : ACCENT_PRIMARY }}
          >
            <Icon name="flip-board" fontSize="small" sx={{ transform: "rotate(-90deg)" }} />
          </IconButton>
        </Stack>

        <Typography sx={{ color: TEXT_MUTED, fontSize: "0.75rem", textAlign: "center" }}>
          Step {step + 1} of {concept.steps.length}
        </Typography>
      </Stack>
    </Box>
  );
}
