import { Box, Stack, Typography } from "@mui/material";
import { hpHeartSrc } from "../data/hpHearts";
import { uiPieceSrc } from "../data/pieceAssets";
import { elixirIconSrc } from "../data/elixirIcons";
import { ELIXIR_ITEMS } from "../data/elixirItems";
import type { PlacedPiece } from "../board/fen";
import {
  BORDER_WIDTH,
  ELIXIR,
  FONT,
  HP,
  RADIUS,
  SURFACE_900,
  SURFACE_BLACK,
  SURFACE_BORDER,
  TEXT_MUTED,
  TEXT_PRIMARY,
} from "../constants";

const ENCHANT_LABEL: Record<string, string> = Object.fromEntries(ELIXIR_ITEMS.map((i) => [i.code, i.label]));
// The catalog's own description is full rules text (e.g. "This piece's next
// capture costs it no HP.") — reused directly for Sword/Shield/Vengeance's
// status line, so there's no second copy of the same fact to keep in sync.
const ENCHANT_DESCRIPTION: Record<string, string> = Object.fromEntries(
  ELIXIR_ITEMS.map((i) => [i.code, i.description]),
);

interface PieceStatCardProps {
  piece: PlacedPiece;
  onClose: () => void;
}

/**
 * The full piece inspector — HP bar and every active Enchantment with its
 * status. Opened by clicking a piece (see GamePage's `selected` state);
 * anchored/centered by the caller within the sidebar's own bounds, never
 * over the board — see prototypes/piece-hover-info.html for why (a card
 * floating over the board would cover the square the player wants to move
 * to).
 */
export function PieceStatCard({ piece, onClose }: PieceStatCardProps) {
  const hp = piece.currentHp;
  const maxHp = piece.maxHp;
  const enchantments = piece.enchantments ?? [];

  return (
    <Box
      sx={{
        background: SURFACE_900,
        border: `${BORDER_WIDTH}px solid ${ELIXIR.fill}`,
        borderRadius: `${RADIUS.md}px`,
        boxShadow: "0 10px 28px rgba(0,0,0,.6)",
        padding: "16px 18px",
      }}
    >
      <Stack direction="row" sx={{ alignItems: "center", justifyContent: "space-between", mb: 1.5 }}>
        <Typography sx={{ fontFamily: FONT.display, fontSize: 22, fontWeight: 700, color: TEXT_PRIMARY }}>
          {piece.color[0].toUpperCase() + piece.color.slice(1)} {piece.type[0].toUpperCase() + piece.type.slice(1)}
        </Typography>
        <Box
          component="button"
          type="button"
          onClick={onClose}
          aria-label="Close"
          sx={{
            border: "none",
            background: "none",
            color: TEXT_MUTED,
            fontSize: 28,
            lineHeight: 1,
            cursor: "pointer",
            padding: 0,
            "&:hover": { color: TEXT_PRIMARY },
          }}
        >
          &times;
        </Box>
      </Stack>

      {/* Always the Neo set, not the player's own board theme — same reasoning
          as uiPieceSrc's other callers (captured/exhausted trays): a small
          icon needs to stay consistently legible regardless of which of the
          8 board themes is currently selected, several of which are tuned
          for full-size "tall art" rendering, not a small square glyph. */}
      <Box sx={{ display: "flex", justifyContent: "center", mb: 1.5 }}>
        <Box component="img" src={uiPieceSrc(piece.color, piece.type)} alt="" sx={{ height: 60, width: "auto" }} />
      </Box>

      {hp != null && maxHp != null && (
        <Stack direction="row" sx={{ alignItems: "center", gap: 1.5, mb: 1.5 }}>
          {hpHeartSrc(maxHp, hp, "xs") && (
            <Box component="img" src={hpHeartSrc(maxHp, hp, "xs")} alt="" sx={{ width: 28, height: 28 }} />
          )}
          {/* Same recessed-track HP bar as the homepage's ResourceBar — always
              HP.fill/HP.text, not percentage-graded, so a player reads "hit
              points" by the same reserved red everywhere in the app rather
              than a color that shifts meaning per piece. */}
          <Box
            sx={{
              flex: 1,
              height: 14,
              backgroundColor: SURFACE_BLACK,
              border: `${BORDER_WIDTH}px solid ${SURFACE_BORDER}`,
              borderRadius: `${RADIUS.sm}px`,
              boxShadow: "inset 0 2px 5px rgba(0, 0, 0, 0.75)",
              overflow: "hidden",
            }}
          >
            <Box
              sx={{
                width: `${(hp / maxHp) * 100}%`,
                height: "100%",
                backgroundColor: HP.fill,
                backgroundImage: "linear-gradient(180deg, rgba(255,255,255,0.28), rgba(0,0,0,0.25))",
              }}
            />
          </Box>
          <Typography sx={{ fontFamily: FONT.numeric, fontSize: 19, fontWeight: 700, color: HP.text }}>
            {hp}
            <Box component="span" sx={{ color: TEXT_MUTED, fontWeight: 400 }}>
              /{maxHp}
            </Box>
          </Typography>
        </Stack>
      )}

      {enchantments.length > 0 ? (
        <>
          <Box sx={{ borderTop: `1px solid ${SURFACE_BORDER}`, my: 1.5 }} />
          <Stack direction="column" sx={{ gap: 1.25 }}>
            {enchantments.map((e) => (
              <Stack key={e.code} direction="row" sx={{ alignItems: "center", gap: 1.5 }}>
                {elixirIconSrc(e.code) && (
                  <Box
                    component="img"
                    src={elixirIconSrc(e.code)}
                    alt=""
                    sx={{ width: 48, height: 48, flexShrink: 0, objectFit: "contain" }}
                  />
                )}
                <Box>
                  <Typography sx={{ fontFamily: FONT.display, fontSize: 17, color: TEXT_PRIMARY }}>
                    {ENCHANT_LABEL[e.code] ?? e.code}
                  </Typography>
                  <Typography sx={{ fontSize: 15, color: TEXT_MUTED }}>
                    {e.turnsRemaining != null
                      ? `${e.turnsRemaining} turn${e.turnsRemaining > 1 ? "s" : ""} left`
                      : (ENCHANT_DESCRIPTION[e.code] ?? "")}
                  </Typography>
                </Box>
              </Stack>
            ))}
          </Stack>
        </>
      ) : (
        <Typography sx={{ fontSize: 16, color: TEXT_MUTED, fontStyle: "italic" }}>
          No active enchantments
        </Typography>
      )}
    </Box>
  );
}

export default PieceStatCard;
