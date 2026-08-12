import { useMemo, useState } from "react";
import { Box, Collapse, IconButton, Stack, Typography, CircularProgress } from "@mui/material";
import ExpandMoreRoundedIcon from "@mui/icons-material/ExpandMoreRounded";
import ChevronLeftRoundedIcon from "@mui/icons-material/ChevronLeftRounded";
import ChevronRightRoundedIcon from "@mui/icons-material/ChevronRightRounded";
import { GamePanel } from "./GamePanel";
import { SmallIcon } from "./SmallIcon";
import { useDailyHistory } from "../hooks/useDailyPuzzle";
import type { DailyHistoryEntry } from "../api/puzzles";
import {
  ACCENT_INTERACTIVE,
  ACCENT_INTERACTIVE_SOFT,
  ACCENT_PRIMARY,
  COLOR_ERROR,
  COLOR_WARNING,
  SURFACE_800,
  SURFACE_BORDER,
  TEXT_MUTED,
  TEXT_PRIMARY,
  TEXT_SECONDARY,
} from "../constants";
import GreenCheck from "../assets/images/green-check.png";

const pad = (n: number) => String(n).padStart(2, "0");
const WEEKDAYS = ["S", "M", "T", "W", "T", "F", "S"];

interface DailyHistoryPanelProps {
  /** The date currently on the board ("YYYY-MM-DD"), or null for today. */
  activeDate?: string | null;
  /** Open a past (or today's) puzzle from the calendar. */
  onSelectDate?: (date: string) => void;
  /**
   * The day a streak repair is currently offered for, if any.
   *
   * Marked so the calendar and the repair offer agree about which day is the
   * problem. Without it the gap that broke a streak is invisible here — a missed
   * day looks like any other unattempted day, and a LATE solve (which doesn't count
   * toward the streak) looks like an ordinary solve.
   */
  repairableDate?: string | null;
}

/**
 * Collapsible "History" panel: a month calendar of the player's daily-puzzle
 * completions. Collapsed by default; the month is fetched lazily on first expand
 * (and when paging months). Each day is colored by status — solved, attempted,
 * or missed — with today ringed.
 *
 * Unsolved past days (and today) are clickable to open that puzzle; they get a
 * gem-blue hover, and the day currently on the board carries a persistent
 * gem-blue ring so the player can see where they are.
 */
export function DailyHistoryPanel({ activeDate, onSelectDate, repairableDate }: DailyHistoryPanelProps) {
  const [expanded, setExpanded] = useState(false);
  const now = useMemo(() => new Date(), []);
  const [ym, setYm] = useState(() => ({ year: now.getUTCFullYear(), month: now.getUTCMonth() })); // month 0-based

  const daysInMonth = new Date(Date.UTC(ym.year, ym.month + 1, 0)).getUTCDate();
  const from = `${ym.year}-${pad(ym.month + 1)}-01`;
  const to = `${ym.year}-${pad(ym.month + 1)}-${pad(daysInMonth)}`;

  const history = useDailyHistory(from, to, expanded);
  const byDate = useMemo(() => {
    const m = new Map<string, DailyHistoryEntry>();
    for (const e of history.data ?? []) m.set(e.date, e);
    return m;
  }, [history.data]);

  const todayStr = new Date().toISOString().slice(0, 10);
  // The day currently on the board (null = today).
  const activeDateStr = activeDate ?? todayStr;
  // Navigation is limited to the current month and the two before it. Compare by
  // absolute month index so it works across year boundaries.
  const displayedIdx = ym.year * 12 + ym.month;
  const currentIdx = now.getUTCFullYear() * 12 + now.getUTCMonth();
  const atCurrentMonth = displayedIdx >= currentIdx;
  const atFloorMonth = displayedIdx <= currentIdx - 2;
  const monthLabel = new Date(Date.UTC(ym.year, ym.month, 1)).toLocaleDateString(undefined, {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });

  const firstWeekday = new Date(Date.UTC(ym.year, ym.month, 1)).getUTCDay();
  const cells: (number | null)[] = [
    ...Array(firstWeekday).fill(null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];

  const shiftMonth = (delta: number) =>
    setYm(({ year, month }) => {
      const d = new Date(Date.UTC(year, month + delta, 1));
      return { year: d.getUTCFullYear(), month: d.getUTCMonth() };
    });

  return (
    <GamePanel inset={3} surface={SURFACE_800} sx={{ borderRadius: 0, width: "100%" }}>
      {/* Header row toggles the calendar. */}
      <Stack
        direction="row"
        onClick={() => setExpanded((v) => !v)}
        role="button"
        aria-expanded={expanded}
        sx={{ alignItems: "center", justifyContent: "space-between", cursor: "pointer", userSelect: "none" }}
      >
        <Typography sx={{ color: TEXT_PRIMARY, fontWeight: 700, fontSize: "1.05rem" }}>History</Typography>
        <ExpandMoreRoundedIcon
          sx={{ color: TEXT_MUTED, transform: expanded ? "rotate(180deg)" : "none", transition: "transform 0.15s ease" }}
        />
      </Stack>

      <Collapse in={expanded} unmountOnExit>
        <Box sx={{ pt: 1.5 }}>
          {/* Month nav */}
          <Stack direction="row" sx={{ alignItems: "center", justifyContent: "space-between", mb: 1 }}>
            <IconButton
              size="small"
              onClick={() => shiftMonth(-1)}
              disabled={atFloorMonth}
              aria-label="Previous month"
              sx={{ color: TEXT_SECONDARY }}
            >
              <ChevronLeftRoundedIcon fontSize="small" />
            </IconButton>
            <Typography sx={{ color: TEXT_PRIMARY, fontWeight: 600, fontSize: "0.9rem" }}>{monthLabel}</Typography>
            <IconButton
              size="small"
              onClick={() => shiftMonth(1)}
              disabled={atCurrentMonth}
              aria-label="Next month"
              sx={{ color: TEXT_SECONDARY }}
            >
              <ChevronRightRoundedIcon fontSize="small" />
            </IconButton>
          </Stack>

          {history.isLoading ? (
            <Stack sx={{ alignItems: "center", py: 3 }}>
              <CircularProgress size={22} sx={{ color: ACCENT_PRIMARY }} />
            </Stack>
          ) : (
            <>
              <Box sx={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", gap: 0.5, mb: 0.5 }}>
                {WEEKDAYS.map((d, i) => (
                  <Typography key={i} sx={{ textAlign: "center", color: TEXT_MUTED, fontSize: "0.68rem" }}>
                    {d}
                  </Typography>
                ))}
              </Box>
              <Box sx={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", gap: 0.5 }}>
                {cells.map((day, i) => {
                  if (day == null) return <Box key={i} />;
                  const dateStr = `${ym.year}-${pad(ym.month + 1)}-${pad(day)}`;
                  const entry = byDate.get(dateStr);
                  const isFuture = dateStr > todayStr;
                  const isToday = dateStr === todayStr;
                  const isActive = dateStr === activeDateStr;

                  const solved = entry?.status === "SOLVED";
                  // Bought back with a streak repair. Kept distinct from `solved` on
                  // purpose: it counts for the streak but the puzzle was never solved,
                  // and drawing it with the same green check would be a lie about the
                  // player's record. It also outranks the attempted-but-unsolved styling
                  // below — a day that was left in progress AND then repaired is more
                  // usefully labelled "repaired".
                  const repaired = entry?.repaired === true;
                  // Playable: any past (or today's) day that isn't already solved,
                  // and isn't the day already on the board. Solved days can't be
                  // redone, so they aren't clickable. Today is clickable to return
                  // to it after browsing.
                  const clickable = !!onSelectDate && !isFuture && !isActive && (isToday || !solved);
                  const cellSx: Record<string, unknown> = {
                    minHeight: 42, // taller so the date + check both fit
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    // Pin the date to the top so it stays put whether or not a
                    // check is shown below it.
                    justifyContent: "flex-start",
                    pt: "5px",
                    gap: "2px",
                    borderRadius: "8px",
                    border: `1px solid ${SURFACE_BORDER}`,
                    fontSize: "0.72rem",
                    fontWeight: 600,
                    color: solved ? TEXT_PRIMARY : TEXT_SECONDARY,
                  };
                  if (repaired) {
                    // Gem-blue and DASHED: the colour says gems paid for it, the dash
                    // says the day was never actually played.
                    cellSx.border = `1px dashed ${ACCENT_INTERACTIVE}`;
                    cellSx.color = TEXT_SECONDARY;
                  } else if (entry && !solved) {
                    // Attempted but not solved (in progress / gave up).
                    cellSx.border = `1px solid ${COLOR_WARNING}`;
                    cellSx.color = COLOR_WARNING;
                  } else if (isFuture) {
                    cellSx.color = "rgba(245,245,247,0.28)";
                  } else if (!solved) {
                    // Past day with no attempt — missed.
                    cellSx.color = TEXT_MUTED;
                  }
                  // The break itself: the day a repair is being offered for. Dashed RED
                  // reads as a gap in the run, and it pairs with the repaired styling —
                  // the same dash, recoloured from the break to gem-blue once bought.
                  // Applied before the today/active rings below so those still win; the
                  // repairable day is always yesterday, so it can only collide with the
                  // active ring, and knowing which day is on the board matters more.
                  if (repairableDate && dateStr === repairableDate) {
                    cellSx.border = `1px dashed ${COLOR_ERROR}`;
                  }
                  if (isToday) {
                    cellSx.border = `2px solid ${ACCENT_PRIMARY}`;
                  }
                  // The day on the board gets a persistent gem-blue ring (unless
                  // it's today, which keeps its gold "today" ring).
                  if (isActive && !isToday) {
                    cellSx.border = `2px solid ${ACCENT_INTERACTIVE}`;
                  }
                  if (clickable) {
                    cellSx.cursor = "pointer";
                    cellSx["&:hover"] = {
                      borderColor: ACCENT_INTERACTIVE,
                      backgroundColor: ACCENT_INTERACTIVE_SOFT,
                    };
                  }
                  return (
                    <Box
                      key={i}
                      sx={cellSx}
                      onClick={clickable ? () => onSelectDate?.(dateStr) : undefined}
                      role={clickable ? "button" : undefined}
                      aria-label={
                        repaired
                          ? `${dateStr} — streak repaired${clickable ? ", playable" : ""}`
                          : clickable
                            ? `Play the ${dateStr} puzzle`
                            : undefined
                      }
                    >
                      <Box component="span" sx={{ lineHeight: 1 }}>
                        {day}
                      </Box>
                      {/* One marker per cell, and repaired wins: a repaired day is not
                          solved, so it must never carry the green check. */}
                      {repaired ? (
                        <SmallIcon name="gem" size={13} />
                      ) : (
                        solved && (
                          <Box
                            component="img"
                            src={GreenCheck}
                            alt="Solved"
                            sx={{ width: 13, height: 13, display: "block", objectFit: "contain" }}
                          />
                        )
                      )}
                    </Box>
                  );
                })}
              </Box>
            </>
          )}
        </Box>
      </Collapse>
    </GamePanel>
  );
}
