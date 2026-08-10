import type { ReactNode } from "react";
import { Stack } from "@mui/material";
import { GameDialog } from "./GameDialog";
import { GameButton } from "./GameButton";

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  message?: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  /** Emblem shown above the title, as with the other crested dialogs. */
  emblem?: string;
  onConfirm: () => void;
  onCancel: () => void;
}

/**
 * A styled yes/no confirmation modal — an in-app replacement for window.confirm.
 *
 * Uses GameDialog's crested header, so a confirmation looks like the rest of the
 * app's dialogs rather than a plainer variant. No corner close button: the two
 * buttons are the answer, and a third way out only muddles which one is "no".
 *
 * THE EMPHASIS IS INVERTED, AND THAT IS THE POINT
 * ------------------------------------------------
 * Cancel takes the primary; confirm is secondary with the danger tint. A
 * confirmation exists to slow someone down, so the button that does nothing is
 * the one worth making easy to hit. Reading "click the gold one" here should
 * mean backing out.
 *
 * It is also the only arrangement the palette allows. Red and primary are
 * mutually exclusive: dangerText measures 2.05:1 on the gilt fill against
 * 5.48:1 on the slate, so a destructive action can only be marked in red if it
 * is secondary — which means something else has to hold the primary.
 *
 * NO `destructive` FLAG, deliberately. Every confirmation in the app is
 * destructive — there is exactly one call site, the resign prompt — so the
 * component is shaped for the real case rather than carrying a false branch
 * nothing exercises. Add the flag when a gentler confirmation actually turns
 * up, and it will be clear then what it needs.
 *
 * The `confirmColor` prop is gone with it. It let each caller pass a raw hex,
 * which is the pattern GameButton was built to end.
 */
export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  emblem,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  return (
    <GameDialog
      open={open}
      onClose={onCancel}
      showClose={false}
      emblem={emblem}
      title={title}
      subtitle={message}
    >
      {/* Equal halves. A two-answer dialog should not hint at its answer through
          width, and the plaque art fills any span between the caps. */}
      <Stack direction="row" sx={{ gap: 1.5, mt: 1, width: "100%" }}>
        <GameButton
          id="confirm-dialog-cancel"
          variant="primary"
          onClick={onCancel}
          sx={{ flex: 1 }}
        >
          {cancelLabel}
        </GameButton>
        <GameButton
          id="confirm-dialog-confirm"
          variant="secondary"
          danger
          onClick={onConfirm}
          sx={{ flex: 1 }}
        >
          {confirmLabel}
        </GameButton>
      </Stack>
    </GameDialog>
  );
}
