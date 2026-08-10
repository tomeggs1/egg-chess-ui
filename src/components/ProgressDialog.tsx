import { useState } from "react";
import { Box, CircularProgress, Dialog, DialogContent, DialogTitle, Stack, Tab, Tabs, Typography } from "@mui/material";
import { GameButton } from "./GameButton";
import { LevelBadge } from "./LevelBadge";
import { TitleLadder } from "./TitleLadder";
import { SmallIcon, type SmallIconName } from "./SmallIcon";
import { useXp, useXpHistory } from "../hooks/useXp";
import type { XpHistoryEntry } from "../api/xp";
import {
  ACCENT_BRIGHT,
  ACCENT_PRIMARY,
  SURFACE_900,
  SURFACE_BLACK,
  SURFACE_BORDER,
  TEXT_MUTED,
  TEXT_PRIMARY,
  TEXT_SECONDARY,
} from "../constants";

interface ProgressDialogProps {
  open: boolean;
  onClose: () => void;
}

type ProgressTab = "history" | "titles";

// Puzzle sources (daily + academy) → the puzzle mark; games (rated + first-win) → play.
function iconFor(sourceType: string): SmallIconName {
  return sourceType.startsWith("DAILY") || sourceType.startsWith("ACADEMY") ? "puzzle" : "play";
}

const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();

function dayLabel(iso: string): string {
  const d = new Date(iso);
  const now = new Date();
  const diff = Math.round((startOfDay(now) - startOfDay(d)) / 86_400_000);
  if (diff === 0) return "Today";
  if (diff === 1) return "Yesterday";
  return d.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: d.getFullYear() === now.getFullYear() ? undefined : "numeric",
  });
}

function relativeTime(iso: string): string {
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return "just now";
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.floor(h / 24);
  if (d < 7) return `${d}d ago`;
  return new Date(iso).toLocaleDateString();
}

/** Newest-first entries grouped into consecutive day buckets. */
function groupByDay(entries: XpHistoryEntry[]): { day: string; items: XpHistoryEntry[] }[] {
  const groups: { day: string; items: XpHistoryEntry[] }[] = [];
  for (const e of entries) {
    const day = dayLabel(e.createdAt);
    const last = groups[groups.length - 1];
    if (last && last.day === day) last.items.push(e);
    else groups.push({ day, items: [e] });
  }
  return groups;
}

function Row({ entry }: { entry: XpHistoryEntry }) {
  return (
    <Stack direction="row" sx={{ alignItems: "center", gap: 1.25, py: 0.85 }}>
      <SmallIcon name={iconFor(entry.sourceType)} size={22} />
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Typography noWrap sx={{ color: TEXT_PRIMARY, fontSize: "0.85rem" }}>
          {entry.reason}
        </Typography>
        <Typography sx={{ color: TEXT_MUTED, fontSize: "0.7rem" }}>{relativeTime(entry.createdAt)}</Typography>
      </Box>
      {entry.leveledUp && (
        <Box
          sx={{
            fontSize: "0.62rem",
            fontWeight: 800,
            letterSpacing: "0.04em",
            textTransform: "uppercase",
            color: "#1a1206",
            background: `linear-gradient(180deg, ${ACCENT_BRIGHT}, ${ACCENT_PRIMARY})`,
            px: 0.75,
            py: "1px",
            borderRadius: 999,
            flexShrink: 0,
          }}
        >
          Lvl {entry.levelAfter}
        </Box>
      )}
      <Typography sx={{ color: ACCENT_PRIMARY, fontWeight: 700, fontVariantNumeric: "tabular-nums", flexShrink: 0 }}>
        +{entry.amount}
      </Typography>
    </Stack>
  );
}

/** The XP ledger tab: a newest-first, day-grouped, load-more list. */
function HistoryTab({ open }: { open: boolean }) {
  const { data, isLoading, isError, fetchNextPage, hasNextPage, isFetchingNextPage } = useXpHistory(open);
  const entries = data?.pages.flat() ?? [];
  const groups = groupByDay(entries);

  if (isLoading) {
    return (
      <Stack sx={{ alignItems: "center", py: 5 }}>
        <CircularProgress size={26} sx={{ color: ACCENT_PRIMARY }} />
      </Stack>
    );
  }
  if (isError) {
    return <Typography sx={{ color: TEXT_MUTED, textAlign: "center", py: 5 }}>Couldn't load your XP history.</Typography>;
  }
  if (entries.length === 0) {
    return (
      <Typography sx={{ color: TEXT_MUTED, textAlign: "center", py: 5 }}>
        No XP yet — play a game or solve the daily puzzle to get started.
      </Typography>
    );
  }
  return (
    <>
      {groups.map((g) => (
        <Box key={g.day}>
          <Typography
            sx={{
              color: TEXT_MUTED,
              fontSize: "0.68rem",
              fontWeight: 700,
              letterSpacing: "0.05em",
              textTransform: "uppercase",
              mt: 1.5,
              mb: 0.25,
            }}
          >
            {g.day}
          </Typography>
          {g.items.map((e, i) => (
            <Box key={`${e.createdAt}-${i}`} sx={{ borderTop: i === 0 ? "none" : `1px solid ${SURFACE_BLACK}` }}>
              <Row entry={e} />
            </Box>
          ))}
        </Box>
      ))}
      {hasNextPage && (
        <Stack sx={{ alignItems: "center", mt: 1.5 }}>
          <GameButton variant="secondary" disabled={isFetchingNextPage} onClick={() => fetchNextPage()}>
            {isFetchingNextPage ? "Loading…" : "Load more"}
          </GameButton>
        </Stack>
      )}
    </>
  );
}

/**
 * The player's progression, as a dialog opened from the nav player card. A
 * standing header (Title / Level / total) over two tabs: History (the XP ledger
 * — where XP came from) and Titles (the ladder — where the Title sits and what's
 * next). Data fetches only while open.
 */
export function ProgressDialog({ open, onClose }: ProgressDialogProps) {
  const { data: xp } = useXp(open);
  const [tab, setTab] = useState<ProgressTab>("history");

  return (
    <Dialog
      open={open}
      onClose={onClose}
      maxWidth="xs"
      fullWidth
      slotProps={{ paper: { sx: { backgroundColor: SURFACE_900, backgroundImage: "none" } } }}
    >
      <DialogTitle sx={{ pb: 0 }}>
        <Typography sx={{ color: TEXT_PRIMARY, fontSize: "1.1rem", fontWeight: 800, letterSpacing: "0.05em", textTransform: "uppercase" }}>
          Progress
        </Typography>
        <Stack direction="row" sx={{ alignItems: "center", gap: 1.25, mt: 0.75 }}>
          <LevelBadge level={xp?.level} size={34} />
          <Box>
            <Typography sx={{ color: ACCENT_PRIMARY, fontWeight: 700, lineHeight: 1.2 }}>{xp?.title ?? "…"}</Typography>
            <Typography sx={{ color: TEXT_SECONDARY, fontSize: "0.8rem" }}>
              Level {xp?.level ?? "—"} · {(xp?.totalXp ?? 0).toLocaleString()} XP
            </Typography>
          </Box>
        </Stack>
        <Tabs
          value={tab}
          onChange={(_, v: ProgressTab) => setTab(v)}
          sx={{
            mt: 1.5,
            minHeight: 0,
            "& .MuiTab-root": { textTransform: "none", minHeight: 40, fontWeight: 600, fontSize: "0.9rem", color: TEXT_SECONDARY },
            "& .MuiTab-root.Mui-selected": { color: ACCENT_PRIMARY },
            "& .MuiTabs-indicator": { backgroundColor: ACCENT_PRIMARY },
          }}
        >
          <Tab value="history" label="History" />
          <Tab value="titles" label="Titles" />
        </Tabs>
      </DialogTitle>

      <DialogContent dividers sx={{ borderColor: SURFACE_BORDER }}>
        {tab === "history" ? <HistoryTab open={open && tab === "history"} /> : <TitleLadder />}
      </DialogContent>
    </Dialog>
  );
}
