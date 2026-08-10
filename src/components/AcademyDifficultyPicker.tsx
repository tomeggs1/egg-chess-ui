import { Box, MenuItem, Stack, TextField, Typography } from "@mui/material";
import { DifficultyLevel } from "./DifficultyLevel";
import {
  ACADEMY_DIFFICULTIES,
  difficultyBand,
  ratingRangeLabel,
  type AcademyDifficultyLevel,
} from "../data/academyDifficulty";
import { ACCENT_PRIMARY, SURFACE_700, SURFACE_800, TEXT_MUTED, TEXT_PRIMARY } from "../constants";

/**
 * Crown size. Twice the 13px this started at — at that size the crest read as a
 * smudge rather than as the rankings crest it shares with the daily puzzle's badge.
 */
const CROWN_SIZE = 26;

/** Gap between crowns, from DifficultyLevel's own `gap: 0.5`. */
const CROWN_GAP = 4;

/**
 * Width of the crown column, sized for the FULL five so the name column starts at
 * the same x on Beginner's single crown as on Grandmaster's five.
 */
const CROWN_COLUMN = 5 * CROWN_SIZE + 4 * CROWN_GAP;

/**
 * Follows the filter fields on the game-history page — the same opaque row treatment,
 * so page-level controls look alike wherever they appear.
 *
 * Taller than those (46 vs 40) only because the crowns are 26px and MUI's small
 * outlined padding would clip them at 40. minWidth carries five crowns plus the
 * longest name ("Grandmaster") without the field resizing as the level changes.
 */
const FIELD_SX = {
  minWidth: CROWN_COLUMN + 130,
  "& .MuiOutlinedInput-root": {
    backgroundColor: SURFACE_800,
    height: 46,
    transition: "background-color 0.15s ease",
    "&:hover": { backgroundColor: SURFACE_700 },
  },
};

interface AcademyDifficultyPickerProps {
  value: AcademyDifficultyLevel;
  onChange: (level: AcademyDifficultyLevel) => void;
  /** Greys the control out — e.g. while a session is already in flight. */
  disabled?: boolean;
}

/**
 * Choose the difficulty a training session will be drawn at.
 *
 * Lives above the theme grid rather than in a dialog behind each card: difficulty is
 * a property of how the player wants to train right now, not of the theme, so it
 * belongs to the page. That also means clicking a theme can start a session
 * immediately instead of interrupting the flow with a modal.
 *
 * A DROPDOWN, not a five-segment control. The choice persists (see loadDifficulty)
 * and is typically set once and kept, so five always-visible options earned a whole
 * band of the page for something rarely touched — and the toolbar this sits in has
 * to hold a status filter and a search box too, which a segmented control would
 * crowd out. The rating band and the mastery multiplier move into the menu rows,
 * where they inform the choice at the moment it is being made.
 *
 * All five levels are always offered: none is ever hidden for thin supply. Every
 * (theme, difficulty) cell holds at least 20 puzzles after the re-curation, and
 * repeats still earn credit — so "unavailable" could not honestly be shown, and a
 * missing option would read as a bug.
 */
export function AcademyDifficultyPicker({ value, onChange, disabled = false }: AcademyDifficultyPickerProps) {
  return (
    <TextField
      select
      size="small"
      label="Difficulty"
      value={value}
      disabled={disabled}
      onChange={(e) => onChange(Number(e.target.value) as AcademyDifficultyLevel)}
      sx={FIELD_SX}
      slotProps={{
        select: {
          // The closed field shows crowns + name only. The rating band and
          // multiplier belong to the menu — repeating them in a 40px row would
          // crowd it, and once chosen they are no longer a decision.
          renderValue: (selected) => {
            const band = difficultyBand(Number(selected));
            return (
              <Stack direction="row" sx={{ alignItems: "center", gap: 1 }}>
                <Box aria-hidden sx={{ display: "flex" }}>
                  <DifficultyLevel level={band.level} size={CROWN_SIZE} />
                </Box>
                <Typography component="span" sx={{ color: TEXT_PRIMARY, fontSize: "0.85rem", fontWeight: 600 }}>
                  {band.label}
                </Typography>
              </Stack>
            );
          },
        },
      }}
    >
      {ACADEMY_DIFFICULTIES.map((d) => (
        <MenuItem key={d.level} value={d.level}>
          {/* Fixed-width columns rather than a flowing row, so the five rows line
              up as a table and the bands can be compared down the column. */}
          <Box aria-hidden sx={{ display: "flex", width: CROWN_COLUMN, flexShrink: 0 }}>
            <DifficultyLevel level={d.level} size={CROWN_SIZE} />
          </Box>
          <Typography component="span" sx={{ color: TEXT_PRIMARY, fontSize: "0.85rem", flex: 1 }}>
            {d.label}
          </Typography>
          <Typography
            component="span"
            sx={{ color: TEXT_MUTED, fontSize: "0.75rem", width: 84, textAlign: "right", flexShrink: 0 }}
          >
            {ratingRangeLabel(d)}
          </Typography>
          {/* The multiplier is the whole reason to train above one's comfort level:
              a Grandmaster session is worth four times a Beginner one. */}
          <Typography
            component="span"
            sx={{
              color: ACCENT_PRIMARY,
              fontSize: "0.75rem",
              fontWeight: 700,
              width: 40,
              textAlign: "right",
              flexShrink: 0,
            }}
          >
            ×{d.weight.toFixed(1)}
          </Typography>
        </MenuItem>
      ))}
    </TextField>
  );
}
