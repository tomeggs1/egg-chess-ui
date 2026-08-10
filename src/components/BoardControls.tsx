import { useState } from "react";
import { GamePanel } from "./GamePanel";
import { Box, Collapse, MenuItem, Stack, TextField, Typography } from "@mui/material";
import ExpandMoreRoundedIcon from "@mui/icons-material/ExpandMoreRounded";
import { GameButton } from "./GameButton";
import { GameCheck } from "./GameCheck";
import { SURFACE_BLACK, TEXT_PRIMARY, TEXT_SECONDARY } from "../constants";

interface BoardControlsProps {
  /** Games to offer in the selector (id/name/icon). */
  games: Array<{ id: string; name: string; icon: string }>;
  gameId: string;
  onGameChange: (gameId: string) => void;
  onFlip: () => void;
  onReset: () => void;
  showCoordinates: boolean;
  onToggleCoordinates: (value: boolean) => void;
}

// Colors, radius and focus states come from the MuiTextField defaults in
// theme/muiTheme.ts. This select renders an icon beside its label, so it needs
// its own flex row.
const fieldSx = {
  "& .MuiSelect-select": { display: "flex", alignItems: "center", gap: "10px" },
};

/**
 * The Board Explorer's control panel — a fully controlled presentational
 * component. It owns no state; the page passes current values and change
 * handlers.
 */
export function BoardControls({
  games,
  gameId,
  onGameChange,
  onFlip,
  onReset,
  showCoordinates,
  onToggleCoordinates,
}: BoardControlsProps) {
  const [expanded, setExpanded] = useState(true);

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
          Settings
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
          <TextField
            select
            label="Game"
            value={gameId}
            onChange={(e) => onGameChange(e.target.value)}
            size="small"
            fullWidth
            sx={fieldSx}
            slotProps={{
              select: {},
            }}
          >
            {games.map((g) => (
              <MenuItem key={g.id} value={g.id} sx={{ display: "flex", gap: "10px", alignItems: "center" }}>
                <Box component="img" src={g.icon} alt="" sx={{ width: 20, height: 20, borderRadius: "4px" }} />
                {g.name}
              </MenuItem>
            ))}
          </TextField>

          {/* BOTH SECONDARY. This is a control panel beside the board, not a
              decision point — the explorer's purpose is played out on the board
              itself, so nothing here is the thing the user came to do. Flip was
              type="primary" before, but that prop never reached the old
              Button's styling, so it was never actually emphasised.

              RESET IS NOT `danger`, despite wiping the line. Red is reserved for
              acts that cost something outside the sandbox — resigning forfeits a
              rated game and moves your rating. The explorer records nothing and
              scores nothing, and if every irreversible action wears red, red
              stops meaning "this one really matters".

              Reset does deserve a guard, but a colour is not one — it decorates
              without preventing. See the note in BoardExplorerPage.resetTo.

              THE ICONS ARE GONE, and this row is why. The panel gives its
              content 301px. With the flip-board and restart glyphs the pair
              measured 143 + 148 + 8 of gap = 299, so both labels wrapped to two
              lines. Without them it is 119 + 124 = 243 and sits on one line with
              58px spare. The glyphs were not paying for the 24px each cost
              anyway: both are narrow art — ICON_SCALE records flip-board at
              0.52 x 0.73 of its box — so at the 16px a medium button gives them
              they read as a smudge rather than a symbol. */}
          <Stack direction="row" sx={{ justifyContent: "space-between", gap: 1 }}>
            <GameButton id="flip-board" variant="secondary" onClick={onFlip}>
              Flip board
            </GameButton>
            <GameButton id="reset-board" variant="secondary" onClick={onReset}>
              Reset Game
            </GameButton>
          </Stack>
          {/* The label names the SETTING, not the value, so it does not change
              with state — unlike Rated/Casual, "Coordinates" is what the row is
              about either way and the shield says whether it is on. */}
          <GameCheck
            checked={showCoordinates}
            onChange={onToggleCoordinates}
            label="Show Coordinates"
          />
        </Stack>
      </Collapse>
    </GamePanel>
  );
}
