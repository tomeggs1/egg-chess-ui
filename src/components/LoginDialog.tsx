import { useEffect, useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import {
  Alert,
  IconButton,
  InputAdornment,
  Stack,
  TextField,
} from "@mui/material";
import PersonRoundedIcon from "@mui/icons-material/PersonRounded";
import LockRoundedIcon from "@mui/icons-material/LockRounded";
import VisibilityRoundedIcon from "@mui/icons-material/VisibilityRounded";
import VisibilityOffRoundedIcon from "@mui/icons-material/VisibilityOffRounded";
// The nav crest, not the older HPChessLogo — so the sidebar and the sign-in
// dialogs show the same mark. Trimmed WebP; see scripts/trim-image.py.
import AppLogo from "../assets/images/hp-chess-nav-logo.webp";
import { GameDialog } from "./GameDialog";
import { GameButton } from "./GameButton";
import { GameCheck } from "./GameCheck";
import { VerifyEmailStep } from "./VerifyEmailStep";
import { login } from "../api/auth";
import { ApiError } from "../api/client";
import { useAuth } from "../auth/AuthContext";
import {
  APP_NAME,
  STORAGE_PREFIX,
  TEXT_MUTED,
  TEXT_PRIMARY,
} from "../constants";

interface LoginDialogProps {
  open: boolean;
  onClose: () => void;
}

const DIALOG_FORM_ID = "login-form";
const emptyForm = {
  username: "",
  password: "",
  rememberMe: false,
};

// Persisted across sessions when "Remember me" is checked, so the login dialog
// can pre-fill the username on the next visit.
const REMEMBERED_USERNAME_KEY = STORAGE_PREFIX + ":rememberedUsername";

function loadRememberedUsername(): string {
  try {
    return localStorage.getItem(REMEMBERED_USERNAME_KEY) ?? "";
  } catch {
    // Storage can be unavailable (e.g. private mode); fall back to no memory.
    return "";
  }
}

function saveRememberedUsername(username: string) {
  try {
    localStorage.setItem(REMEMBERED_USERNAME_KEY, username);
  } catch {
    // Ignore storage failures — remembering is a convenience, not critical.
  }
}

function clearRememberedUsername() {
  try {
    localStorage.removeItem(REMEMBERED_USERNAME_KEY);
  } catch {
    // Ignore storage failures.
  }
}

export default function LoginDialog({ open, onClose }: LoginDialogProps) {
  const [form, setForm] = useState(emptyForm);
  const [message, setMessage] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  // Set when /api/login blocks on an unverified account — switches the dialog
  // into the same code-entry step SignUpDialog uses, rather than just showing
  // an error the player has no way to act on from here.
  const [needsVerification, setNeedsVerification] = useState(false);
  const { onLoginSuccess } = useAuth();
  const navigate = useNavigate();

  // When the dialog opens, pre-fill the remembered username (and check the box)
  // so a returning user only has to type their password.
  useEffect(() => {
    if (!open) return;
    const remembered = loadRememberedUsername();
    setForm({ username: remembered, password: "", rememberMe: Boolean(remembered) });
    setMessage("");
    setShowPassword(false);
    setNeedsVerification(false);
  }, [open]);

  function handleClose() {
    if (submitting) return;
    setMessage("");
    setForm(emptyForm);
    setNeedsVerification(false);
    onClose();
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (submitting) return;
    setMessage("");

    // Persist (or forget) the username based on the checkbox before attempting
    // to authenticate, so the preference sticks even across failed logins.
    if (form.rememberMe) {
      saveRememberedUsername(form.username);
    } else {
      clearRememberedUsername();
    }

    setSubmitting(true);
    try {
      const result = await login({ username: form.username, password: form.password });
      onLoginSuccess(result);
      setSubmitting(false);
      handleClose();
      navigate("/dashboard");
    } catch (error) {
      setSubmitting(false);
      if (error instanceof ApiError && error.status === 403) {
        // Credentials were fine — the account just isn't verified yet.
        setNeedsVerification(true);
        return;
      }
      const detail =
        error instanceof ApiError
          ? (error.detail ?? `Login failed (${error.status}).`)
          : "Could not reach the service.";
      setMessage(detail);
    }
  }

  return (
    <GameDialog
      open={open}
      onClose={handleClose}
      closeDisabled={submitting}
      emblem={AppLogo}
      title="Welcome back"
      subtitle={`Sign in to continue to ${APP_NAME}`}
    >
        {needsVerification ? (
          <VerifyEmailStep
            username={form.username}
            formId="login-verify-form"
            onVerified={(result) => {
              onLoginSuccess(result);
              handleClose();
              navigate("/dashboard");
            }}
            onCancel={() => setNeedsVerification(false)}
            cancelLabel="Back"
          />
        ) : (
        <form id={DIALOG_FORM_ID} onSubmit={handleSubmit}>
          <Stack direction="column" sx={{ gap: "16px", mt: 1 }}>
            <TextField
              label="Username"
              value={form.username}
              onChange={(e) => setForm((prev) => ({ ...prev, username: e.target.value }))}
              autoComplete="username"
              slotProps={{
                htmlInput: { maxLength: 50 },
                input: {
                  startAdornment: (
                    <InputAdornment position="start">
                      <PersonRoundedIcon fontSize="small" sx={{ color: TEXT_MUTED }} />
                    </InputAdornment>
                  ),
                },
              }}
              required
              fullWidth
            />
            <TextField
              label="Password"
              type={showPassword ? "text" : "password"}
              value={form.password}
              onChange={(e) => setForm((prev) => ({ ...prev, password: e.target.value }))}
              autoComplete="current-password"
              slotProps={{
                htmlInput: { maxLength: 100 },
                input: {
                  startAdornment: (
                    <InputAdornment position="start">
                      <LockRoundedIcon fontSize="small" sx={{ color: TEXT_MUTED }} />
                    </InputAdornment>
                  ),
                  endAdornment: (
                    <InputAdornment position="end">
                      <IconButton
                        aria-label={showPassword ? "Hide password" : "Show password"}
                        onClick={() => setShowPassword((prev) => !prev)}
                        edge="end"
                        sx={{ color: TEXT_MUTED, "&:hover": { color: TEXT_PRIMARY } }}
                      >
                        {showPassword ? (
                          <VisibilityOffRoundedIcon fontSize="small" />
                        ) : (
                          <VisibilityRoundedIcon fontSize="small" />
                        )}
                      </IconButton>
                    </InputAdornment>
                  ),
                },
              }}
              required
              fullWidth
            />

            {/* `medium`, like every other GameCheck in the app. This is the
                quietest boolean of the five and `small` was tempting, but it
                would be the only one at that size — and the shield doubles as
                the hit target, which a 20px one makes meaner than the checkbox
                it replaces.

                The old -6px pull is gone with it: that was compensating for
                MUI's generous checkbox padding, and GameCheck has almost none. */}
            <GameCheck
              checked={form.rememberMe}
              onChange={(next) => setForm((prev) => ({ ...prev, rememberMe: next }))}
              label="Remember me"
            />

            {message && (
              <Alert severity="error">
                {message}
              </Alert>
            )}

            {/* Centred and only as wide as it needs to be. The dialog's crest,
                title and subtitle are all centred, so a single centred action
                closes the column the way it opened.

                minWidth is not decoration: the label swaps to "Signing in…" on
                submit, and measured at this size that is 132px against 90px for
                "Log In" — the plaque would grow by half its width mid-submit and
                re-composite its art. Pinning past the longer label holds it
                still. Revisit the number if either string changes. */}
            <GameButton
              id="login-submit"
              variant="primary"
              type="submit"
              form={DIALOG_FORM_ID}
              disabled={submitting}
              sx={{ alignSelf: "center", minWidth: 140, mt: 0.5 }}
            >
              {submitting ? "Signing in…" : "Log In"}
            </GameButton>
          </Stack>
        </form>
        )}
    </GameDialog>
  );
}
