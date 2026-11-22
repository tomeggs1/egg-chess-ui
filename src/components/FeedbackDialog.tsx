import { useState } from "react";
import { useLocation } from "react-router-dom";
import { Stack, TextField, Typography } from "@mui/material";
import { GameDialog } from "./GameDialog";
import { GameButton } from "./GameButton";
import { GameToggle, type GameToggleOption } from "./GameToggle";
import { Icon } from "../icons";
import { useSubmitFeedback } from "../hooks/useFeedback";
import type { FeedbackType } from "../api/feedback";
import { ACCENT_BRIGHT, TEXT_SECONDARY } from "../constants";

const TYPE_OPTIONS: ReadonlyArray<GameToggleOption<FeedbackType>> = [
  { value: "bug", label: "Bug" },
  { value: "suggestion", label: "Suggestion" },
  { value: "compliment", label: "Compliment" },
];

const MAX_LENGTH = 4000;

// /game/123 -> 123. Anywhere else, there's no game to attach.
const GAME_ID_PATTERN = /^\/game\/(\d+)/;

interface FeedbackDialogProps {
  open: boolean;
  onClose: () => void;
}

/**
 * Reachable from the settings menu whenever a player is signed in (the menu
 * itself only renders then — see NavBar). Context (page, browser, game id) is
 * always sent when known; it's the SERVICE's call whether to keep it (only
 * for a "bug" report today — see FeedbackService), not this dialog's, so
 * there's no type-dependent branching here.
 */
export function FeedbackDialog({ open, onClose }: FeedbackDialogProps) {
  const location = useLocation();
  const [type, setType] = useState<FeedbackType>("bug");
  const [message, setMessage] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const submit = useSubmitFeedback();

  const handleClose = () => {
    onClose();
    // Reset for next time, after the close transition reads the old content.
    setTimeout(() => {
      setType("bug");
      setMessage("");
      setSubmitted(false);
      submit.reset();
    }, 200);
  };

  const handleSubmit = () => {
    const gameIdMatch = GAME_ID_PATTERN.exec(location.pathname);
    submit.mutate(
      {
        type,
        message: message.trim(),
        page: location.pathname,
        userAgent: navigator.userAgent,
        gameId: gameIdMatch ? Number(gameIdMatch[1]) : undefined,
      },
      { onSuccess: () => setSubmitted(true) },
    );
  };

  return (
    <GameDialog open={open} onClose={handleClose} maxWidth="xs" title="Send Feedback">
      {submitted ? (
        <Stack sx={{ alignItems: "center", textAlign: "center", gap: 1.5, py: 2 }}>
          <Icon name="feedback" sx={{ fontSize: 40, color: ACCENT_BRIGHT }} />
          <Typography sx={{ color: TEXT_SECONDARY }}>Thanks — we got it.</Typography>
          <GameButton variant="secondary" onClick={handleClose}>
            Close
          </GameButton>
        </Stack>
      ) : (
        <Stack sx={{ gap: 2 }}>
          <GameToggle aria-label="Feedback type" options={TYPE_OPTIONS} value={type} onChange={setType} />
          <TextField
            placeholder="What's on your mind?"
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            multiline
            minRows={4}
            fullWidth
            autoComplete="off"
            slotProps={{ htmlInput: { maxLength: MAX_LENGTH } }}
          />
          {submit.isError && (
            <Typography sx={{ color: "error.main", fontSize: "0.85rem" }}>
              Couldn&rsquo;t send that — try again in a moment.
            </Typography>
          )}
          <Stack direction="row" sx={{ gap: 1.5, justifyContent: "flex-end" }}>
            <GameButton variant="secondary" onClick={handleClose}>
              Cancel
            </GameButton>
            <GameButton variant="primary" onClick={handleSubmit} disabled={!message.trim() || submit.isPending}>
              {submit.isPending ? "Sending…" : "Submit"}
            </GameButton>
          </Stack>
        </Stack>
      )}
    </GameDialog>
  );
}
