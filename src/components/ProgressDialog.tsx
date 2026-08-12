import { useEffect, useState } from "react";
import { Box, CircularProgress, Dialog, DialogContent, DialogTitle, Stack, Tab, Tabs, Typography } from "@mui/material";
import { GameButton } from "./GameButton";
import { LevelBadge } from "./LevelBadge";
import { TitleLadder } from "./TitleLadder";
import { SmallIcon, type SmallIconName } from "./SmallIcon";
import { useXp, useXpHistory } from "../hooks/useXp";
import { useGemHistory, useGems } from "../hooks/useGems";
import type { XpHistoryEntry } from "../api/xp";
import type { GemHistoryEntry } from "../api/gems";
import {
  ACCENT_BRIGHT,
  ACCENT_COOL,
  ACCENT_PRIMARY,
  FONT,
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
  /**
   * Which tab to land on, re-applied on every open. The gem balance opens this dialog
   * straight onto the gem ledger; the nav card's "View Progress" opens the default.
   */
  initialTab?: ProgressTab;
}

type ProgressTab = "history" | "gems" | "titles";

// Puzzle sources (daily + academy) → the puzzle mark; games (rated + first-win) → play.
function iconFor(sourceType: string): SmallIconName {
  return sourceType.startsWith("DAILY") || sourceType.startsWith("ACADEMY") ? "puzzle" : "play";
}

/**
 * Icon for a gem ledger row.
 *
 * Not the same mapping as XP's. A gem row's source can be a puzzle feature, an XP
 * level-up, or neither — a signup grant has no feature behind it at all — so the
 * fallback is the gem itself rather than "play", which would claim a game caused it.
 */
function gemIconFor(sourceType: string): SmallIconName {
  if (sourceType.startsWith("DAILY") || sourceType.startsWith("ACADEMY") || sourceType === "HINT") {
    return "puzzle";
  }
  if (sourceType === "STREAK_REPAIR") return "puzzle";
  // Level-ups are fed by games, puzzles and the Academy alike, so a crown (progression)
  // is truer than any one feature's crest.
  if (sourceType === "XP_LEVEL_UP") return "rankings";
  return "gem";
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

/**
 * Newest-first entries grouped into consecutive day buckets.
 *
 * Generic over the entry type so the XP and gem ledgers share it — both are
 * timestamped, newest-first feeds and there is nothing XP-specific in the grouping.
 */
function groupByDay<T extends { createdAt: string }>(entries: T[]): { day: string; items: T[] }[] {
  const groups: { day: string; items: T[] }[] = [];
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
 * One gem movement.
 *
 * Reads as a bank statement rather than a rewards feed, which is the difference from
 * the XP row above: gems go DOWN as well as up, so the sign is the most important
 * thing on the line and the running balance is worth showing. XP has no equivalent —
 * it only ever accrues, so its total is never in question.
 */
function GemRow({ entry }: { entry: GemHistoryEntry }) {
  const spent = entry.amount < 0;
  return (
    <Stack direction="row" sx={{ alignItems: "center", gap: 1.25, py: 0.85 }}>
      <SmallIcon name={gemIconFor(entry.sourceType)} size={22} />
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Typography noWrap sx={{ color: TEXT_PRIMARY, fontSize: "0.85rem" }}>
          {entry.reason}
        </Typography>
        <Typography sx={{ color: TEXT_MUTED, fontSize: "0.7rem" }}>{relativeTime(entry.createdAt)}</Typography>
      </Box>
      <Box sx={{ flexShrink: 0, textAlign: "right" }}>
        <Typography
          sx={{
            // Spends in the cool gem-blue, earns in gilt. Deliberately NOT red for a
            // spend: the player chose it, and red is this palette's error colour.
            color: spent ? ACCENT_COOL : ACCENT_PRIMARY,
            fontWeight: 700,
            fontVariantNumeric: "tabular-nums",
            lineHeight: 1.2,
          }}
        >
          {spent ? entry.amount : `+${entry.amount}`}
        </Typography>
        <Typography sx={{ color: TEXT_MUTED, fontSize: "0.68rem", fontVariantNumeric: "tabular-nums" }}>
          {entry.balanceAfter}
        </Typography>
      </Box>
    </Stack>
  );
}

/** The gem ledger tab: earns and spends, newest first, day-grouped, load-more. */
function GemsTab({ open }: { open: boolean }) {
  const { data, isLoading, isError, fetchNextPage, hasNextPage, isFetchingNextPage } = useGemHistory(open);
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
    return (
      <Typography sx={{ color: TEXT_MUTED, textAlign: "center", py: 5 }}>Couldn't load your gem history.</Typography>
    );
  }
  if (entries.length === 0) {
    // Effectively unreachable — every account is credited a signup grant — so this is a
    // guard against an empty page rather than a state to design for.
    return (
      <Typography sx={{ color: TEXT_MUTED, textAlign: "center", py: 5 }}>No gem activity yet.</Typography>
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
              <GemRow entry={e} />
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
 * The player's progression, as a dialog opened from the nav player card (or from the
 * gem balance, which opens it straight onto the Gems tab). A standing header (Title /
 * Level / total / gem balance) over three tabs: History (the XP ledger), Gems (the
 * gem ledger), and Titles (the ladder). Data fetches only while open.
 */
export function ProgressDialog({ open, onClose, initialTab = "history" }: ProgressDialogProps) {
  const { data: xp } = useXp(open);
  const { data: gems } = useGems(open);
  const [tab, setTab] = useState<ProgressTab>(initialTab);

  // Re-apply the entry point's tab on every OPEN, not just on mount. The dialog stays
  // mounted between openings, so without this a player who opened it from the gem
  // balance, switched to Titles and closed would reopen on Titles from the gem balance
  // — landing somewhere they didn't ask for.
  useEffect(() => {
    if (open) setTab(initialTab);
  }, [open, initialTab]);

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
          <Box sx={{ minWidth: 0 }}>
            <Typography sx={{ color: ACCENT_PRIMARY, fontWeight: 700, lineHeight: 1.2 }}>{xp?.title ?? "…"}</Typography>
            <Typography sx={{ color: TEXT_SECONDARY, fontSize: "0.8rem" }}>
              Level {xp?.level ?? "—"} · {(xp?.totalXp ?? 0).toLocaleString()} XP
            </Typography>
          </Box>
          {/* The balance rides the header on EVERY tab, not just the gem one. This header
              is the player's standing, and their balance is part of that — and it means
              the Gems tab needs no header of its own. */}
          <Stack
            direction="row"
            sx={{
              ml: "auto",
              alignItems: "center",
              gap: "0.3em",
              flexShrink: 0,
              color: TEXT_PRIMARY,
              fontFamily: FONT.numeric,
              fontWeight: 500,
              fontVariantNumeric: "tabular-nums",
              fontSize: "0.95rem",
              lineHeight: 1,
            }}
          >
            <SmallIcon name="gem" size={18} />
            {gems?.balance ?? "—"}
          </Stack>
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
          <Tab value="gems" label="Gems" />
          <Tab value="titles" label="Titles" />
        </Tabs>
      </DialogTitle>

      <DialogContent dividers sx={{ borderColor: SURFACE_BORDER }}>
        {/* Each feed is told whether IT is the visible tab, so switching away stops it
            fetching further pages and switching back doesn't refetch from scratch. */}
        {tab === "history" && <HistoryTab open={open && tab === "history"} />}
        {tab === "gems" && <GemsTab open={open && tab === "gems"} />}
        {tab === "titles" && <TitleLadder />}
      </DialogContent>
    </Dialog>
  );
}
