import { Box, Stack, Typography } from "@mui/material";
import { GamePanel } from "./GamePanel";
import { usePieceTheme } from "../pieces/PieceThemeContext";
import { pieceSrc } from "../data/pieceAssets";
import type { PieceColor, PieceType } from "../data/pieceThemes";
import { RADIUS, SURFACE_800, TEXT_PRIMARY } from "../constants";

interface PromotionPickerProps {
  color: PieceColor;
  options: PieceType[];
  onSelect: (type: PieceType) => void;
  onCancel: () => void;
}

/**
 * Overlay shown while a pawn promotion is pending. Click a piece to promote;
 * click the backdrop to cancel. Renders inside the (relatively-positioned)
 * board wrapper. Uses the active board piece theme for the options.
 */
export function PromotionPicker({ color, options, onSelect, onCancel }: PromotionPickerProps) {
  const { theme } = usePieceTheme();
  return (
    <Box
      onClick={onCancel}
      sx={{
        position: "absolute",
        inset: 0,
        zIndex: 10,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: "rgba(0,0,0,0.55)",
        borderRadius: "16px",
      }}
    >
      <GamePanel
        onClick={(e) => e.stopPropagation()}
        // inset 0: the frame's own 17-19px already exceeds the p:2 it replaces,
        // and this floats over the board so every extra pixel covers a square.
        inset={0}
        surface={SURFACE_800}
        sx={{ borderRadius: 0, boxShadow: "0 20px 50px rgba(0,0,0,0.6)" }}
      >
        <Typography variant="subtitle2" sx={{ color: TEXT_PRIMARY, mb: 1, textAlign: "center" }}>
          Promote to
        </Typography>
        <Stack direction="row" sx={{ gap: 1 }}>
          {options.map((type) => (
            <Box
              key={type}
              role="button"
              aria-label={type}
              onClick={() => onSelect(type)}
              sx={{
                p: 1,
                borderRadius: `${RADIUS.md}px`,
                cursor: "pointer",
                transition: "background-color 0.12s",
                "&:hover": { backgroundColor: "rgba(255,235,190,0.10)" },
              }}
            >
              <Box component="img" src={pieceSrc(theme, color, type)} alt={type} sx={{ height: 56, width: "auto", display: "block" }} />
            </Box>
          ))}
        </Stack>
      </GamePanel>
    </Box>
  );
}
