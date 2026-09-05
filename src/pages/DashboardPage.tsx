import { useState } from "react";
import { Link as RouterLink, useNavigate } from "react-router-dom";
import { Box, Stack, Typography } from "@mui/material";
import { useAuth } from "../auth/AuthContext";
import { useRecentGames } from "../hooks/useGameHistory";
import { useDailyStreak } from "../hooks/useDailyPuzzle";
import { useXp } from "../hooks/useXp";
import type { GameSummary } from "../api/games";
import { GameHistoryRow } from "../components/GameHistoryRow";
import { RatingStepperCard } from "../components/RatingStepperCard";
import { BotMasteryCard } from "../components/BotMasteryCard";
import { AcademyMasteryCard } from "../components/AcademyMasteryCard";
import { PlayerAvatar } from "../components/PlayerAvatar";
import { FramedAvatar } from "../components/FramedAvatar";
import { GamePanel } from "../components/GamePanel";
import { GameButton } from "../components/GameButton";
import { SmallIcon } from "../components/SmallIcon";
import StartGameDialog from "../components/StartGameDialog";
import { OpponentType } from "../data/types";
import {
  ACCENT_BRIGHT,
  ACCENT_PRIMARY,
  APP_NAME,
  SURFACE_800,
  SURFACE_ATTENTION,
  TEXT_MUTED,
  TEXT_PRIMARY,
  TEXT_SECONDARY,
} from "../constants";

/**
 * Games still running. Derived from the history the dashboard already fetches —
 * GameSummary carries `status`, so this needs no new endpoint.
 *
 * Sits above everything but the greeting. An unfinished game is the most
 * valuable thing this page can surface: it is the one item with a clock
 * attached, and forgetting about it can lose the game on time.
 */
function ResumePanel({ games, me, onResume }: { games: GameSummary[]; me: string; onResume: (id: number) => void }) {
  return (
    <GamePanel
      inset={2}
      surface={SURFACE_ATTENTION}
      // 700, matching the puzzle slot and the history below — every block on
      // this page shares one left column even though the container allows 920.
      // Emphasis here comes from the warmed fill and the position, not width.
      sx={{ borderRadius: 0, mb: 3, maxWidth: 700 }}
    >
      <Typography variant="body2" sx={{ color: ACCENT_BRIGHT, fontWeight: 600, mb: 1.5 }}>
        {games.length === 1 ? "You have a game in progress" : `You have ${games.length} games in progress`}
      </Typography>
      <Stack direction="column" sx={{ gap: 1 }}>
        {games.map((g) => {
          const opponent = g.whiteUsername === me ? g.blackUsername : g.whiteUsername;
          return (
            <Stack key={g.id} direction="row" sx={{ alignItems: "center", justifyContent: "space-between", gap: 2 }}>
              <Typography sx={{ color: TEXT_PRIMARY }}>vs {opponent}</Typography>
              <GameButton size="small" variant="primary" onClick={() => onResume(g.id)}>
                Resume
              </GameButton>
            </Stack>
          );
        })}
      </Stack>
    </GamePanel>
  );
}

/**
 * The daily puzzle, as a PERMANENT slot.
 *
 * Deliberately not gated on having a streak. Streak 0 is exactly the state of
 * both a new player and a lapsed one — the two who most need the nudge — and a
 * panel that comes and goes also makes the page change shape around state the
 * player cannot see. The slot always renders; only its content moves.
 *
 * The urgent case is the third one: a live streak with today still unsolved. A
 * streak-gated panel would hide precisely that, because it fires before the
 * player has solved anything today.
 *
 * `currentStreak: 0` cannot distinguish "never played" from "played, broke it",
 * so both get the plain invitation. Telling them apart needs the history
 * endpoint, and it is not worth a second request for a wording change.
 */
function DailyPuzzleSlot({
  streak,
  loading,
  onSolve,
}: {
  streak?: { currentStreak: number; todaySolved: boolean };
  loading: boolean;
  onSolve: () => void;
}) {
  const solved = streak?.todaySolved ?? false;
  const days = streak?.currentStreak ?? 0;
  const atRisk = !loading && !solved && days > 0;

  const line = loading
    ? "Daily puzzle"
    : solved
      ? days > 1
        ? `Solved today — ${days} day streak`
        : "Solved today"
      : atRisk
        ? `Your ${days} day streak ends tonight`
        : "A new puzzle every day";

  return (
    <GamePanel
      inset={2}
      // Only the at-risk state raises its voice. If every state were warmed,
      // the urgent one would not read as urgent.
      surface={atRisk ? SURFACE_ATTENTION : SURFACE_800}
      // 700 to line up with the history below it — GameHistoryRow caps itself
      // there and the section header matches, so that is the page's real
      // content width even though the container allows 920.
      sx={{ borderRadius: 0, mb: 4, maxWidth: 700 }}
    >
      <Stack direction="row" sx={{ alignItems: "center", justifyContent: "space-between", gap: 2, flexWrap: "wrap" }}>
        <Stack direction="row" sx={{ alignItems: "center", gap: 1.5 }}>
          <SmallIcon name="puzzle" size={32} />
          <Box>
            <Typography sx={{ color: TEXT_PRIMARY, fontWeight: 700 }}>Daily Puzzle</Typography>
            <Typography variant="body2" sx={{ color: atRisk ? ACCENT_BRIGHT : TEXT_SECONDARY }}>
              {line}
            </Typography>
          </Box>
        </Stack>
        {/* Solved already: still reachable, but it stops competing. */}
        <GameButton variant={solved ? "secondary" : "primary"} onClick={onSolve}>
          {solved ? "Review" : "Solve"}
        </GameButton>
      </Stack>
    </GamePanel>
  );
}

/**
 * Shown in place of "Recent games" when there are none.
 *
 * The empty dashboard was empty because every block on it was conditional on
 * history, so a player with none saw the greeting and nothing else. The fix is
 * not to decorate the gap — their stats are all zeros — but to put something
 * to DO in the slot their history will eventually fill.
 */
function FirstGameCta({ onStart }: { onStart: () => void }) {
  return (
    <GamePanel inset={3} surface={SURFACE_800} sx={{ borderRadius: 0, textAlign: "center", maxWidth: 700 }}>
      <Typography variant="h6" sx={{ fontWeight: 700, color: TEXT_PRIMARY }}>
        No games yet
      </Typography>
      <Typography variant="body2" sx={{ color: TEXT_SECONDARY, mt: 0.5, mb: 2 }}>
        Challenge a friend to your first game, and it will show up here.
      </Typography>
      <GameButton variant="primary" onClick={onStart}>
        <SmallIcon name="play" />
        Play Now
      </GameButton>
    </GamePanel>
  );
}

function StatCard({ label, value }: { label: string; value: string | number }) {
  return (
    <GamePanel
      // The frame already clears ~17-19px; this is the extra room, standing in
      // for the p:2 the bordered card used.
      inset={2}
      surface={SURFACE_800}
      sx={{
        minWidth: 150,
        // Square, because the gilt corner scrolls are — a radius pulls the
        // surface away from them and shows the page through the gap.
        borderRadius: 0,
      }}
    >
      <Typography variant="body2" sx={{ color: TEXT_MUTED }}>
        {label}
      </Typography>
      <Typography variant="h5" sx={{ fontWeight: 700, color: TEXT_PRIMARY }}>
        {value}
      </Typography>
    </GamePanel>
  );
}

export default function DashboardPage() {
  const { player } = useAuth();
  const navigate = useNavigate();
  const [startGameOpen, setStartGameOpen] = useState(false);
  // 6, not 5: an unfinished game is split out of this list into its own panel,
  // so fetching only 5 could leave the history section a game short.
  const { data: recentGames } = useRecentGames(6);
  const { data: streak, isLoading: streakLoading } = useDailyStreak(true);
  const { data: xp } = useXp(true);

  // The history endpoint returns in-progress games too, so the split happens
  // here rather than in a second request. Finished games go to the list;
  // running ones get lifted to the top. Without the split a live game would
  // render as a GameHistoryRow, which reports a result it does not have yet.
  const active = (recentGames ?? []).filter((g) => g.status === "ACTIVE");
  const finished = (recentGames ?? []).filter((g) => g.status !== "ACTIVE").slice(0, 5);
  const neverPlayed = (recentGames ?? []).length === 0;

  // RequireAuth already held this route until the session resolved and
  // redirected if there was none, so this only narrows `player` for TypeScript.
  if (!player) {
    return null;
  }

  return (
    <Box sx={{ maxWidth: 920 }}>
      <Stack direction="row" sx={{ alignItems: "center", gap: 0, mb: 3 }}>
        {/* The other pages use a commissioned emblem here. This one greets the
            player by name, so their own avatar is the subject — shown in their
            full Title frame (a hero spot, and the Title is already on the XP
            query). No glow: the dashboard is a dark surface.

            The layout box is pinned to the standard 72px header-emblem height so
            the title lines up with every other page; the framed medallion renders
            larger and overflows vertically into the header whitespace rather than
            pushing the title down. Falls back to the rimmed avatar until the
            Title loads. */}
        <Box
          sx={{
            width: 110,
            height: 72,
            flexShrink: 0,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            overflow: "visible",
            marginLeft: "-19px", // center the 110px avatar in the 72px box
          }}
        >
          {xp?.title ? (
            <FramedAvatar username={player.username} avatarKey={player.avatarKey} title={xp.title} size={130} />
          ) : (
            <PlayerAvatar username={player.username} avatarKey={player.avatarKey} size={72} title="" rim />
          )}
        </Box>
        <Box>
          <Typography variant="h4" sx={{ fontWeight: 700, color: TEXT_PRIMARY }}>
            Welcome back, {player.username}
          </Typography>
          <Typography variant="body2" sx={{ color: TEXT_SECONDARY, mt: 0.5 }}>
            Here's your {APP_NAME} dashboard.
          </Typography>
        </Box>
      </Stack>

      {active.length > 0 && (
        <ResumePanel games={active} me={player.username} onResume={(id) => navigate(`/game/${id}`)} />
      )}

      <Stack direction="row" sx={{ gap: "16px", flexWrap: "wrap", mb: 4 }}>
        <RatingStepperCard />
        <BotMasteryCard />
        <AcademyMasteryCard />
        <StatCard label="Member since" value={new Date(player.createdAt).toLocaleDateString()} />
      </Stack>

      <DailyPuzzleSlot streak={streak} loading={streakLoading} onSolve={() => navigate("/puzzles/daily")} />

      {/* Either the history or an invitation to create some — never a heading
          with nothing under it, which is what made this page look abandoned. */}
      {neverPlayed ? (
        <FirstGameCta onStart={() => setStartGameOpen(true)} />
      ) : (
        finished.length > 0 && (
          <Box>
            <Stack
              direction="row"
              sx={{ alignItems: "center", justifyContent: "space-between", mb: 2, width: "700px" }}
            >
              <Typography variant="h6" sx={{ fontWeight: 700, color: TEXT_PRIMARY }}>
                Recent games
              </Typography>
              <RouterLink to="/play/history" style={{ textDecoration: "none", color: ACCENT_PRIMARY, fontSize: 14 }}>
                View all
              </RouterLink>
            </Stack>
            <Stack direction="column" sx={{ gap: "8px" }}>
              {finished.map((game) => (
                <GameHistoryRow key={game.id} game={game} perspective={player.username} />
              ))}
            </Stack>
          </Box>
        )
      )}

      <StartGameDialog open={startGameOpen} onClose={() => setStartGameOpen(false)} opponentType={OpponentType.HUMAN} />
    </Box>
  );
}
