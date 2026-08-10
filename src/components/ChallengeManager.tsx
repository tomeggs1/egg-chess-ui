import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Box, CircularProgress, Stack, Typography } from "@mui/material";
import {
  useAcceptChallenge,
  useCancelChallenge,
  useDeclineChallenge,
  useIncomingChallenges,
  useOutgoingChallenges,
} from "../hooks/useChallenges";
import type { ChallengeResponse } from "../api/challenges";
import { useGameCatalog } from "../data/GameCatalogContext";
import { GameButton } from "./GameButton";
import { GameDialog } from "./GameDialog";
import PlayEmblem from "../assets/images/play-large.webp";
import { FramedAvatar } from "./FramedAvatar";
import { PlayerAvatar } from "./PlayerAvatar";
import {
  ACCENT_PRIMARY,
  TEXT_MUTED,
  TEXT_PRIMARY,
  TEXT_SECONDARY,
} from "../constants";

/**
 * The challenged/challenging player, shown as a centered hero: their full Title
 * frame (this is a single-player "moment" with room), name, and rating. Falls
 * back to the rimmed avatar until the Title resolves.
 */
function ChallengePlayer({ player }: { player: ChallengeResponse["challenger"] }) {
  return (
    <Stack sx={{ alignItems: "center", gap: 0.25 }}>
      {player.title ? (
        <FramedAvatar username={player.username} avatarKey={player.avatarKey} title={player.title} size={100} />
      ) : (
        <PlayerAvatar username={player.username} avatarKey={player.avatarKey} size={56} rim />
      )}
      <Typography sx={{ color: TEXT_PRIMARY, fontWeight: 700, fontSize: "1rem" }}>{player.username}</Typography>
      <Typography variant="body2" sx={{ color: TEXT_MUTED }}>
        {player.rating}
      </Typography>
    </Stack>
  );
}

function gameName(id: string, definitions: Array<{ id: string; name: string }>): string {
  return definitions.find((g) => g.id === id)?.name ?? id;
}

function timeControl(initialSeconds: number | null, increment: number): string {
  if (initialSeconds == null) return "Unlimited";
  return `${Math.round(initialSeconds / 60)}+${increment}`;
}

// Whole seconds remaining until `expiresAt`, ticking down.
function useSecondsLeft(expiresAt: string): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(timer);
  }, []);
  return Math.max(0, Math.ceil((new Date(expiresAt).getTime() - now) / 1000));
}

// GameDialog supplies the surface, hairline and header padding; these prompts
// only need a floor width so a short username does not shrink them.
const dialogPaperSx = { "& .MuiDialog-paper": { minWidth: 340 } };

// --- Incoming: someone is challenging you ------------------------------------

function IncomingChallengeModal({ challenge }: { challenge: ChallengeResponse }) {
  const navigate = useNavigate();
  const { definitions } = useGameCatalog();
  const accept = useAcceptChallenge();
  const decline = useDeclineChallenge();
  const secondsLeft = useSecondsLeft(challenge.expiresAt);
  const busy = accept.isPending || decline.isPending;

  if (secondsLeft <= 0) return null; // expired locally; the server event clears it too

  function handleAccept() {
    accept.mutate(challenge.id, {
      onSuccess: (started) => {
        if (started.gameId != null) navigate(`/game/${started.gameId}`);
      },
    });
  }

  return (
    // No onClose: a challenge is answered, not dismissed, so there is no close
    // button and no click-away.
    <GameDialog
      open
      emblem={PlayEmblem}
      title="Game Challenge"
      subtitle={`${secondsLeft}s to respond`}
      sx={dialogPaperSx}
    >
      <Stack direction="column" sx={{ gap: 1.5, alignItems: "center", textAlign: "center" }}>
        <ChallengePlayer player={challenge.challenger} />
        <Typography variant="body2" sx={{ color: TEXT_SECONDARY }}>
          challenges you to <strong>{gameName(challenge.gameDefinitionId, definitions)}</strong> ·{" "}
          {timeControl(challenge.initialSeconds, challenge.incrementSeconds)} · {challenge.rated ? "Rated" : "Casual"}
        </Typography>

        {/* One challenge, two answers, a countdown running — a single decision
            point, so Accept takes the primary as the affirmative one.

            NO minWidth here, unlike the other dialogs in this flow. Neither
            label changes with state, and measured they are 97px and 99px, so
            the pair is already even. A pin would be a number with nothing to do.

            Decline is NOT danger. The red tint is reserved for destructive acts
            like resigning; refusing an invitation destroys nothing, and with
            only two answers on screen, colouring one of them red would lean on
            the choice. The old styling hovered its border to COLOR_ERROR, which
            was already more alarm than this needs. */}
        <Stack direction="row" sx={{ gap: 1.5, mt: 1 }}>
          <GameButton variant="primary" disabled={busy} onClick={handleAccept}>
            Accept
          </GameButton>
          <GameButton variant="secondary" disabled={busy} onClick={() => decline.mutate(challenge.id)}>
            Decline
          </GameButton>
        </Stack>
      </Stack>
    </GameDialog>
  );
}

// --- Outgoing: waiting for your challenge to be answered ----------------------

function OutgoingChallengeModal({ challenge }: { challenge: ChallengeResponse }) {
  const { definitions } = useGameCatalog();
  const cancel = useCancelChallenge();
  const secondsLeft = useSecondsLeft(challenge.expiresAt);

  if (secondsLeft <= 0) return null;

  return (
    <GameDialog
      open
      emblem={PlayEmblem}
      title="Game Challenge"
      subtitle={
        <Stack direction="row" sx={{ gap: 1, alignItems: "center", justifyContent: "center" }}>
          <CircularProgress size={14} sx={{ color: ACCENT_PRIMARY }} />
          <span>Waiting for a response · {secondsLeft}s</span>
        </Stack>
      }
      sx={dialogPaperSx}
    >
      <Stack direction="column" sx={{ gap: 1.5, alignItems: "center", textAlign: "center" }}>
        <ChallengePlayer player={challenge.challengee} />
        <Typography variant="body2" sx={{ color: TEXT_SECONDARY }}>
          <strong>{gameName(challenge.gameDefinitionId, definitions)}</strong> ·{" "}
          {timeControl(challenge.initialSeconds, challenge.incrementSeconds)} · {challenge.rated ? "Rated" : "Casual"}
        </Typography>
        {/* Secondary, so this modal has no primary — correct. There is nothing
            to do here but wait; withdrawing is the escape hatch, not the action
            the dialog is asking for. Same shape as NoAuthPage. */}
        <Box sx={{ mt: 1 }}>
          <GameButton
            variant="secondary"
            disabled={cancel.isPending}
            onClick={() => cancel.mutate(challenge.id)}
          >
            Cancel
          </GameButton>
        </Box>
      </Stack>
    </GameDialog>
  );
}

/**
 * Renders the interactive challenge prompts app-wide: an incoming challenge to
 * respond to, and a "waiting" dialog for a challenge you've sent. Both are
 * driven by the live challenge queries (updated over WebSocket). Rendered only
 * while authenticated (its queries need a session).
 */
export function ChallengeManager() {
  const { data: incoming } = useIncomingChallenges();
  const { data: outgoing } = useOutgoingChallenges();

  const pendingIncoming = incoming?.find((c) => c.status === "PENDING");
  const pendingOutgoing = outgoing?.find((c) => c.status === "PENDING");

  return (
    <>
      {pendingIncoming && <IncomingChallengeModal key={pendingIncoming.id} challenge={pendingIncoming} />}
      {pendingOutgoing && <OutgoingChallengeModal key={pendingOutgoing.id} challenge={pendingOutgoing} />}
    </>
  );
}
