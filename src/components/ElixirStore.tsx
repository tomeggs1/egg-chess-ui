import { useState } from "react";
import { Box, Stack, Typography } from "@mui/material";
import { GamePanel } from "./GamePanel";
import { GameToggle } from "./GameToggle";
import { GameButton } from "./GameButton";
import { ElixirCost } from "./ElixirCost";
import { elixirIconSrc } from "../data/elixirIcons";
import {
  ELIXIR_CATEGORIES,
  elixirItemsByCategory,
  isElixirItemImplemented,
  type ElixirCategory,
  type ElixirItemDef,
} from "../data/elixirItems";
import {
  BORDER_WIDTH,
  COLOR_INFO,
  COLOR_SUCCESS,
  COLOR_WARNING,
  ELIXIR,
  FONT,
  RADIUS,
  SURFACE_700,
  SURFACE_900,
  SURFACE_BLACK,
  SURFACE_BORDER,
  TEXT_MUTED,
  TEXT_PRIMARY,
  TEXT_SECONDARY,
} from "../constants";

const ICON_PX = 50;
/** Fits the widest icon in the set (transfusion, 80px wide at its native 80px height) once scaled down to ICON_PX. */
const ICON_BOX_PX = 51;

/**
 * Per-category accent color for the card's right-edge ring (see the `::before`
 * mask trick on each card, mirroring GameHistoryRow's outcome accent but
 * revealing from the right instead of the left).
 */
const CATEGORY_ACCENT: Record<ElixirCategory, string> = {
  restoration: COLOR_SUCCESS,
  enchantments: COLOR_INFO,
  boardEffects: COLOR_WARNING,
};

/**
 * GameToggle segments auto-size to their label's natural width with no cap —
 * the full category names ("Board Effects" especially) don't fit 3-across in
 * this panel's 320px column. Abbreviated ONLY for the toggle; ELIXIR_CATEGORIES'
 * full names stay canonical for use elsewhere (e.g. a future section header).
 */
const CATEGORY_TOGGLE_LABEL: Record<ElixirCategory, string> = {
  restoration: "Restore",
  enchantments: "Enchant",
  boardEffects: "Effects",
};

interface ElixirStoreProps {
  /** The viewer's own current elixir balance. */
  balance: number;
  /** True when buying isn't currently allowed (not your turn, game over). */
  disabled: boolean;
  /** The item currently armed and awaiting target picks on the board, if any. */
  armed: ElixirItemDef | null;
  /** How many of the armed item's targets have been picked so far. */
  armedTargetsPicked: number;
  /**
   * Extra per-item gate beyond cost/turn/other-armed — e.g. Royal Remedy has
   * nothing to restore once the king's already at full HP. Optional so a
   * caller with nothing item-specific to check can omit it entirely.
   */
  isItemUnavailable?: (item: ElixirItemDef) => boolean;
  onArm: (item: ElixirItemDef) => void;
  onCancelArm: () => void;
}

/**
 * The elixir shop: a category toggle (Restoration / Enchantments / Board
 * Effects) and a button per item in the selected category. Clicking a button
 * "arms" that item — GamePage then routes the next board click(s) to target
 * picking instead of move selection, and attaches the finished cast to
 * whatever move the player submits next (buying is a separate action from
 * moving, but not a separate turn — see the elixir-item-set-v1 design memory).
 *
 * Only Restoration's 5 items have a real effect server-side today
 * (`Engine.applyItem`) — Enchantments/Board Effects are shown (so the full
 * locked catalog and category structure stays visible) but disabled, rather
 * than castable-but-inert, so elixir can't be spent for literally nothing.
 */
export function ElixirStore({
  balance,
  disabled,
  armed,
  armedTargetsPicked,
  isItemUnavailable,
  onArm,
  onCancelArm,
}: ElixirStoreProps) {
  const [category, setCategory] = useState<ElixirCategory>("restoration");
  const items = elixirItemsByCategory(category);

  return (
    <GamePanel inset={2} surface={SURFACE_BLACK} sx={{ borderRadius: 0 }}>
      <Stack direction="column" sx={{ gap: 1 }}>
        <Stack direction="row" sx={{ alignItems: "center", justifyContent: "space-between" }}>
          <Typography
            sx={{
              fontFamily: FONT.display,
              fontSize: 12,
              fontWeight: 700,
              letterSpacing: "0.08em",
              textTransform: "uppercase",
              color: TEXT_SECONDARY,
            }}
          >
            Elixir Shop
          </Typography>
          <ElixirCost amount={balance} />
        </Stack>

        <GameToggle
          options={ELIXIR_CATEGORIES.map((c) => ({ value: c.id, label: CATEGORY_TOGGLE_LABEL[c.id] }))}
          value={category}
          onChange={setCategory}
          size="small"
          aria-label="Elixir item category"
        />

        {armed && (
          <Stack direction="row" sx={{ alignItems: "center", justifyContent: "space-between", gap: 1 }}>
            <Typography sx={{ fontSize: 12, color: TEXT_MUTED }}>
              {armed.targetCount - armedTargetsPicked > 0
                ? `Pick ${armed.targetCount - armedTargetsPicked} target${armed.targetCount - armedTargetsPicked > 1 ? "s" : ""} on the board…`
                : "Ready — make your move"}
            </Typography>
            <GameButton size="small" variant="secondary" onClick={onCancelArm}>
              Cancel
            </GameButton>
          </Stack>
        )}

        <Stack direction="column" sx={{ gap: 0.5 }}>
          {items.map((item) => {
            const implemented = isElixirItemImplemented(item);
            const icon = elixirIconSrc(item.code);
            const selected = armed?.code === item.code;
            // Another item being armed disables every OTHER card — only the
            // armed one (to cancel it) and the board stay live.
            const otherArmed = armed != null && !selected;
            // Doesn't block cancelling an already-armed item, same as otherArmed.
            const itemUnavailable = !selected && (isItemUnavailable?.(item) ?? false);
            const itemDisabled = !implemented || disabled || balance < item.cost || otherArmed || itemUnavailable;
            return (
              <Box
                key={item.code}
                component="button"
                type="button"
                disabled={itemDisabled}
                onClick={() => onArm(item)}
                title={
                  !implemented
                    ? `${item.description} (coming soon)`
                    : itemUnavailable
                      ? `${item.description} (nothing to restore right now)`
                      : item.description
                }
                sx={{
                  position: "relative",
                  display: "flex",
                  alignItems: "center",
                  gap: 1.25,
                  width: "100%",
                  padding: "4px 8px",
                  border: "none",
                  borderRadius: `${RADIUS.md}px`,
                  cursor: itemDisabled ? "default" : "pointer",
                  opacity: itemDisabled ? 0.55 : 1,
                  textAlign: "left",
                  transition: "box-shadow 0.15s ease, background-color 0.15s ease",
                  // Base stone edge is an INSET ring, not a real `border` — same
                  // trick as GameHistoryRow. A real border would push the
                  // category accent (the ::before below) inward by its own
                  // width, so the accent would sit inside the edge rather than
                  // on top of it.
                  boxShadow: selected
                    ? `inset 0 0 0 ${BORDER_WIDTH}px ${ELIXIR.fill}, 0 0 14px -4px ${ELIXIR.fill}8c`
                    : `inset 0 0 0 ${BORDER_WIDTH}px ${SURFACE_BORDER}`,
                  background: selected
                    ? `radial-gradient(120% 140% at 100% 50%, ${ELIXIR.fill}38, transparent 65%), ${SURFACE_700}`
                    : SURFACE_700,
                  ...(itemDisabled
                    ? null
                    : {
                        "&:hover": {
                          boxShadow: selected
                            ? undefined
                            : `inset 0 0 0 ${BORDER_WIDTH}px ${ELIXIR.fill}`,
                        },
                      }),
                  // Category accent: same masked-ring technique as
                  // GameHistoryRow's outcome accent, mirrored to fade in from
                  // the right edge instead of the left. Hidden when selected
                  // — the armed item's own violet ring replaces it.
                  "&::before": selected
                    ? undefined
                    : {
                        content: '""',
                        position: "absolute",
                        inset: 0,
                        borderRadius: "inherit",
                        padding: `${BORDER_WIDTH}px`,
                        pointerEvents: "none",
                        background: CATEGORY_ACCENT[item.category],
                        WebkitMaskImage:
                          "linear-gradient(to left, #000 0 6px, transparent 15px), linear-gradient(#fff 0 0), linear-gradient(#fff 0 0)",
                        WebkitMaskOrigin: "border-box, content-box, border-box",
                        WebkitMaskClip: "border-box, content-box, border-box",
                        WebkitMaskComposite: "source-in, xor, source-over",
                        maskImage:
                          "linear-gradient(to left, #000 0 6px, transparent 15px), linear-gradient(#fff 0 0), linear-gradient(#fff 0 0)",
                        maskOrigin: "border-box, content-box, border-box",
                        maskClip: "border-box, content-box, border-box",
                        maskComposite: "intersect, exclude, add",
                      },
                }}
              >
                {selected && (
                  <Box
                    sx={{
                      position: "absolute",
                      top: 6,
                      right: 8,
                      width: 9,
                      height: 9,
                      background: ELIXIR.fill,
                      transform: "rotate(45deg)",
                      boxShadow: `0 0 6px 1px ${ELIXIR.fill}cc`,
                    }}
                  />
                )}
                <Box
                  sx={{
                    position: "relative",
                    flex: "0 0 auto",
                    width: ICON_BOX_PX,
                    height: ICON_BOX_PX,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    // A soft blurred vignette fading to black behind the icon,
                    // bleeding past its own footprint so it has no hard edge —
                    // not a socketed ring.
                    "&::before": {
                      content: '""',
                      position: "absolute",
                      inset: -14,
                      background: "radial-gradient(circle, transparent 0%, rgba(0,0,0,.55) 55%, rgba(0,0,0,0) 85%)",
                      filter: "blur(6px)",
                      zIndex: 0,
                    },
                  }}
                >
                  {icon && (
                    <Box
                      component="img"
                      src={icon}
                      alt=""
                      draggable={false}
                      sx={{ position: "relative", zIndex: 1, height: ICON_PX, width: "auto", display: "block" }}
                    />
                  )}
                </Box>
                <Stack direction="column" sx={{ flex: 1, gap: 0.25, minWidth: 0 }}>
                  <Typography
                    sx={{ fontFamily: FONT.display, fontSize: 14, fontWeight: 700, color: TEXT_PRIMARY }}
                  >
                    {item.label}
                  </Typography>
                  <Typography
                    sx={{
                      fontSize: 14,
                      color: TEXT_MUTED,
                      lineHeight: 1.25,
                      display: "-webkit-box",
                      WebkitLineClamp: 3,
                      WebkitBoxOrient: "vertical",
                      overflow: "hidden",
                    }}
                  >
                    {item.description}
                  </Typography>
                </Stack>
                <Box
                  sx={{
                    flex: "0 0 auto",
                    display: "inline-flex",
                    alignItems: "center",
                    padding: "3px 8px",
                    borderRadius: "999px",
                    background: SURFACE_900,
                    boxShadow: `inset 0 1px 3px rgba(0,0,0,.6), inset 0 0 0 1px ${SURFACE_BORDER}`,
                  }}
                >
                  <ElixirCost amount={item.cost} />
                </Box>
              </Box>
            );
          })}
        </Stack>
      </Stack>
    </GamePanel>
  );
}

export default ElixirStore;
