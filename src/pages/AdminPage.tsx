import { useState } from "react";
import { Link as RouterLink } from "react-router-dom";
import { Box, CircularProgress, Stack, Typography } from "@mui/material";
import { GamePanel } from "../components/GamePanel";
import { GameToggle, type GameToggleOption } from "../components/GameToggle";
import { useAdminActiveGames, useAdminFeedback, useAdminPlayers } from "../hooks/useAdmin";
import type { AdminFeedback, AdminPlayer, FeedbackType } from "../api/admin";
import type { GameSummary } from "../api/games";
import {
  ACCENT_BRIGHT,
  ACCENT_PRIMARY,
  COLOR_ERROR,
  COLOR_SUCCESS,
  COLOR_WARNING,
  RADIUS,
  SURFACE_800,
  SURFACE_900,
  TEXT_MUTED,
  TEXT_PRIMARY,
  TEXT_SECONDARY,
} from "../constants";

type Tab = "players" | "games" | "feedback";

const TABS: ReadonlyArray<GameToggleOption<Tab>> = [
  { value: "players", label: "Players" },
  { value: "games", label: "Active Games" },
  { value: "feedback", label: "Feedback" },
];

const FEEDBACK_COLOR: Record<FeedbackType, string> = {
  BUG: COLOR_ERROR,
  SUGGESTION: COLOR_WARNING,
  COMPLIMENT: COLOR_SUCCESS,
};

function formatDateTime(iso: string | null): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function Row({ children }: { children: React.ReactNode }) {
  return (
    <Box
      sx={{
        p: 1.5,
        borderRadius: `${RADIUS.md}px`,
        background: `linear-gradient(${SURFACE_800}, ${SURFACE_900})`,
      }}
    >
      {children}
    </Box>
  );
}

function PlayerRow({ player }: { player: AdminPlayer }) {
  return (
    <Row>
      <Stack direction="row" sx={{ alignItems: "center", gap: 1.5, flexWrap: "wrap" }}>
        <Typography sx={{ color: TEXT_PRIMARY, fontWeight: 600, minWidth: 140 }}>{player.username}</Typography>
        <Typography sx={{ color: TEXT_SECONDARY, fontSize: "0.85rem", flex: 1 }}>
          {player.email ?? "—"}
        </Typography>
        {player.admin && (
          <Typography sx={{ color: ACCENT_BRIGHT, fontSize: "0.75rem", fontWeight: 700 }}>ADMIN</Typography>
        )}
        {player.bot && <Typography sx={{ color: TEXT_MUTED, fontSize: "0.75rem", fontWeight: 700 }}>BOT</Typography>}
        <Typography sx={{ color: TEXT_MUTED, fontSize: "0.8rem" }}>
          Joined {formatDateTime(player.createdAt)}
        </Typography>
        <Typography sx={{ color: TEXT_MUTED, fontSize: "0.8rem" }}>
          Last seen {formatDateTime(player.lastSeenAt)}
        </Typography>
      </Stack>
    </Row>
  );
}

function ActiveGameRow({ game }: { game: GameSummary }) {
  return (
    <Row>
      <Box component={RouterLink} to={`/game/${game.id}`} sx={{ textDecoration: "none", display: "block" }}>
        <Stack direction="row" sx={{ alignItems: "center", gap: 1.5, flexWrap: "wrap" }}>
          <Typography sx={{ color: TEXT_PRIMARY, fontWeight: 600 }}>
            {game.whiteUsername} <span style={{ color: TEXT_MUTED }}>vs</span> {game.blackUsername}
          </Typography>
          <Typography sx={{ color: TEXT_SECONDARY, fontSize: "0.85rem" }}>{game.timeCategory}</Typography>
          <Typography sx={{ color: TEXT_SECONDARY, fontSize: "0.85rem" }}>
            {game.rated ? "Rated" : "Casual"}
          </Typography>
          <Typography sx={{ color: TEXT_MUTED, fontSize: "0.8rem" }}>
            Started {formatDateTime(game.createdAt)}
          </Typography>
        </Stack>
      </Box>
    </Row>
  );
}

function FeedbackRow({ item }: { item: AdminFeedback }) {
  return (
    <Row>
      <Stack sx={{ gap: 0.5 }}>
        <Stack direction="row" sx={{ alignItems: "center", gap: 1.5, flexWrap: "wrap" }}>
          <Typography sx={{ color: FEEDBACK_COLOR[item.type], fontWeight: 700, fontSize: "0.75rem" }}>
            {item.type}
          </Typography>
          <Typography sx={{ color: TEXT_PRIMARY, fontWeight: 600 }}>{item.username}</Typography>
          <Typography sx={{ color: TEXT_MUTED, fontSize: "0.8rem" }}>{formatDateTime(item.createdAt)}</Typography>
        </Stack>
        <Typography sx={{ color: TEXT_SECONDARY, whiteSpace: "pre-wrap" }}>{item.message}</Typography>
        {item.page && (
          <Typography sx={{ color: TEXT_MUTED, fontSize: "0.75rem" }}>
            {item.page}
            {item.gameId ? ` · game ${item.gameId}` : ""}
            {item.userAgent ? ` · ${item.userAgent}` : ""}
          </Typography>
        )}
      </Stack>
    </Row>
  );
}

function TabBody<T>({
  isLoading,
  isError,
  items,
  emptyLabel,
  render,
}: {
  isLoading: boolean;
  isError: boolean;
  items: T[] | undefined;
  emptyLabel: string;
  render: (item: T) => React.ReactNode;
}) {
  if (isLoading) {
    return (
      <Box sx={{ display: "flex", justifyContent: "center", py: 6 }}>
        <CircularProgress sx={{ color: ACCENT_PRIMARY }} />
      </Box>
    );
  }
  if (isError) {
    return <Typography sx={{ color: TEXT_SECONDARY, py: 4 }}>Couldn&rsquo;t load this — try again.</Typography>;
  }
  if (!items || items.length === 0) {
    return <Typography sx={{ color: TEXT_MUTED, py: 4 }}>{emptyLabel}</Typography>;
  }
  return (
    <Stack direction="column" sx={{ gap: "8px" }}>
      {items.map((item, i) => (
        <Box key={i}>{render(item)}</Box>
      ))}
    </Stack>
  );
}

export default function AdminPage() {
  const [tab, setTab] = useState<Tab>("players");
  const players = useAdminPlayers();
  const activeGames = useAdminActiveGames();
  const feedback = useAdminFeedback();

  return (
    <Box sx={{ maxWidth: 820 }}>
      <Typography variant="h4" sx={{ fontWeight: 700, color: TEXT_PRIMARY, mb: 2 }}>
        Admin
      </Typography>

      <GameToggle aria-label="Admin view" options={TABS} value={tab} onChange={setTab} />

      <GamePanel inset={3} surface={SURFACE_800} sx={{ borderRadius: 0, my: 2 }}>
        {tab === "players" && (
          <TabBody
            isLoading={players.isLoading}
            isError={players.isError}
            items={players.data}
            emptyLabel="No players found."
            render={(player: AdminPlayer) => <PlayerRow player={player} />}
          />
        )}
        {tab === "games" && (
          <TabBody
            isLoading={activeGames.isLoading}
            isError={activeGames.isError}
            items={activeGames.data}
            emptyLabel="No games in progress."
            render={(game: GameSummary) => <ActiveGameRow game={game} />}
          />
        )}
        {tab === "feedback" && (
          <TabBody
            isLoading={feedback.isLoading}
            isError={feedback.isError}
            items={feedback.data}
            emptyLabel="No feedback submitted yet."
            render={(item: AdminFeedback) => <FeedbackRow item={item} />}
          />
        )}
      </GamePanel>
    </Box>
  );
}
