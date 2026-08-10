import { Box, Stack, Typography } from "@mui/material";
import { Board } from "../board/Board";
import { themeCopy } from "../data/academyThemeCopy";
import { ACCENT_PRIMARY, FONT, TEXT_PRIMARY, TEXT_SECONDARY } from "../constants";

/**
 * How wide the tip is allowed to run. The blurbs are one sentence of roughly 90
 * characters, and 260px lands them on two or three lines — a tooltip that stretches
 * a whole sentence onto one line reads as a banner rather than a note.
 *
 */
const MAX_WIDTH = 260;

/**
 * Rendered width of a position diagram. Height follows the art: these are generated
 * boards and are not reliably square (the first is 615x533), so pinning both axes
 * would squash them.
 *
 * 400px sources are cut for exactly 2x this — see scripts/cutout-position.py.
 */
const DIAGRAM_WIDTH = 200;

/**
 * Live-board geometry for the openings, sized to land on DIAGRAM_WIDTH so a raster
 * diagram and a rendered one are the same width in the tip: 8 * 23 + 2 * 8 = 200.
 *
 * FRAME_PAD is half the Board's own default. That default is a fixed 16px tuned for a
 * full-size board, where it is 2.5% of the width; at these squares it would be 9% per
 * side and the diagram would read as a frame with a board inside it.
 */
const SQUARE_SIZE = 23;
const FRAME_PAD = 8;

/** Piece art in the tip. Only the five material endgames carry one; see academyThemeCopy. */
const IMAGE_SIZE = 40;

interface AcademyThemeDetailProps {
  themeKey: string;
  label: string;
}

/**
 * The body of a theme card's detail popover: what the theme IS.
 *
 * This is the only place the 55 themes are explained. The names are opaque to exactly
 * the players who need the training — Zwischenzug, Interference, Semi-Slav say nothing
 * to a beginner — and the card itself has no room for a sentence at 210px.
 *
 * Gilt is used freely here, unlike on the card: the popover paper is SURFACE_BLACK, where
 * ACCENT_PRIMARY is 6.98:1. On the card's parchment the same gold is 1.28:1, which is
 * why that surface is all ink.
 *
 * Degrades quietly: a theme with no copy written shows just its name.
 *
 * NAMED for the detail, not the tooltip it used to be. It moved off hover because a rich
 * panel on a 28-card grid fired while the mouse was merely crossing it — and because hover
 * does not exist on touch, which made all of this unreachable on a tablet.
 */
export function AcademyThemeDetail({ themeKey, label }: AcademyThemeDetailProps) {
  const copy = themeCopy(themeKey);

  return (
    <Box sx={{ maxWidth: MAX_WIDTH, py: 0.25 }}>
      <Stack direction="row" sx={{ gap: 1.25, alignItems: "flex-start" }}>
        {/* The piece icon steps aside for a diagram. A board showing a rook ending
            already says "rook", so keeping both is one illustration too many — and the
            icon would push the text column in for no gain. */}
        {copy?.image && !copy.position && (
          <Box
            component="img"
            src={copy.image}
            alt=""
            aria-hidden
            sx={{ width: IMAGE_SIZE, height: IMAGE_SIZE, flexShrink: 0, objectFit: "contain", display: "block" }}
          />
        )}
        <Box sx={{ minWidth: 0 }}>
          <Typography
            sx={{
              color: ACCENT_PRIMARY,
              fontFamily: FONT.display,
              fontSize: "1rem",
              fontWeight: 700,
              letterSpacing: "0.06em",
              textTransform: "uppercase",
              lineHeight: 1.3,
            }}
          >
            {label}
          </Typography>

          {/* Opening move order. FONT.numeric (Roboto) rather than the body serif: the
              theme has no mono face, and the figures in "1.e4 c5" are notation to be
              read, which is exactly what that token exists for. */}
          {copy?.moves && (
            <Typography sx={{ color: TEXT_SECONDARY, fontFamily: FONT.numeric, fontSize: "0.78rem", mt: 0.25 }}>
              {copy.moves}
            </Typography>
          )}

          {copy?.blurb && (
            <Typography sx={{ color: TEXT_PRIMARY, fontSize: "0.9rem", lineHeight: 1.45, mt: 0.5 }}>
              {copy.blurb}
            </Typography>
          )}
        </Box>
      </Stack>

      {/* The position diagram, BELOW the text rather than in the row above it: a board
          needs width to be legible, and at the ~40px the piece icon occupies it would be
          an unreadable smudge.

          No border or background. The art carries its own carved stone frame and cuts
          out to transparency at its rounded corners (see scripts/cutout-position.py), so
          a box around it would show as a rectangle behind those corners.

          `lazy`, because a hall renders up to 28 of these and eager loading would pull
          ~900 KB to draw a page nobody has hovered yet. The cost is that the tip grows
          once, on the first hover of a given theme, as the image arrives. */}
      {copy?.position && (
        <Box
          component="img"
          src={copy.position}
          // Decorative: the blurb above already says what the position shows, and
          // there is no useful alt text for a board diagram short of the full FEN.
          alt=""
          aria-hidden
          loading="lazy"
          sx={{ display: "block", width: DIAGRAM_WIDTH, height: "auto", mt: 1, mx: "auto" }}
        />
      )}

      {/* Openings get a LIVE board instead of a raster diagram, rendered from the
          placement their move order reaches.

          Better than 28 more images, for reasons beyond saving the art: it uses the
          player's own board and piece themes, so the diagram matches the board they
          actually play on and follows them when they change it; there is nothing to
          re-cut when a piece set is redrawn; and it cannot disagree with the move line
          above it, since both come from the same string.

          Only ONE of these two ever renders. A theme with both would be showing the same
          position twice, and the raster wins because a hand-made diagram is deliberate
          — it may carry annotations a plain position cannot. */}
      {!copy?.position && copy?.placement && (
        <Box sx={{ mt: 1, display: "flex", justifyContent: "center" }}>
          <Board
            position={copy.placement}
            showCoordinates={false}
            maxSquareSize={SQUARE_SIZE}
            framePad={FRAME_PAD}
          />
        </Box>
      )}

    </Box>
  );
}
