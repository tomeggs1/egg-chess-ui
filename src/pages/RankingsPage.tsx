import { useEffect, useMemo, useState } from "react";
import { Box, CircularProgress, MenuItem, Stack, Tab, Tabs, TextField, Typography } from "@mui/material";
import ChevronLeftRoundedIcon from "@mui/icons-material/ChevronLeftRounded";
import ChevronRightRoundedIcon from "@mui/icons-material/ChevronRightRounded";
import { useAuth } from "../auth/AuthContext";
import { useGameCatalog } from "../data/GameCatalogContext";
import RankingsEmblem from "../assets/images/rankings-large.webp";
import { usePuzzleRankings, useRankings } from "../hooks/useRankings";
import { useXpLeaderboard } from "../hooks/useXp";
import type { PuzzleRankingEntry, RankingSpeed } from "../api/rankings";
import type { XpLeaderboardEntry } from "../api/xp";
import { PlayerAvatar } from "../components/PlayerAvatar";
import { FramedAvatar } from "../components/FramedAvatar";
import { LevelBadge } from "../components/LevelBadge";
import { CountryFlag } from "../components/CountryFlag";
import { GameToggle } from "../components/GameToggle";
import { GameButton } from "../components/GameButton";
import { SmallIcon } from "../components/SmallIcon";
import {
  ACCENT_AMBER,
  ACCENT_BRIGHT,
  ACCENT_PRIMARY,
  SURFACE_800,
  SURFACE_BORDER,
  TEXT_MUTED,
  TEXT_PRIMARY,
  TEXT_SECONDARY,
} from "../constants";

const PAGE_SIZE = 10;

type Board = "games" | "puzzles" | "experience";
// Raster nav icons (SmallIcon). Experience reuses the rankings mark for now.
const BOARD_TABS: { value: Board; label: string; icon: "play" | "puzzle" | "rankings" }[] = [
  { value: "games", label: "Games", icon: "play" },
  { value: "puzzles", label: "Puzzles", icon: "puzzle" },
  { value: "experience", label: "Experience", icon: "rankings" },
];

const BOARD_SUBTITLE: Record<Board, string> = {
  games: "Top players by Glicko rating. Players need at least 5 games in a pool to be ranked.",
  puzzles: "Top solvers by puzzle rating — a skill measure, not a count. Rate 20 puzzles to be ranked.",
  experience: "The most experienced players, by total XP earned across the app.",
};

const SPEED_OPTIONS: { value: RankingSpeed; label: string }[] = [
  { value: "LIGHTNING", label: "Lightning" },
  { value: "QUICK", label: "Quick" },
  { value: "LONG", label: "Long" },
];

// Medal tint for the top three ranks; the rest use the plain text color.
const RANK_COLOR: Record<number, string> = {
  1: "#f5c542",
  2: "#c9ccd4",
  3: "#cd7f32",
};

// A shared grid so the Games header and each row line up: rank, flag, player,
// then the three numeric columns.
const GAMES_ROW_GRID = {
  display: "grid",
  gridTemplateColumns: "56px 34px 1fr 84px 84px 84px",
  alignItems: "center",
  gap: "8px",
  px: "12px",
};

// The Puzzles board: same shape as Games (no speed dimension — puzzles are untimed), with
// "Solved" in place of "Games" since a rated puzzle is counted once, ever.
const PUZZLE_ROW_GRID = GAMES_ROW_GRID;

// The Experience board: rank, player, Title, level, total XP.
const XP_ROW_GRID = {
  display: "grid",
  gridTemplateColumns: "56px 1fr 132px 64px 96px",
  alignItems: "center",
  gap: "8px",
  px: "12px",
};

// Base styling comes from the MuiTextField defaults in theme/muiTheme.ts. As a
// page filter this sits on an opaque surface at its own fixed size.
const fieldSx = {
  minWidth: 220,
  "& .MuiOutlinedInput-root": {
    backgroundColor: SURFACE_800,
    height: 44,
  },
};

/** Shared bordered card the leaderboard rows sit in. */
function BoardCard({ children }: { children: React.ReactNode }) {
  return (
    <Box
      sx={{
        border: `1px solid ${SURFACE_BORDER}`,
        borderRadius: "14px",
        backgroundColor: SURFACE_800,
        overflow: "hidden",
      }}
    >
      {children}
    </Box>
  );
}

/** Prev/Next pager, shown only when there's more than one page. */
function Pager({
  offset,
  count,
  total,
  fetching,
  onOffset,
}: {
  offset: number;
  count: number;
  total: number;
  fetching: boolean;
  onOffset: (next: number) => void;
}) {
  const hasPrev = offset > 0;
  const hasNext = offset + PAGE_SIZE < total;
  if (!hasPrev && !hasNext) return null;
  const rangeStart = total === 0 ? 0 : offset + 1;
  const rangeEnd = offset + count;
  return (
    <Stack direction="row" sx={{ mt: 2, alignItems: "center", justifyContent: "space-between" }}>
      <Typography variant="body2" sx={{ color: TEXT_MUTED }}>
        {fetching ? "Updating…" : `Showing ${rangeStart}–${rangeEnd} of ${total}`}
      </Typography>
      <Stack direction="row" sx={{ gap: 1 }}>
        <GameButton variant="secondary" disabled={!hasPrev} onClick={() => onOffset(Math.max(0, offset - PAGE_SIZE))}>
          <ChevronLeftRoundedIcon />
          Prev
        </GameButton>
        <GameButton variant="secondary" disabled={!hasNext} onClick={() => onOffset(offset + PAGE_SIZE)}>
          Next
          <ChevronRightRoundedIcon />
        </GameButton>
      </Stack>
    </Stack>
  );
}

// --- Games board (Glicko rating) --------------------------------------------

function GamesBoard() {
  const { player } = useAuth();
  const { definitions, loading: catalogLoading } = useGameCatalog();

  const [variant, setVariant] = useState("standard");
  const [speed, setSpeed] = useState<RankingSpeed>("QUICK");
  const [offset, setOffset] = useState(0);

  // Any pool change starts back at the first page.
  useEffect(() => {
    setOffset(0);
  }, [variant, speed]);

  const { data, isLoading, isError, isFetching } = useRankings({ variant, speed, limit: PAGE_SIZE, offset });
  const variantName = useMemo(() => definitions.find((d) => d.id === variant)?.name ?? variant, [definitions, variant]);

  const entries = data?.entries ?? [];
  const total = data?.totalEligible ?? 0;

  return (
    <>
      {/* Pool selectors: variant (dropdown) × speed (toggle). */}
      <Stack direction="row" sx={{ gap: 2, mb: 2, alignItems: "center", flexWrap: "wrap" }}>
        <TextField
          select
          label="Variant"
          value={definitions.some((d) => d.id === variant) ? variant : ""}
          onChange={(e) => setVariant(e.target.value)}
          disabled={catalogLoading}
          sx={fieldSx}
        >
          {definitions.map((d) => (
            <MenuItem key={d.id} value={d.id}>
              {d.name}
            </MenuItem>
          ))}
        </TextField>
        <GameToggle aria-label="Time control" options={SPEED_OPTIONS} value={speed} onChange={setSpeed} />
      </Stack>

      <BoardCard>
        <Box
          sx={{
            ...GAMES_ROW_GRID,
            py: "10px",
            borderBottom: `1px solid ${SURFACE_BORDER}`,
            "& .MuiTypography-root": {
              color: TEXT_MUTED,
              fontSize: "0.72rem",
              fontWeight: 700,
              textTransform: "uppercase",
              letterSpacing: "0.05em",
            },
          }}
        >
          <Typography>Rank</Typography>
          <Typography aria-hidden>{/* flag */}</Typography>
          <Typography>Player</Typography>
          <Typography sx={{ textAlign: "right" }}>Rating</Typography>
          <Typography sx={{ textAlign: "right" }}>Games</Typography>
          <Typography sx={{ textAlign: "right" }}>Peak</Typography>
        </Box>

        {isLoading ? (
          <Stack sx={{ alignItems: "center", py: 6 }}>
            <CircularProgress size={28} sx={{ color: ACCENT_PRIMARY }} />
          </Stack>
        ) : isError ? (
          <Typography sx={{ color: TEXT_SECONDARY, textAlign: "center", py: 6 }}>
            Couldn't load rankings. Please try again.
          </Typography>
        ) : entries.length === 0 ? (
          <Typography sx={{ color: TEXT_SECONDARY, textAlign: "center", py: 6 }}>
            No ranked players yet in {variantName} · {SPEED_OPTIONS.find((o) => o.value === speed)?.label}. Play at
            least 5 games in this pool to appear.
          </Typography>
        ) : (
          entries.map((entry) => {
            const isMe = player?.username === entry.username;
            return (
              <Box
                key={entry.playerId}
                sx={{
                  ...GAMES_ROW_GRID,
                  py: "10px",
                  borderBottom: `1px solid ${SURFACE_BORDER}`,
                  "&:last-of-type": { borderBottom: "none" },
                  backgroundColor: isMe ? "rgba(201,162,39,0.12)" : "transparent",
                }}
              >
                <Typography sx={{ fontWeight: 700, color: RANK_COLOR[entry.rank] ?? TEXT_SECONDARY }}>
                  {entry.rank}
                </Typography>
                <Box sx={{ display: "flex", justifyContent: "center" }}>
                  <CountryFlag country={entry.country} />
                </Box>
                <Stack direction="row" sx={{ alignItems: "center", gap: 1.25, minWidth: 0 }}>
                  <PlayerAvatar username={entry.username} avatarKey={entry.avatarKey} size={30} rim />
                  <Typography
                    sx={{
                      color: TEXT_PRIMARY,
                      fontWeight: isMe ? 700 : 500,
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      whiteSpace: "nowrap",
                    }}
                  >
                    {entry.username}
                    {isMe && (
                      <Box component="span" sx={{ color: ACCENT_PRIMARY, fontWeight: 600, ml: 0.75 }}>
                        (you)
                      </Box>
                    )}
                  </Typography>
                </Stack>
                <Typography sx={{ textAlign: "right", color: TEXT_PRIMARY, fontWeight: 700 }}>
                  {entry.rating}
                </Typography>
                <Typography sx={{ textAlign: "right", color: TEXT_SECONDARY }}>{entry.gamesPlayed}</Typography>
                <Typography sx={{ textAlign: "right", color: ACCENT_AMBER }}>{entry.peakRating}</Typography>
              </Box>
            );
          })
        )}
      </BoardCard>

      <Pager offset={offset} count={entries.length} total={total} fetching={isFetching} onOffset={setOffset} />
    </>
  );
}

// --- Experience board (total XP) --------------------------------------------

function XpRow({ entry, isMe, separated }: { entry: XpLeaderboardEntry; isMe: boolean; separated?: boolean }) {
  return (
    <Box
      sx={{
        ...XP_ROW_GRID,
        py: "10px",
        borderBottom: `1px solid ${SURFACE_BORDER}`,
        "&:last-of-type": { borderBottom: "none" },
        // A separated "your rank" row (when you're off the current page) gets a
        // heavier top rule so it reads as pinned rather than part of the list.
        borderTop: separated ? `2px solid ${SURFACE_BORDER}` : undefined,
        backgroundColor: isMe ? "rgba(201,162,39,0.12)" : "transparent",
      }}
    >
      <Typography sx={{ fontWeight: 700, color: RANK_COLOR[entry.rank] ?? TEXT_SECONDARY }}>{entry.rank}</Typography>
      <Stack direction="row" sx={{ alignItems: "center", gap: 1.25, minWidth: 0, height: "50px" }}>
        {/* Full Title frame — this is the XP ladder, so the ring earns its place.
            Footprint 52 → ~25px face; rows run a touch taller than the Games tab. */}
        <FramedAvatar username={entry.username} avatarKey={entry.avatarKey} title={entry.title} size={84} />
        <Typography
          sx={{
            color: TEXT_PRIMARY,
            fontWeight: isMe ? 700 : 500,
            overflow: "hidden",
            textOverflow: "ellipsis",
            whiteSpace: "nowrap",
          }}
        >
          {entry.username}
          {isMe && (
            <Box component="span" sx={{ color: ACCENT_PRIMARY, fontWeight: 600, ml: 0.75 }}>
              (you)
            </Box>
          )}
        </Typography>
      </Stack>
      <Typography noWrap sx={{ color: ACCENT_PRIMARY, fontWeight: 600 }}>
        {entry.title}
      </Typography>
      <Stack direction="row" sx={{ alignItems: "center", justifyContent: "flex-end", gap: 0.75 }}>
        <LevelBadge level={entry.level} size={22} />
      </Stack>
      <Typography sx={{ textAlign: "right", color: TEXT_PRIMARY, fontWeight: 700, fontVariantNumeric: "tabular-nums" }}>
        {entry.totalXp.toLocaleString()}
      </Typography>
    </Box>
  );
}

function ExperienceBoard() {
  const { player } = useAuth();
  const [offset, setOffset] = useState(0);
  const { data, isLoading, isError, isFetching } = useXpLeaderboard({ limit: PAGE_SIZE, offset });

  const entries = data?.entries ?? [];
  const total = data?.total ?? 0;
  const me = data?.me ?? null;
  const meOnPage = me != null && entries.some((e) => e.playerId === me.playerId);

  return (
    <>
      <BoardCard>
        <Box
          sx={{
            ...XP_ROW_GRID,
            py: "10px",
            borderBottom: `1px solid ${SURFACE_BORDER}`,
            "& .MuiTypography-root": {
              color: TEXT_MUTED,
              fontSize: "0.72rem",
              fontWeight: 700,
              textTransform: "uppercase",
              letterSpacing: "0.05em",
            },
          }}
        >
          <Typography>Rank</Typography>
          <Typography>Player</Typography>
          <Typography>Title</Typography>
          <Typography sx={{ textAlign: "right" }}>Level</Typography>
          <Typography sx={{ textAlign: "right" }}>XP</Typography>
        </Box>

        {isLoading ? (
          <Stack sx={{ alignItems: "center", py: 6 }}>
            <CircularProgress size={28} sx={{ color: ACCENT_PRIMARY }} />
          </Stack>
        ) : isError ? (
          <Typography sx={{ color: TEXT_SECONDARY, textAlign: "center", py: 6 }}>
            Couldn't load the Experience leaderboard. Please try again.
          </Typography>
        ) : entries.length === 0 ? (
          <Typography sx={{ color: TEXT_SECONDARY, textAlign: "center", py: 6 }}>
            No one has earned XP yet. Play a game or solve the daily puzzle to get on the board.
          </Typography>
        ) : (
          <>
            {entries.map((entry) => (
              <XpRow key={entry.playerId} entry={entry} isMe={player?.username === entry.username} />
            ))}
            {/* Your standing, pinned below when you're outside this page. */}
            {me && !meOnPage && <XpRow entry={me} isMe separated />}
          </>
        )}
      </BoardCard>

      <Pager offset={offset} count={entries.length} total={total} fetching={isFetching} onOffset={setOffset} />
    </>
  );
}

// --- Puzzles board (puzzle skill rating) ------------------------------------

function PuzzleRow({ entry, isMe, separated }: { entry: PuzzleRankingEntry; isMe: boolean; separated?: boolean }) {
  // rank 0 means "not on this board yet" — the server's signal that the player hasn't reached
  // the rated-puzzle floor. A dash is honest where a number would imply a standing.
  const ranked = entry.rank > 0;
  return (
    <Box
      sx={{
        ...PUZZLE_ROW_GRID,
        py: "10px",
        borderBottom: `1px solid ${SURFACE_BORDER}`,
        "&:last-of-type": { borderBottom: "none" },
        borderTop: separated ? `2px solid ${SURFACE_BORDER}` : undefined,
        backgroundColor: isMe ? "rgba(201,162,39,0.12)" : "transparent",
      }}
    >
      <Typography sx={{ fontWeight: 700, color: ranked ? (RANK_COLOR[entry.rank] ?? TEXT_SECONDARY) : TEXT_MUTED }}>
        {ranked ? entry.rank : "—"}
      </Typography>
      <Box sx={{ display: "flex", justifyContent: "center" }}>
        <CountryFlag country={entry.country} />
      </Box>
      <Stack direction="row" sx={{ alignItems: "center", gap: 1.25, minWidth: 0 }}>
        <PlayerAvatar username={entry.username} avatarKey={entry.avatarKey} size={30} rim />
        <Typography
          sx={{
            color: TEXT_PRIMARY,
            fontWeight: isMe ? 700 : 500,
            overflow: "hidden",
            textOverflow: "ellipsis",
            whiteSpace: "nowrap",
          }}
        >
          {entry.username}
          {isMe && (
            <Box component="span" sx={{ color: ACCENT_PRIMARY, fontWeight: 600, ml: 0.75 }}>
              (you)
            </Box>
          )}
        </Typography>
      </Stack>
      <Typography sx={{ textAlign: "right", color: TEXT_PRIMARY, fontWeight: 700, fontVariantNumeric: "tabular-nums" }}>
        {entry.rating}
      </Typography>
      <Typography sx={{ textAlign: "right", color: TEXT_SECONDARY, fontVariantNumeric: "tabular-nums" }}>
        {entry.puzzlesRated}
      </Typography>
      <Typography sx={{ textAlign: "right", color: ACCENT_AMBER, fontVariantNumeric: "tabular-nums" }}>
        {entry.peakRating}
      </Typography>
    </Box>
  );
}

function PuzzlesBoard() {
  const { player } = useAuth();
  const [offset, setOffset] = useState(0);
  const { data, isLoading, isError, isFetching } = usePuzzleRankings({ limit: PAGE_SIZE, offset });

  const entries = data?.entries ?? [];
  const total = data?.totalEligible ?? 0;
  const floor = data?.minRatedPuzzles ?? 0;
  const me = data?.me ?? null;
  const meOnPage = me != null && entries.some((e) => e.playerId === me.playerId);

  return (
    <>
      <BoardCard>
        <Box
          sx={{
            ...PUZZLE_ROW_GRID,
            py: "10px",
            borderBottom: `1px solid ${SURFACE_BORDER}`,
            "& .MuiTypography-root": {
              color: TEXT_MUTED,
              fontSize: "0.72rem",
              fontWeight: 700,
              textTransform: "uppercase",
              letterSpacing: "0.05em",
            },
          }}
        >
          <Typography>Rank</Typography>
          <Typography aria-hidden>{/* flag */}</Typography>
          <Typography>Player</Typography>
          <Typography sx={{ textAlign: "right" }}>Rating</Typography>
          <Typography sx={{ textAlign: "right" }}>Solved</Typography>
          <Typography sx={{ textAlign: "right" }}>Peak</Typography>
        </Box>

        {isLoading ? (
          <Stack sx={{ alignItems: "center", py: 6 }}>
            <CircularProgress size={28} sx={{ color: ACCENT_PRIMARY }} />
          </Stack>
        ) : isError ? (
          <Typography sx={{ color: TEXT_SECONDARY, textAlign: "center", py: 6 }}>
            Couldn't load the puzzle leaderboard. Please try again.
          </Typography>
        ) : entries.length === 0 ? (
          <Typography sx={{ color: TEXT_SECONDARY, textAlign: "center", py: 6 }}>
            No ranked solvers yet. Rate {floor} puzzles in the Daily Puzzle or the Puzzle Academy to appear.
          </Typography>
        ) : (
          <>
            {entries.map((entry) => (
              <PuzzleRow key={entry.playerId} entry={entry} isMe={player?.username === entry.username} />
            ))}
            {/* Your standing, pinned below when you're outside this page — including when
                you're not yet ranked, which is when you most want to see the gap. */}
            {me && !meOnPage && <PuzzleRow entry={me} isMe separated />}
          </>
        )}
      </BoardCard>

      {/* Only when the caller is short of the floor: the pinned row above shows a dash for the
          rank, and a dash on its own doesn't say why. */}
      {me != null && me.rank === 0 && (
        <Typography variant="body2" sx={{ color: TEXT_MUTED, mt: 1.5 }}>
          Your rating is provisional — {me.puzzlesRated} of {floor} rated puzzles. It'll settle as you solve more,
          and you'll join the board at {floor}.
        </Typography>
      )}

      <Pager offset={offset} count={entries.length} total={total} fetching={isFetching} onOffset={setOffset} />
    </>
  );
}

export default function RankingsPage() {
  const [board, setBoard] = useState<Board>("games");

  return (
    <Box sx={{ maxWidth: 720 }}>
      {/* Decorative — the heading beside it already names the page, so alt=""
          stops screen readers announcing "Rankings" twice. */}
      <Stack direction="row" sx={{ alignItems: "center", gap: 2 }}>
        <Box
          component="img"
          src={RankingsEmblem}
          alt=""
          aria-hidden
          sx={{ width: 72, height: 72, flexShrink: 0, objectFit: "contain", display: "block" }}
        />
        <Box>
          <Typography variant="h4" sx={{ fontWeight: 700, color: TEXT_PRIMARY }}>
            Rankings
          </Typography>
          <Typography variant="body2" sx={{ color: TEXT_SECONDARY, mt: 0.5 }}>
            {BOARD_SUBTITLE[board]}
          </Typography>
        </Box>
      </Stack>

      {/* Which leaderboard — top-level sections, so tabs rather than a filter toggle. */}
      <Tabs
        value={board}
        onChange={(_, v: Board) => setBoard(v)}
        aria-label="Leaderboard"
        sx={{
          mt: 3,
          mb: 2,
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
            // Brightest in the middle, fading out to the edges.
            background: `linear-gradient(90deg, transparent 0%, ${ACCENT_PRIMARY} 28%, ${ACCENT_BRIGHT} 50%, ${ACCENT_PRIMARY} 72%, transparent 100%)`,
            // A small caret centred on the bar, pointing up at the active tab.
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
        {BOARD_TABS.map((t) => (
          <Tab
            key={t.value}
            value={t.value}
            label={t.label}
            iconPosition="start"
            icon={<SmallIcon name={t.icon} size={22} />}
          />
        ))}
      </Tabs>

      {board === "games" && <GamesBoard />}
      {board === "puzzles" && <PuzzlesBoard />}
      {board === "experience" && <ExperienceBoard />}
    </Box>
  );
}
