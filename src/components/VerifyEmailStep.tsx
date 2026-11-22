import { useState, type FormEvent } from "react";
import { Alert, Stack, TextField, Typography } from "@mui/material";
import { GameButton } from "./GameButton";
import { resendVerificationCode, verifyEmail, type LoginResponse } from "../api/auth";
import { ApiError } from "../api/client";
import { TEXT_SECONDARY } from "../constants";

interface VerifyEmailStepProps {
  username: string;
  formId: string;
  onVerified: (result: LoginResponse) => void;
  onCancel: () => void;
  cancelLabel?: string;
}

const RESEND_COOLDOWN_SECONDS = 60;

/**
 * The "enter the code we emailed you" step shared by SignUpDialog (right
 * after registering) and LoginDialog (when login is blocked on an unverified
 * account) — same code, same resend cooldown handling, same error shapes
 * either way, so it isn't duplicated between them.
 */
export function VerifyEmailStep({ username, formId, onVerified, onCancel, cancelLabel = "Cancel" }: VerifyEmailStepProps) {
  const [code, setCode] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [resending, setResending] = useState(false);
  const [message, setMessage] = useState("");
  const [messageSeverity, setMessageSeverity] = useState<"error" | "success">("error");
  const [cooldownUntil, setCooldownUntil] = useState(0);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    setMessage("");
    try {
      const result = await verifyEmail(username, code);
      onVerified(result);
    } catch (error) {
      setSubmitting(false);
      setMessageSeverity("error");
      setMessage(
        error instanceof ApiError ? (error.detail ?? `Verification failed (${error.status}).`) : "Could not reach the service.",
      );
    }
  }

  async function handleResend() {
    if (resending || Date.now() < cooldownUntil) return;
    setResending(true);
    setMessage("");
    try {
      await resendVerificationCode(username);
      setMessageSeverity("success");
      setMessage("A new code is on its way.");
      setCooldownUntil(Date.now() + RESEND_COOLDOWN_SECONDS * 1000);
    } catch (error) {
      setMessageSeverity("error");
      setMessage(
        error instanceof ApiError ? (error.detail ?? `Couldn't resend (${error.status}).`) : "Could not reach the service.",
      );
    } finally {
      setResending(false);
    }
  }

  return (
    <form id={formId} onSubmit={handleSubmit}>
      <Stack direction="column" sx={{ gap: "16px", mt: 1 }}>
        <Typography sx={{ color: TEXT_SECONDARY, textAlign: "center" }}>
          We sent a 6-digit code to the email on {username}&rsquo;s account. Enter it below to finish signing in.
        </Typography>
        <TextField
          label="Verification code"
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
          slotProps={{
            htmlInput: {
              inputMode: "numeric",
              maxLength: 6,
              style: { textAlign: "center", letterSpacing: "0.5em", fontSize: "1.25rem" },
            },
          }}
          autoFocus
          required
          fullWidth
        />

        {message && <Alert severity={messageSeverity}>{message}</Alert>}

        <Stack direction="row" sx={{ justifyContent: "center" }}>
          <GameButton
            variant="secondary"
            size="small"
            onClick={handleResend}
            disabled={resending || Date.now() < cooldownUntil}
          >
            {resending ? "Sending…" : "Resend code"}
          </GameButton>
        </Stack>

        <Stack direction="row" sx={{ gap: "10px", justifyContent: "center", mt: 0.5 }}>
          <GameButton variant="secondary" onClick={onCancel} disabled={submitting} sx={{ minWidth: 130 }}>
            {cancelLabel}
          </GameButton>
          <GameButton
            id="verify-email-submit"
            variant="primary"
            type="submit"
            form={formId}
            disabled={submitting || code.length !== 6}
            sx={{ minWidth: 130 }}
          >
            {submitting ? "Verifying…" : "Verify"}
          </GameButton>
        </Stack>
      </Stack>
    </form>
  );
}
