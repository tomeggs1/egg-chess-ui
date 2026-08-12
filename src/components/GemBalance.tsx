import { useEffect, useRef, useState } from "react";
import { Box, Tooltip } from "@mui/material";
import { SmallIcon } from "./SmallIcon";
import { useGems } from "../hooks/useGems";
import { ACCENT_BRIGHT, ACCENT_PRIMARY, FONT, FONT_WEIGHT, TEXT_PRIMARY } from "../theme/tokens";

/**
 * ACCENT_BRIGHT as bare channels, so an alpha can be composed for the flash glow.
 * Mirrors GiltBar's GILT_RIM — same colour, same reason (a gilt glow rather than a
 * white one, which would read as plastic).
 */
const GILT_CHANNELS = "224 191 106";

/**
 * The player's Gems balance, for the nav rail's footer.
 *
 * Placement is settled: the rail footer beside the player card, ALWAYS visible —
 * never hidden or dimmed, not on any route, not when the rail collapses. A counter
 * that sometimes vanishes stops being a reference a player will trust, and the rail
 * already collapses during a game so there is little chrome left to save. The
 * top-right badge this replaced would have needed a chrome layer the app deleted
 * when the left rail took over, and it had nowhere safe to sit once `.main`'s
 * centred max-width gave out.
 *
 * NO container — a gilt "ledger rule" above the gem and its figure, and nothing else.
 * Chosen from eight variants rendered in the rail; the discarded ones are kept in
 * `prototypes/gem-balance-styles.html` so the comparison isn't lost. Two of them lost
 * on MEANING rather than looks, which is the part worth remembering:
 *
 *   - the active nav row's blue plaque, because a second identical plaque in the same
 *     rail reads as a second selected item;
 *   - a gilt plate, because it is the primary button's gold and so reads as a call to
 *     action — and it fought the gold XP bar directly below it.
 *
 * Having no box costs findability, which is bought back with SIZE (a 20px gem, a 1rem
 * figure) rather than with colour: the gem is the only element in the rail shaped like
 * this, and gold numerals would have spent the gold budget that the XP bar and the
 * Title are already using.
 */

/** How long the count takes to walk to a new value. */
const ROLL_MS = 420;
/** How long the niche stays lit after a change. */
const FLASH_MS = 620;

/**
 * Walks `target` to its new value rather than snapping.
 *
 * The roll is the only thing tying a spend to its cause: the hint button is in page
 * content and the balance is in the rail, far enough apart that an instant change
 * goes unseen. Long steps are capped so a large award still lands promptly — 300
 * gems from a backfill should not count for a minute.
 */
function useRollingCount(target: number | undefined) {
  const [shown, setShown] = useState(0);
  const [delta, setDelta] = useState(0);
  const frame = useRef<number>(0);
  /**
   * The value the next roll starts from, and `null` until one has ever arrived.
   *
   * A ref rather than state for two reasons: the animation reads its start value
   * once (reading state would restart the roll on every tick), and `null` marks the
   * FIRST value so it can be adopted silently. Without that distinction every page
   * load would count up from zero and flash "+128", turning a fetch into an event.
   */
  const from = useRef<number | null>(null);

  useEffect(() => {
    if (target == null) {
      return;
    }
    if (from.current === null) {
      from.current = target;
      setShown(target);
      return;
    }
    if (target === from.current) {
      return;
    }

    const start = from.current;
    const distance = target - start;
    // Claim the target now, so a second change mid-roll starts from here rather
    // than replaying this one's start value.
    from.current = target;
    setDelta(distance);
    const began = performance.now();

    const step = (now: number) => {
      // easeOutQuad: quick off the mark, settles into the final value.
      const t = Math.min(1, (now - began) / ROLL_MS);
      const eased = 1 - (1 - t) * (1 - t);
      setShown(Math.round(start + distance * eased));
      if (t < 1) {
        frame.current = requestAnimationFrame(step);
      }
    };
    frame.current = requestAnimationFrame(step);
    const clearFlash = setTimeout(() => setDelta(0), FLASH_MS);
    return () => {
      cancelAnimationFrame(frame.current);
      clearTimeout(clearFlash);
    };
  }, [target]);

  return { shown, delta };
}

export interface GemBalanceProps {
  /** Slim rail: icon over number instead of side by side. */
  collapsed?: boolean;
  /** Click target — opens the ledger once that exists. */
  onClick?: () => void;
}

export function GemBalance({ collapsed = false, onClick }: GemBalanceProps) {
  const { data } = useGems(true);
  const { shown, delta } = useRollingCount(data?.balance);
  const spent = delta < 0;

  const label =
    data == null
      ? "Gems"
      : `${data.balance} ${data.balance === 1 ? "gem" : "gems"}`;

  return (
    <Tooltip title={label} placement={collapsed ? "right" : "top"}>
      <Box
        component={onClick ? "button" : "div"}
        onClick={onClick}
        aria-label={label}
        sx={{
          // Anchors the change floater, which is absolutely positioned so it can
          // never nudge the row it rises out of.
          position: "relative",
          display: "flex",
          flexDirection: collapsed ? "column" : "row",
          alignItems: "center",
          justifyContent: "center",
          gap: collapsed ? "2px" : "0.34em",
          // Clearance for the rule above; no box, so there is nothing else to pad.
          paddingTop: collapsed ? 0 : "9px",
          border: "none",
          background: "none",
          cursor: onClick ? "pointer" : "default",
          width: "100%",
          color: TEXT_PRIMARY,
          // Roboto, per the theme's rule that changing numerals are numeric-font;
          // tabular figures keep the width steady so the roll can't jitter the row.
          fontFamily: FONT.numeric,
          fontWeight: FONT_WEIGHT.medium,
          fontVariantNumeric: "tabular-nums",
          fontSize: "1rem",
          lineHeight: 1,

          // The ledger rule: a gilt hairline above, and the balance's only chrome.
          // Brightest at the centre and transparent at both ends, reusing the
          // Rankings tab-indicator gradient — which is what lets it survive the 56px
          // rail, where a flat rule ends in a visible stub. DROPPED when collapsed:
          // there, with the rail this narrow, there is nothing left for it to divide.
          "&::before": collapsed
            ? undefined
            : {
                content: '""',
                position: "absolute",
                top: 0,
                left: 0,
                right: 0,
                height: "1px",
                background: `linear-gradient(90deg, transparent 0%, ${ACCENT_PRIMARY} 28%,`
                  + ` ${ACCENT_BRIGHT} 50%, ${ACCENT_PRIMARY} 72%, transparent 100%)`,
                transition: "background 0.25s ease, box-shadow 0.25s ease",
                // The change flash lives in the rule, because there is no plate to
                // wash. Deliberately the SAME for an award and a spend — the count's
                // direction and the floater's sign already say which, and tinting a
                // spend red would read as an error on a deliberate purchase.
                ...(delta !== 0 && {
                  background: `linear-gradient(90deg, transparent 0%, ${ACCENT_BRIGHT} 24%,`
                    + ` ${ACCENT_BRIGHT} 76%, transparent 100%)`,
                  boxShadow: `0 0 6px rgba(${GILT_CHANNELS} / 0.5)`,
                }),
              },
          "&:hover": onClick ? { color: ACCENT_BRIGHT } : undefined,
        }}
      >
        <SmallIcon name="gem" size={20} />
        <Box component="span" sx={{ display: "inline-block" }}>
          {data == null ? "—" : shown}
        </Box>
        {/* The floater. Only while a change is settling, and it never affects
            layout — absolutely positioned out of the row. */}
        {delta !== 0 && (
          <Box
            component="span"
            aria-hidden
            sx={{
              position: "absolute",
              // Expanded: tucked to the right, clear of the centred gem+figure.
              // Collapsed: centred, since there is no horizontal room to sit beside.
              ...(collapsed
                ? { left: 0, right: 0, top: "-13px", textAlign: "center" }
                : { right: "14px", top: "-11px" }),
              fontSize: "0.72rem",
              fontWeight: FONT_WEIGHT.bold,
              color: spent ? "#9fc3ef" : "#ffdf8a",
              textShadow: "0 1px 2px rgba(0,0,0,0.8)",
              pointerEvents: "none",
              animation: "gemFloat 0.62s ease-out forwards",
              "@keyframes gemFloat": {
                "0%": { opacity: 0, transform: "translateY(6px)" },
                "25%": { opacity: 1 },
                "100%": { opacity: 0, transform: "translateY(-8px)" },
              },
            }}
          >
            {delta > 0 ? `+${delta}` : delta}
          </Box>
        )}
      </Box>
    </Tooltip>
  );
}

export default GemBalance;
