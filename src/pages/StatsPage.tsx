import { useEffect, useState } from "react";
import { Box, MenuItem, Stack, Tab, Tabs, TextField, Tooltip, Typography } from "@mui/material";
import ChevronRightRoundedIcon from "@mui/icons-material/ChevronRightRounded";
import { useGameCatalog } from "../data/GameCatalogContext";
import { useMyGameStats } from "../hooks/useGameHistory";
import { usePuzzleStats } from "../hooks/useAcademy";
import { useActivityStats } from "../hooks/useActivity";
import { GamePanel } from "../components/GamePanel";
import { SmallIcon, type SmallIconName } from "../components/SmallIcon";
import { formatVariant, END_REASON_META } from "../components/GameHistoryRow";
import { TimerCategory } from "../data/types";
import type { GameStats, GameStatsCount } from "../api/games";
import type { PuzzlePhaseStats, PuzzleStats, PuzzleThemeStats } from "../api/academy";
import type { ActivityDay, ActivityStats } from "../api/activity";
import { GILT_RULE } from "../theme/tokens";
import {
  ACCENT_BRIGHT,
  ACCENT_PRIMARY,
  SURFACE_700,
  SURFACE_800,
  SURFACE_BLACK,
  SURFACE_BORDER,
  TEXT_MUTED,
  TEXT_PRIMARY,
  TEXT_SECONDARY,
} from "../constants";

type StatsTab = "games" | "puzzles" | "activity";

const TABS: { value: StatsTab; label: string; icon: SmallIconName }[] = [
  { value: "games", label: "Games", icon: "play" },
  { value: "puzzles", label: "Puzzles", icon: "puzzle" },
  // SmallIcon is a small set of finished painted crests, not the tintable-glyph
  // registry in src/icons — "daily"/"history" don't exist there. "rankings" is
  // the closest available crest for now; same reuse-until-real-art precedent as
  // RankingsPage's own "Experience" tab, which also borrows the rankings mark.
  { value: "activity", label: "Activity", icon: "rankings" },
];

// Dark styling for the filter fields + their dropdown menus — the exact
// pattern GameHistoryPage's own "Game"/"Timer" filters use, so switching
// between that page and this one doesn't feel like two different controls.
const fieldSx = {
  "& .MuiOutlinedInput-root": {
    backgroundColor: SURFACE_800,
    height: 40,
    transition: "background-color 0.15s ease",
    "&:hover": { backgroundColor: SURFACE_700 },
  },
};
const menuSlotProps = {
  select: { displayEmpty: true },
  inputLabel: { shrink: true },
};

export default function StatsPage() {
  const [tab, setTab] = useState<StatsTab>("games");

  return (
    <Box sx={{ maxWidth: 920 }}>
      <Typography variant="h4" sx={{ fontWeight: 700, color: TEXT_PRIMARY, mb: 3 }}>
        Stats
      </Typography>

      <Tabs
        value={tab}
        onChange={(_, v: StatsTab) => setTab(v)}
        aria-label="Stats section"
        sx={{
          mb: 3,
          minHeight: 0,
          borderBottom: `1px solid ${SURFACE_BORDER}`,
          "& .MuiTab-root": {
            textTransform: "none",
            fontWeight: 600,
            fontSize: "0.95rem",
            color: TEXT_SECONDARY,
            minHeight: 46,
            gap: "8px",
          },
          "& .MuiTab-root.Mui-selected": { color: ACCENT_PRIMARY },
          "& .MuiTabs-indicator": {
            height: 3,
            background: GILT_RULE,
            "&::after": {
              content: '""',
              position: "absolute",
              left: "50%",
              bottom: "100%",
              transform: "translateX(-50%)",
              width: 0,
              height: 0,
              borderLeft: "4px solid transparent",
              borderRight: "4px solid transparent",
              borderBottom: `4px solid ${ACCENT_BRIGHT}`,
            },
          },
        }}
      >
        {TABS.map((t) => (
          <Tab key={t.value} value={t.value} label={t.label} iconPosition="start" icon={<SmallIcon name={t.icon} size={22} />} />
        ))}
      </Tabs>

      {tab === "games" && <GamesTab />}
      {tab === "puzzles" && <PuzzlesTab />}
      {tab === "activity" && <ActivityTab />}
    </Box>
  );
}

function Section({ title, note, children }: { title: string; note?: string; children: React.ReactNode }) {
  return (
    <GamePanel inset={3} surface={SURFACE_800} sx={{ borderRadius: 0, mb: 3 }}>
      <Typography
        sx={{ color: ACCENT_BRIGHT, fontWeight: 700, fontSize: "0.85rem", letterSpacing: "0.03em", textTransform: "uppercase" }}
      >
        {title}
      </Typography>
      {note && (
        <Typography variant="body2" sx={{ color: TEXT_MUTED, fontSize: "0.75rem", mb: 2, mt: 0.25 }}>
          {note}
        </Typography>
      )}
      <Box sx={{ mt: note ? 0 : 2 }}>{children}</Box>
    </GamePanel>
  );
}

function GamesTab() {
  const { definitions } = useGameCatalog();
  const [variant, setVariant] = useState("");
  const [timeCategory, setTimeCategory] = useState<"" | "LIGHTNING" | "QUICK" | "LONG">("");

  const { data } = useMyGameStats({
    variant: variant || undefined,
    timeCategory: timeCategory || undefined,
  });

  return (
    <Box>
      <Stack direction="row" sx={{ gap: "10px", mb: 3 }}>
        <TextField
          select
          label="Game"
          value={variant}
          onChange={(e) => setVariant(e.target.value)}
          sx={{ ...fieldSx, minWidth: 150 }}
          slotProps={menuSlotProps}
        >
          <MenuItem value="">Any</MenuItem>
          {definitions.map((def) => (
            <MenuItem key={def.id} value={def.id}>
              {def.name}
            </MenuItem>
          ))}
        </TextField>

        <TextField
          select
          label="Timer"
          value={timeCategory}
          onChange={(e) => setTimeCategory(e.target.value as typeof timeCategory)}
          sx={{ ...fieldSx, minWidth: 130 }}
          slotProps={menuSlotProps}
        >
          <MenuItem value="">Any</MenuItem>
          <MenuItem value="LIGHTNING">Lightning</MenuItem>
          <MenuItem value="QUICK">Quick</MenuItem>
          <MenuItem value="LONG">Long</MenuItem>
        </TextField>
      </Stack>

      {!data ? (
        <Typography variant="body2" sx={{ color: TEXT_MUTED }}>
          Loading…
        </Typography>
      ) : (
        <>
          <RatingSection data={data} />
          <RecordSection data={data} variantPinned={!!variant} timerPinned={!!timeCategory} />
          <EndReasonSection data={data} />
          <GameLengthSection data={data} />
        </>
      )}
    </Box>
  );
}

function RatingSection({ data }: { data: GameStats }) {
  if (!data.ratingPool) {
    return (
      <Section title="Rating">
        <Typography variant="body2" sx={{ color: TEXT_MUTED }}>
          Play a rated game to start tracking your rating.
        </Typography>
      </Section>
    );
  }

  const pool = data.ratingPool;
  const note = pool.autoSelected
    ? `No single pool selected — showing your most-played pool, ${formatVariant(pool.gameDefinitionId)} · ${TimerCategory[pool.timerCategory]}.`
    : `${formatVariant(pool.gameDefinitionId)} · ${TimerCategory[pool.timerCategory]}.`;

  return (
    <Section title="Rating" note={note}>
      <Stack direction="row" sx={{ gap: 3, alignItems: "flex-start" }}>
        <Stack sx={{ gap: 1.75, minWidth: 130, flexShrink: 0 }}>
          <Stat label="Current" value={pool.rating} />
          <Stat label="Peak" value={pool.peakRating} accent />
          <Stat label="Games played" value={pool.gamesPlayed} />
        </Stack>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <RatingTrendChart trend={data.ratingTrend} />
        </Box>
      </Stack>
    </Section>
  );
}

function Stat({ label, value, accent }: { label: string; value: number; accent?: boolean }) {
  return (
    <Box>
      <Typography sx={{ fontSize: "0.68rem", letterSpacing: "0.03em", textTransform: "uppercase", color: TEXT_MUTED }}>
        {label}
      </Typography>
      <Typography
        sx={{
          fontWeight: 700,
          fontSize: "1.35rem",
          color: accent ? ACCENT_BRIGHT : TEXT_PRIMARY,
          fontVariantNumeric: "tabular-nums",
        }}
      >
        {value}
      </Typography>
    </Box>
  );
}

const CHART_W = 520;
const CHART_H = 140;

// "Jan 5" — no year, since the whole trend is one continuous scroll and a
// year rarely adds information at this scale; ties broken by not disambiguating
// at all, which is fine for an axis label rather than a precise timestamp.
const formatAxisDate = (iso: string) => new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric" });

// Shared by Games' and Puzzles' rating sections — both APIs return the same
// {rating, date} shape, so one chart draws either.
function RatingTrendChart({ trend }: { trend: { rating: number; date: string }[] }) {
  if (trend.length < 2) {
    return (
      <Typography variant="body2" sx={{ color: TEXT_MUTED }}>
        Not enough rated games yet for a trend.
      </Typography>
    );
  }
  const ratings = trend.map((p) => p.rating);
  const min = Math.min(...ratings);
  const max = Math.max(...ratings);
  const span = Math.max(1, max - min);
  const coords = trend.map((point, i) => {
    const x = (i / (trend.length - 1)) * CHART_W;
    const y = CHART_H - ((point.rating - min) / span) * (CHART_H - 20) - 10;
    return [x, y] as const;
  });
  const [lastX, lastY] = coords[coords.length - 1];

  // First, last, and (once there's room for it) a middle date — evenly spaced
  // by GAME, not by calendar time, matching the line above it: games aren't
  // evenly spaced in time, and scaling the axis to true dates would bunch or
  // stretch the line in a way that doesn't track the rating curve.
  const midIndex = Math.floor((trend.length - 1) / 2);
  const axisPoints =
    trend.length >= 5
      ? [
          { i: 0, align: "left" as const },
          { i: midIndex, align: "center" as const },
          { i: trend.length - 1, align: "right" as const },
        ]
      : [
          { i: 0, align: "left" as const },
          { i: trend.length - 1, align: "right" as const },
        ];

  return (
    <Box>
      <svg viewBox={`0 0 ${CHART_W} ${CHART_H}`} width="100%" height={CHART_H} preserveAspectRatio="none">
        {[0.25, 0.5, 0.75].map((frac) => (
          <line key={frac} x1={0} y1={CHART_H * frac} x2={CHART_W} y2={CHART_H * frac} stroke={SURFACE_BORDER} strokeWidth={1} />
        ))}
        <polyline
          points={coords.map(([x, y]) => `${x},${y}`).join(" ")}
          fill="none"
          stroke={ACCENT_PRIMARY}
          strokeWidth={2.5}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx={lastX} cy={lastY} r={4} fill={ACCENT_BRIGHT} />
      </svg>
      <Box sx={{ position: "relative", height: 16, mt: 0.25 }}>
        {axisPoints.map(({ i, align }) => (
          <Typography
            key={i}
            sx={{
              position: "absolute",
              top: 0,
              fontSize: "0.65rem",
              color: TEXT_MUTED,
              whiteSpace: "nowrap",
              ...(align === "left" && { left: 0 }),
              ...(align === "right" && { right: 0 }),
              ...(align === "center" && { left: "50%", transform: "translateX(-50%)" }),
            }}
          >
            {formatAxisDate(trend[i].date)}
          </Typography>
        ))}
      </Box>
    </Box>
  );
}

function RecordSection({ data, variantPinned, timerPinned }: { data: GameStats; variantPinned: boolean; timerPinned: boolean }) {
  const total = data.wins + data.losses + data.draws;
  const winRate = total > 0 ? Math.round((data.wins / total) * 100) : 0;

  // "By Game"/"By Timer" would be one 100%-filled bar once that dimension is
  // already pinned by the filter above, so they drop out rather than show a
  // dead chart — only "By Color" always stays, since the filters never cover it.
  const blocks: { title: string; rows: GameStatsCount[]; labelFor: (key: string) => string }[] = [];
  if (!variantPinned) {
    blocks.push({ title: "By Game", rows: data.byVariant, labelFor: formatVariant });
  }
  if (!timerPinned) {
    blocks.push({
      title: "By Timer",
      rows: data.byTimer,
      labelFor: (key) => TimerCategory[key as keyof typeof TimerCategory],
    });
  }
  blocks.push({
    title: "By Color",
    rows: [
      { key: "White", count: data.whiteGames },
      { key: "Black", count: data.blackGames },
    ],
    labelFor: (key) => key,
  });

  return (
    <Section title="Record" note={variantPinned || timerPinned ? undefined : "Combined across every game type and timer."}>
      <Stack direction="row" sx={{ gap: 4, mb: 2.5 }}>
        <RecordStat label="Wins" value={data.wins} color="#7fb87a" />
        <RecordStat label="Losses" value={data.losses} color="#c97a6a" />
        <RecordStat label="Draws" value={data.draws} color={TEXT_SECONDARY} />
        <RecordStat label="Win rate" value={`${winRate}%`} color={ACCENT_BRIGHT} />
      </Stack>
      <Box sx={{ display: "grid", gridTemplateColumns: `repeat(${blocks.length}, minmax(0, 1fr))`, gap: 3 }}>
        {blocks.map((block) => (
          <Box key={block.title}>
            <Typography
              sx={{ fontSize: "0.68rem", letterSpacing: "0.04em", textTransform: "uppercase", color: TEXT_MUTED, mb: 1, fontWeight: 600 }}
            >
              {block.title}
            </Typography>
            {block.rows.map((row) => (
              <BreakdownRow key={row.key} label={block.labelFor(row.key)} count={row.count} max={Math.max(1, ...block.rows.map((r) => r.count))} />
            ))}
          </Box>
        ))}
      </Box>
    </Section>
  );
}

function RecordStat({ label, value, color }: { label: string; value: number | string; color: string }) {
  return (
    <Box>
      <Typography sx={{ fontWeight: 700, fontSize: "1.4rem", color, fontVariantNumeric: "tabular-nums" }}>{value}</Typography>
      <Typography sx={{ fontSize: "0.68rem", letterSpacing: "0.03em", textTransform: "uppercase", color: TEXT_MUTED }}>
        {label}
      </Typography>
    </Box>
  );
}

function BreakdownRow({ label, count, max }: { label: string; count: number; max: number }) {
  return (
    <Stack direction="row" sx={{ alignItems: "center", gap: 1, mb: 0.75 }}>
      <Typography noWrap sx={{ width: 72, flexShrink: 0, fontSize: "0.72rem", color: TEXT_SECONDARY }}>
        {label}
      </Typography>
      <Box sx={{ flex: 1, height: 8, backgroundColor: SURFACE_BLACK, border: `1px solid ${SURFACE_BORDER}` }}>
        <Box
          sx={{
            height: "100%",
            width: `${(count / max) * 100}%`,
            background: `linear-gradient(180deg, ${ACCENT_BRIGHT}, ${ACCENT_PRIMARY})`,
          }}
        />
      </Box>
      <Typography sx={{ width: 26, textAlign: "right", flexShrink: 0, fontSize: "0.7rem", color: TEXT_MUTED, fontVariantNumeric: "tabular-nums" }}>
        {count}
      </Typography>
    </Stack>
  );
}

function EndReasonSection({ data }: { data: GameStats }) {
  const total = data.endReasons.reduce((sum, r) => sum + r.count, 0);
  const sorted = [...data.endReasons].sort((a, b) => b.count - a.count);

  return (
    <Section title="How Games End" note="Combined across every game type and timer.">
      {sorted.length === 0 ? (
        <Typography variant="body2" sx={{ color: TEXT_MUTED }}>
          No finished games yet.
        </Typography>
      ) : (
        <Stack sx={{ gap: 1.1 }}>
          {sorted.map((row) => {
            const pct = total > 0 ? Math.round((row.count / total) * 100) : 0;
            const label = END_REASON_META[row.key as keyof typeof END_REASON_META]?.label ?? formatVariant(row.key);
            return (
              <Stack key={row.key} direction="row" sx={{ alignItems: "center", gap: 1.25 }}>
                <Typography noWrap sx={{ width: 150, flexShrink: 0, fontSize: "0.8rem", color: TEXT_SECONDARY }}>
                  {label}
                </Typography>
                <Box sx={{ flex: 1, height: 10, backgroundColor: SURFACE_BLACK, border: `1px solid ${SURFACE_BORDER}` }}>
                  <Box
                    sx={{
                      height: "100%",
                      width: `${pct}%`,
                      background: `linear-gradient(90deg, #8a6d1f, ${ACCENT_PRIMARY})`,
                    }}
                  />
                </Box>
                <Typography sx={{ width: 40, textAlign: "right", flexShrink: 0, fontSize: "0.78rem", color: TEXT_PRIMARY, fontVariantNumeric: "tabular-nums" }}>
                  {pct}%
                </Typography>
              </Stack>
            );
          })}
        </Stack>
      )}
    </Section>
  );
}

function GameLengthSection({ data }: { data: GameStats }) {
  return (
    <Section title="Game Length" note="Measured in moves (plies), not clock time — comparable across every timer.">
      {!data.gameLength ? (
        <Typography variant="body2" sx={{ color: TEXT_MUTED }}>
          No finished games with move data yet.
        </Typography>
      ) : (
        <Stack direction="row">
          <LengthStat label="Shortest" value={data.gameLength.shortestMoves} />
          <LengthStat label="Average" value={data.gameLength.averageMoves} />
          <LengthStat label="Longest" value={data.gameLength.longestMoves} accent />
        </Stack>
      )}
    </Section>
  );
}

function LengthStat({ label, value, accent }: { label: string; value: number; accent?: boolean }) {
  return (
    <Box
      sx={{
        flex: 1,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        gap: 0.25,
        borderRight: `1px solid ${SURFACE_BORDER}`,
        "&:last-of-type": { borderRight: "none" },
      }}
    >
      <Typography sx={{ fontWeight: 700, fontSize: "1.6rem", color: accent ? ACCENT_BRIGHT : TEXT_PRIMARY, fontVariantNumeric: "tabular-nums" }}>
        {value}
      </Typography>
      <Typography sx={{ fontSize: "0.68rem", letterSpacing: "0.03em", textTransform: "uppercase", color: TEXT_MUTED }}>
        {label}
      </Typography>
      <Typography sx={{ fontSize: "0.65rem", color: "#6b5c47" }}>moves</Typography>
    </Box>
  );
}

const DIFFICULTY_LABEL: Record<number, string> = {
  1: "Beginner",
  2: "Intermediate",
  3: "Expert",
  4: "Master",
  5: "Grandmaster",
};

const PHASE_LABEL: Record<PuzzlePhaseStats["phase"], string> = {
  OPENING: "Opening",
  MIDDLEGAME: "Middlegame",
  ENDGAME: "Endgame",
};

function PuzzlesTab() {
  // Undefined until the first response resolves a default — see the effect
  // below. The dropdown stays on "Loading…" for that one request rather than
  // guessing a difficulty and refetching.
  const [difficulty, setDifficulty] = useState<number | undefined>(undefined);
  const { data } = usePuzzleStats(difficulty);

  // Difficulty is required (unlike Games' Any/Any), so the first load has to
  // land on SOMETHING — the server resolves it (most-played, or Beginner with
  // no history) and this adopts that as the controlled dropdown's value.
  useEffect(() => {
    if (data && difficulty === undefined) {
      setDifficulty(data.difficulty);
    }
  }, [data, difficulty]);

  return (
    <Box>
      <Stack direction="row" sx={{ gap: "10px", mb: 3 }}>
        <TextField
          select
          label="Difficulty"
          value={difficulty ?? ""}
          onChange={(e) => setDifficulty(Number(e.target.value))}
          disabled={difficulty === undefined}
          sx={{ ...fieldSx, minWidth: 170 }}
          slotProps={menuSlotProps}
        >
          {Object.entries(DIFFICULTY_LABEL).map(([level, label]) => (
            <MenuItem key={level} value={level}>
              {label}
            </MenuItem>
          ))}
        </TextField>
      </Stack>

      {!data ? (
        <Typography variant="body2" sx={{ color: TEXT_MUTED }}>
          Loading…
        </Typography>
      ) : (
        <>
          <PuzzleRatingSection data={data} />
          <AcademySection data={data} />
        </>
      )}
    </Box>
  );
}

function PuzzleRatingSection({ data }: { data: PuzzleStats }) {
  return (
    <Section title="Puzzle Rating" note="Fed by both the daily puzzle and Academy sessions — its own timeline, not affected by the difficulty below.">
      <Stack direction="row" sx={{ gap: 3, alignItems: "flex-start" }}>
        <Stack sx={{ gap: 1.75, minWidth: 130, flexShrink: 0 }}>
          <Stat label="Current" value={data.rating} />
          {data.provisional && (
            <Typography sx={{ fontSize: "0.68rem", color: TEXT_MUTED, border: `1px solid #4e4133`, px: 0.75, py: 0.25, width: "fit-content" }}>
              Provisional
            </Typography>
          )}
        </Stack>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <RatingTrendChart trend={data.ratingTrend} />
        </Box>
      </Stack>
    </Section>
  );
}

function AcademySection({ data }: { data: PuzzleStats }) {
  const [expanded, setExpanded] = useState<PuzzlePhaseStats["phase"] | null>(null);

  const note = data.difficultyAutoSelected
    ? `No difficulty chosen — showing your most-played, ${DIFFICULTY_LABEL[data.difficulty]}. Accuracy = solved with zero wrong moves and no hints.`
    : `${DIFFICULTY_LABEL[data.difficulty]} only. Accuracy = solved with zero wrong moves and no hints.`;

  return (
    <Section title="Academy" note={note}>
      <Stack>
        {data.phases.map((phase) => (
          <PhaseRow
            key={phase.phase}
            phase={phase}
            expanded={expanded === phase.phase}
            // Accordion: opening one closes whichever was open, including itself.
            onToggle={() => setExpanded((cur) => (cur === phase.phase ? null : phase.phase))}
          />
        ))}
      </Stack>
    </Section>
  );
}

function PhaseRow({ phase, expanded, onToggle }: { phase: PuzzlePhaseStats; expanded: boolean; onToggle: () => void }) {
  return (
    <Box>
      <Stack
        direction="row"
        onClick={onToggle}
        sx={{ alignItems: "center", gap: 1.5, py: 1.5, borderBottom: `1px solid #3a3128`, cursor: "pointer" }}
      >
        <ChevronRightRoundedIcon
          fontSize="small"
          sx={{ color: ACCENT_PRIMARY, transition: "transform 0.15s ease", transform: expanded ? "rotate(90deg)" : "none" }}
        />
        <Typography sx={{ flex: 1, fontWeight: 700, fontSize: "0.95rem", color: TEXT_PRIMARY }}>
          {PHASE_LABEL[phase.phase]}
        </Typography>
        <RollupStat label="Accuracy" value={phase.accuracyPercent != null ? `${phase.accuracyPercent}%` : "—"} />
        <RollupStat label="Sessions" value={phase.sessionsCompleted} />
      </Stack>
      {expanded && (
        <Box sx={{ pl: 3.5 }}>
          {phase.themes.length === 0 ? (
            <Typography variant="body2" sx={{ color: TEXT_MUTED, py: 1.25 }}>
              No sessions yet at this difficulty.
            </Typography>
          ) : (
            phase.themes.map((theme) => <ThemeRow key={theme.themeKey} theme={theme} />)
          )}
        </Box>
      )}
    </Box>
  );
}

function ThemeRow({ theme }: { theme: PuzzleThemeStats }) {
  return (
    <Stack direction="row" sx={{ alignItems: "center", gap: 1.5, py: 0.9 }}>
      <Typography noWrap sx={{ flex: 1, fontSize: "0.82rem", color: TEXT_SECONDARY }}>
        {theme.label}
      </Typography>
      <RollupStat label="Accuracy" value={theme.accuracyPercent != null ? `${theme.accuracyPercent}%` : "—"} small />
      <RollupStat label="Sessions" value={theme.sessionsCompleted} small />
    </Stack>
  );
}

function RollupStat({ label, value, small }: { label: string; value: number | string; small?: boolean }) {
  return (
    <Box sx={{ display: "flex", flexDirection: "column", alignItems: "flex-end", width: 80, flexShrink: 0 }}>
      <Typography
        sx={{
          fontWeight: 700,
          fontSize: small ? "0.8rem" : "1rem",
          color: small ? TEXT_PRIMARY : ACCENT_BRIGHT,
          fontVariantNumeric: "tabular-nums",
        }}
      >
        {value}
      </Typography>
      <Typography sx={{ fontSize: small ? "0.6rem" : "0.65rem", letterSpacing: "0.03em", textTransform: "uppercase", color: "#6b5c47" }}>
        {label}
      </Typography>
    </Box>
  );
}

const CAL_CELL = 27;
const CAL_GAP = 3;
const DOW_LABELS = ["S", "M", "T", "W", "T", "F", "S"];

function ActivityTab() {
  const { data } = useActivityStats();

  return (
    <Box>
      {!data ? (
        <Typography variant="body2" sx={{ color: TEXT_MUTED }}>
          Loading…
        </Typography>
      ) : (
        <>
          <Stack direction="row" sx={{ gap: 2, mb: 3 }}>
            <ActivityStatCard label="Total Games" value={data.totalGames} />
            <ActivityStatCard label="Total Puzzles" value={data.totalPuzzles} />
            <ActivityStatCard label="Academy Sessions" value={data.academySessions} />
            <ActivityStatCard label="Active Days" value={data.activeDays} />
          </Stack>
          <Section title="Activity" note="This month and the two before it. Hover a day for its games/puzzles breakdown.">
            <ActivityCalendars days={data.days} />
          </Section>
        </>
      )}
    </Box>
  );
}

function ActivityStatCard({ label, value }: { label: string; value: number }) {
  return (
    <GamePanel inset={2} surface={SURFACE_800} sx={{ flex: 1, borderRadius: 0 }}>
      <Typography variant="body2" sx={{ color: TEXT_MUTED }}>
        {label}
      </Typography>
      <Typography variant="h5" sx={{ fontWeight: 700, color: TEXT_PRIMARY, fontVariantNumeric: "tabular-nums" }}>
        {value}
      </Typography>
    </GamePanel>
  );
}

/**
 * Three real calendar months (current + the two before), each cell shaded by
 * that day's combined games+puzzles activity — a proper month grid reads
 * "which day is which" far more clearly than a continuous GitHub-style strip,
 * at the cost of not showing a full year at a glance.
 */
function ActivityCalendars({ days }: { days: ActivityDay[] }) {
  if (days.length === 0) {
    return (
      <Typography variant="body2" sx={{ color: TEXT_MUTED }}>
        No activity yet.
      </Typography>
    );
  }

  const byDate = new Map(days.map((d) => [d.date, d]));
  const max = Math.max(1, ...days.map((d) => d.games + d.puzzles));
  // The server's last entry is "today" (UTC) — the boundary past which a cell
  // is a future day rather than a real zero-activity one.
  const todayStr = days[days.length - 1].date;
  const today = new Date(`${todayStr}T00:00:00Z`);

  const months = [2, 1, 0].map((monthsAgo) => {
    const d = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - monthsAgo, 1));
    return { year: d.getUTCFullYear(), month: d.getUTCMonth() };
  });

  return (
    <Stack direction="row" sx={{ gap: 4 }}>
      {months.map(({ year, month }) => (
        <MonthCalendar key={`${year}-${month}`} year={year} month={month} byDate={byDate} max={max} todayStr={todayStr} />
      ))}
    </Stack>
  );
}

function MonthCalendar({
  year,
  month,
  byDate,
  max,
  todayStr,
}: {
  year: number;
  month: number;
  byDate: Map<string, ActivityDay>;
  max: number;
  todayStr: string;
}) {
  const firstOfMonth = new Date(Date.UTC(year, month, 1));
  const daysInMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const leadingBlanks = firstOfMonth.getUTCDay();
  const monthLabel = firstOfMonth.toLocaleDateString(undefined, { month: "long", year: "numeric", timeZone: "UTC" });

  const cells: (number | null)[] = [...Array(leadingBlanks).fill(null)];
  for (let day = 1; day <= daysInMonth; day++) cells.push(day);

  return (
    <Box>
      <Typography sx={{ fontSize: "0.78rem", fontWeight: 700, color: TEXT_SECONDARY, mb: 1, textAlign: "center" }}>
        {monthLabel}
      </Typography>
      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: `repeat(7, ${CAL_CELL}px)`,
          gap: `${CAL_GAP}px`,
          p: 1,
          border: `1px solid ${SURFACE_BORDER}`,
          backgroundColor: SURFACE_BLACK,
        }}
      >
        {DOW_LABELS.map((label, i) => (
          <Typography key={i} sx={{ fontSize: "0.6rem", color: "#6b5c47", textAlign: "center" }}>
            {label}
          </Typography>
        ))}
        {cells.map((day, i) => {
          if (day == null) {
            return <Box key={i} />;
          }
          const dateStr = `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
          const isFuture = dateStr > todayStr;
          const activity = byDate.get(dateStr) ?? { date: dateStr, games: 0, puzzles: 0 };
          const count = activity.games + activity.puzzles;

          const cell = (
            <Box
              sx={{
                width: CAL_CELL,
                height: CAL_CELL,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: "0.68rem",
                fontVariantNumeric: "tabular-nums",
                backgroundColor: isFuture ? "transparent" : heatColor(count, max),
                border: isFuture ? "1px dashed #3a3128" : "none",
                color: isFuture ? "#4e4133" : heatTextColor(count, max),
              }}
            >
              {day}
            </Box>
          );

          return isFuture ? (
            <Box key={i}>{cell}</Box>
          ) : (
            <Tooltip key={i} title={dayTooltip(activity)}>
              {cell}
            </Tooltip>
          );
        })}
      </Box>
    </Box>
  );
}

function dayTooltip(day: ActivityDay): string {
  if (day.games === 0 && day.puzzles === 0) {
    return `${day.date}: no activity`;
  }
  const games = `${day.games} game${day.games === 1 ? "" : "s"}`;
  const puzzles = `${day.puzzles} puzzle${day.puzzles === 1 ? "" : "s"}`;
  return `${day.date}: ${games}, ${puzzles}`;
}

function heatColor(count: number, max: number): string {
  if (count === 0) return SURFACE_BLACK;
  const ratio = count / max;
  if (ratio > 0.66) return ACCENT_BRIGHT;
  if (ratio > 0.33) return "rgba(224, 191, 106, 0.6)";
  return "rgba(224, 191, 106, 0.3)";
}

function heatTextColor(count: number, max: number): string {
  if (count === 0) return TEXT_MUTED;
  return count / max > 0.66 ? SURFACE_BLACK : TEXT_PRIMARY;
}
