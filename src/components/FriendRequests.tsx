import { useEffect, useState } from "react";
import {
  Box,
  Chip,
  CircularProgress,
  Divider,
  InputAdornment,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import {
  useAcceptRequest,
  useDeclineRequest,
  useIncomingRequests,
  useOutgoingRequests,
  usePlayerSearch,
  useRemoveFriendship,
  useSendFriendRequest,
} from "../hooks/useFriends";
import type { FriendshipResponse, PlayerSearchResult } from "../api/friends";
import { Icon } from "../icons";
import { GameButton } from "./GameButton";
import { PlayerBadge } from "./PlayerBadge";
import {
  ACCENT_PRIMARY,
  COLOR_SUCCESS,
  SURFACE_BORDER,
  TEXT_MUTED,
  TEXT_SECONDARY,
} from "../constants";

// A row: player on the left, an action node on the right.
function Row({ children, action }: { children: React.ReactNode; action: React.ReactNode }) {
  return (
    <Stack
      direction="row"
      sx={{ alignItems: "center", justifyContent: "space-between", gap: 1, py: 1, px: 1, borderRadius: "10px" }}
    >
      {children}
      {/* flexShrink:0 so a long username squeezes the BADGE, never the buttons.
          A compressed plaque wraps its label onto two lines rather than
          truncating, which is far uglier than a clipped username. */}
      <Box sx={{ flexShrink: 0 }}>{action}</Box>
    </Stack>
  );
}

/*
 * EVERY BUTTON HERE IS SECONDARY, including Accept.
 *
 * These are repeated row actions — one set per search result, one per incoming
 * request — so "one primary per decision point" fails by construction: a list
 * of gilt plaques reads as a wall rather than a call to action. The page's
 * decision is which row to act on, and that is made by reading the names, not
 * by following emphasis.
 *
 * Decline and Cancel are not `danger` either. Refusing or withdrawing a friend
 * request destroys nothing; red stays reserved for resigning a rated game.
 */

function SearchResults({ query }: { query: string }) {
  const { data: results, isLoading, isError } = usePlayerSearch(query);
  const send = useSendFriendRequest();
  const accept = useAcceptRequest();

  if (isLoading) {
    return (
      <Stack sx={{ minHeight: 140, alignItems: "center", justifyContent: "center" }}>
        <CircularProgress size={26} sx={{ color: ACCENT_PRIMARY }} />
      </Stack>
    );
  }
  if (isError) {
    return (
      <Typography variant="body2" sx={{ color: TEXT_SECONDARY, textAlign: "center", py: 3 }}>
        Search failed. Please try again.
      </Typography>
    );
  }
  if (!results || results.length === 0) {
    return (
      <Typography variant="body2" sx={{ color: TEXT_MUTED, textAlign: "center", py: 3 }}>
        No players found matching "{query.trim()}".
      </Typography>
    );
  }

  const action = (r: PlayerSearchResult) => {
    switch (r.relationship) {
      case "FRIENDS":
        return <Chip label="Friends" size="small" sx={{ color: COLOR_SUCCESS, borderColor: SURFACE_BORDER }} variant="outlined" />;
      case "PENDING_OUTGOING":
        return <Chip label="Requested" size="small" sx={{ color: TEXT_MUTED, borderColor: SURFACE_BORDER }} variant="outlined" />;
      case "PENDING_INCOMING":
        return (
          <GameButton
            size="small"
            variant="secondary"
            disabled={accept.isPending && accept.variables === r.friendshipId}
            onClick={() => r.friendshipId != null && accept.mutate(r.friendshipId)}
          >
            Accept
          </GameButton>
        );
      default:
        return (
          // The glyph stays. It is a plain PLUS, which is one of the few
          // shapes that survives the 13px a small button gives it — the
          // explorer's narrow arrows did not — and this is a repeated row, so
          // the symbol is scanned rather than read.
          <GameButton
            size="small"
            variant="secondary"
            disabled={send.isPending && send.variables === r.username}
            onClick={() => send.mutate(r.username)}
          >
            <Icon name="add-friend" />
            Add
          </GameButton>
        );
    }
  };

  return (
    <Stack direction="column" sx={{ maxHeight: 300, overflowY: "auto", pr: 0.5 }}>
      {results.map((r) => (
        <Row key={r.id} action={action(r)}>
          <PlayerBadge username={r.username} avatarKey={r.avatarKey} rating={r.rating} rim />
        </Row>
      ))}
    </Stack>
  );
}

function PendingRequests() {
  const { data: incoming, isLoading: incomingLoading } = useIncomingRequests();
  const { data: outgoing, isLoading: outgoingLoading } = useOutgoingRequests();
  const accept = useAcceptRequest();
  const decline = useDeclineRequest();
  const cancel = useRemoveFriendship();

  if (incomingLoading || outgoingLoading) {
    return (
      <Stack sx={{ minHeight: 140, alignItems: "center", justifyContent: "center" }}>
        <CircularProgress size={26} sx={{ color: ACCENT_PRIMARY }} />
      </Stack>
    );
  }

  const incomingList = incoming ?? [];
  const outgoingList = outgoing ?? [];

  if (incomingList.length === 0 && outgoingList.length === 0) {
    return (
      <Typography variant="body2" sx={{ color: TEXT_MUTED, textAlign: "center", py: 4 }}>
        No pending requests. Search above to add friends.
      </Typography>
    );
  }

  return (
    <Stack direction="column" sx={{ gap: 2, maxHeight: 320, overflowY: "auto", pr: 0.5 }}>
      {incomingList.length > 0 && (
        <Stack direction="column" sx={{ gap: 0.5 }}>
          <Typography variant="overline" sx={{ color: TEXT_MUTED }}>
            Incoming ({incomingList.length})
          </Typography>
          {incomingList.map((f: FriendshipResponse) => (
            <Row
              key={f.id}
              action={
                <Stack direction="row" sx={{ gap: 0.75 }}>
                  <GameButton
                    size="small"
                    variant="secondary"
                    disabled={accept.isPending && accept.variables === f.id}
                    onClick={() => accept.mutate(f.id)}
                  >
                    Accept
                  </GameButton>
                  <GameButton
                    size="small"
                    variant="secondary"
                    disabled={decline.isPending && decline.variables === f.id}
                    onClick={() => decline.mutate(f.id)}
                  >
                    Decline
                  </GameButton>
                </Stack>
              }
            >
              <PlayerBadge username={f.requester.username} avatarKey={f.requester.avatarKey} rating={f.requester.rating} rim />
            </Row>
          ))}
        </Stack>
      )}

      {incomingList.length > 0 && outgoingList.length > 0 && <Divider sx={{ borderColor: SURFACE_BORDER }} />}

      {outgoingList.length > 0 && (
        <Stack direction="column" sx={{ gap: 0.5 }}>
          <Typography variant="overline" sx={{ color: TEXT_MUTED }}>
            Sent ({outgoingList.length})
          </Typography>
          {outgoingList.map((f: FriendshipResponse) => (
            <Row
              key={f.id}
              action={
                <GameButton
                  size="small"
                  variant="secondary"
                  disabled={cancel.isPending && cancel.variables === f.id}
                  onClick={() => cancel.mutate(f.id)}
                >
                  Cancel
                </GameButton>
              }
            >
              <PlayerBadge username={f.addressee.username} avatarKey={f.addressee.avatarKey} rating={f.addressee.rating} rim />
            </Row>
          ))}
        </Stack>
      )}
    </Stack>
  );
}

export function FriendRequests() {
  const [rawQuery, setRawQuery] = useState("");
  const [query, setQuery] = useState("");

  // Debounce the search input so we don't fire a request per keystroke.
  useEffect(() => {
    const timer = setTimeout(() => setQuery(rawQuery), 300);
    return () => clearTimeout(timer);
  }, [rawQuery]);

  const searching = query.trim().length >= 2;

  return (
    <Stack direction="column" sx={{ gap: 1.5 }}>
      <TextField
        placeholder="Search players by username"
        value={rawQuery}
        onChange={(e) => setRawQuery(e.target.value)}
        size="small"
        fullWidth
        slotProps={{
          input: {
            startAdornment: (
              <InputAdornment position="start">
                <Icon name="search" fontSize="small" sx={{ color: TEXT_MUTED }} />
              </InputAdornment>
            ),
          },
        }}
      />

      <Box>{searching ? <SearchResults query={query} /> : <PendingRequests />}</Box>
    </Stack>
  );
}
