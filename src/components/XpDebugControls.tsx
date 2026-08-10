import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Box, Slider, Stack, TextField, Typography } from "@mui/material";
import { GamePanel } from "./GamePanel";
import { GameButton } from "./GameButton";
import { useXp, xpKey } from "../hooks/useXp";
import { xpProgress } from "../xp/levels";
import { ACCENT_PRIMARY, SURFACE_800, TEXT_MUTED, TEXT_SECONDARY } from "../constants";

const SLIDER_MAX = 300_000; // ~level 100+
const PRESETS = [75, 80, 1_000, 10_000];

/**
 * TEMP debug tool: override the XP the UI *displays*, without touching the
 * backend. It writes a derived progress object straight into the React Query
 * cache (same key as useXp), so the dashboard panel and the nav player card both
 * update live. Any real refetch (window focus, etc.) reverts to the server value.
 */
export function XpDebugControls() {
  const qc = useQueryClient();
  const { data: xp } = useXp(true);
  const [value, setValue] = useState<number>(xp?.totalXp ?? 0);

  const apply = (v: number) => {
    const total = Math.max(0, Math.round(Number.isFinite(v) ? v : 0));
    setValue(total);
    qc.setQueryData(xpKey, xpProgress(total));
  };

  const preview = xpProgress(Math.max(0, Math.round(value)));

  return (
    <GamePanel inset={2} surface={SURFACE_800} sx={{ borderRadius: 0, mb: 4, maxWidth: 700 }}>
      <Typography variant="body2" sx={{ color: TEXT_MUTED, fontWeight: 600, mb: 1 }}>
        XP debug controls (UI only — not saved)
      </Typography>

      <Slider
        min={0}
        max={SLIDER_MAX}
        step={25}
        value={Math.min(value, SLIDER_MAX)}
        onChange={(_e, v) => apply(v as number)}
        sx={{ color: ACCENT_PRIMARY }}
      />

      <Stack direction="row" sx={{ gap: 1, alignItems: "center", flexWrap: "wrap", mt: 0.5 }}>
        <TextField
          type="number"
          size="small"
          label="Total XP"
          value={value}
          onChange={(e) => apply(Number(e.target.value))}
          sx={{ width: 140, backgroundColor: SURFACE_800 }}
        />
        {PRESETS.map((p) => (
          <GameButton key={p} size="small" variant="secondary" onClick={() => apply(value + p)}>
            +{p >= 1000 ? `${p / 1000}k` : p}
          </GameButton>
        ))}
        <GameButton size="small" variant="secondary" onClick={() => apply(0)}>
          Reset
        </GameButton>
        <GameButton size="small" variant="secondary" onClick={() => apply(xp?.totalXp ?? 0)}>
          Sync
        </GameButton>
      </Stack>

      <Box sx={{ mt: 1 }}>
        <Typography variant="body2" sx={{ color: TEXT_SECONDARY }}>
          {preview.title} · Level {preview.level} · {preview.xpIntoLevel} / {preview.xpForNextLevel} to Level{" "}
          {preview.nextLevel}
        </Typography>
      </Box>
    </GamePanel>
  );
}
