import { useEffect, useRef, useState } from "react";
import { Box, IconButton, Stack, Typography } from "@mui/material";
import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import { useAuth } from "../auth/AuthContext";
import { FramedAvatar } from "./FramedAvatar";
import { GameButton } from "./GameButton";
import { GemGain } from "./GemGain";
import { levelForXp, titleForLevel, xpProgress } from "../xp/levels";
import type { GemAward } from "../api/gems";
import type { XpAward } from "../api/xp";
import {
  ACCENT_BRIGHT,
  ACCENT_PRIMARY,
  MAIN_WHITE,
  SURFACE_900,
  SURFACE_BLACK,
  SURFACE_BORDER,
  TEXT_MUTED,
  TEXT_SECONDARY,
} from "../constants";
import { PLAQUE } from "../theme/tokens";

const MEDALLION = 84;
const FILL_MS = 1400;

interface XpGainProps {
  /** The award to celebrate. A NEW award object re-runs the animation. */
  award: XpAward;
  /**
   * Gems the same event paid, when it paid any.
   *
   * Folded into this panel rather than given its own: a solve grants both at once,
   * and two competing celebrations for one action would read as two events. The
   * header changes to "Rewards earned" when this is present, since the panel is then
   * no longer only about XP.
   */
  gems?: GemAward | null;
  /** Show a dismiss (×) button; called when the user removes the block. */
  onDismiss?: () => void;
}

/**
 * The shared "you earned XP" moment: a `+X XP` floater rises, the plaque XP bar
 * fills old→new (wrapping and swapping the medallion frame if it crosses a
 * level), and a level crossing fires either a lighter inline "Level Up!" chip
 * (same Title) or a full overlay (new Title). Built for dark surfaces. Rendered
 * only on a fresh gain — mounting drives the animation.
 */
export function XpGain({ award, gems, onDismiss }: XpGainProps) {
  const { player } = useAuth();
  const before = Math.max(0, award.totalXp - award.amount);

  const [displayTotal, setDisplayTotal] = useState(before);
  const [inlineUp, setInlineUp] = useState(false);
  const [overlay, setOverlay] = useState<{ level: number; title: string } | null>(null);
  const medallionRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const from = before;
    const to = award.totalXp;
    const fromLevel = levelForXp(from);
    const toLevel = levelForXp(to);
    let lastLevel = fromLevel;
    let raf = 0;
    const start = performance.now();

    setDisplayTotal(from);
    setInlineUp(false);
    setOverlay(null);

    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / FILL_MS);
      const eased = 1 - Math.pow(1 - p, 3); // easeOutCubic
      const cur = from + (to - from) * eased;
      setDisplayTotal(cur);

      const lv = levelForXp(cur);
      if (lv !== lastLevel) {
        lastLevel = lv;
        // Pop the medallion as it ticks over a level (no re-mount → no frame reload).
        medallionRef.current?.animate(
          [{ transform: "scale(1)" }, { transform: "scale(1.16)" }, { transform: "scale(1)" }],
          { duration: 450, easing: "ease" },
        );
      }

      if (p < 1) {
        raf = requestAnimationFrame(tick);
      } else {
        setDisplayTotal(to);
        if (toLevel > fromLevel) {
          if (titleForLevel(toLevel) !== titleForLevel(fromLevel)) {
            setOverlay({ level: toLevel, title: titleForLevel(toLevel) }); // new Title → big moment
          } else {
            setInlineUp(true); // same Title → lighter chip
          }
        }
      }
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
    // A new award object is a new event to animate.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [award]);

  const prog = xpProgress(Math.round(displayTotal));
  const pct = prog.xpForNextLevel > 0 ? Math.min(100, (100 * prog.xpIntoLevel) / prog.xpForNextLevel) : 0;

  return (
    <Box
      sx={{
        border: `1px solid ${SURFACE_BORDER}`,
        borderRadius: 1,
        backgroundColor: SURFACE_900,
        p: 1.5,
      }}
    >
      <Stack direction="row" sx={{ alignItems: "center", justifyContent: "space-between", mb: 1 }}>
        <Typography
          sx={{
            color: TEXT_MUTED,
            fontSize: "0.7rem",
            fontWeight: 700,
            letterSpacing: "0.06em",
            textTransform: "uppercase",
          }}
        >
          {gems ? "Rewards earned" : "Experience earned"}
        </Typography>
        {onDismiss && (
          <IconButton
            aria-label="Dismiss"
            size="small"
            onClick={onDismiss}
            sx={{ color: TEXT_MUTED, p: 0.25, mt: "-4px", mr: "-4px", "&:hover": { color: MAIN_WHITE } }}
          >
            <CloseRoundedIcon sx={{ fontSize: 16 }} />
          </IconButton>
        )}
      </Stack>

      <Stack direction="row" sx={{ alignItems: "center", gap: 1.5 }}>
        <Box ref={medallionRef} sx={{ flexShrink: 0, transformOrigin: "center" }}>
          <FramedAvatar username={player?.username ?? ""} avatarKey={player?.avatarKey} title={prog.title} size={MEDALLION} />
        </Box>

        <Box sx={{ flex: 1, minWidth: 0, position: "relative" }}>
          {/* +X XP rises and fades, once, on mount.
              `key` remounts it when a new award arrives, which is what replays the animation.
              The effect below re-runs on a new award, but a CSS animation that has already
              finished does not restart just because a prop changed — without this, a second
              award in the same mounted panel would fill the bar with no floater. */}
          <Box
            key={award.totalXp}
            sx={{
              position: "absolute",
              right: 0,
              top: "-8px",
              fontWeight: 800,
              fontSize: "1.05rem",
              color: ACCENT_BRIGHT,
              textShadow: "0 1px 2px rgba(0,0,0,0.6)",
              pointerEvents: "none",
              "@keyframes xpRise": {
                "0%": { opacity: 0, transform: "translateY(8px)" },
                "12%": { opacity: 1 },
                "60%": { opacity: 1, transform: "translateY(-16px)" },
                "100%": { opacity: 0, transform: "translateY(-38px)" },
              },
              // `forwards` is REQUIRED, not polish. Without a fill mode the element reverts to
              // its own styles when the animation ends — and those set no opacity, so it snapped
              // back to fully visible at top:-8px and sat there on top of the Level Up chip.
              animation: "xpRise 2.2s ease-out forwards",
            }}
          >
            +{award.amount} XP
          </Box>

          {/* Title and level share a line; the chip gets its own. It used to sit in this row
              behind an `ml: auto`, which works at the width of a game page but not in the daily
              puzzle's 300px side panel — a long Title, "Level 12" and the chip together left the
              chip a few characters wide, so it wrapped mid-word. Its own row means `nowrap` can
              hold without overflowing, whatever the Title's length. */}
          <Stack sx={{ alignItems: "flex-start", gap: 0.5, mb: 0.75, minWidth: 0 }}>
            <Stack direction="row" sx={{ alignItems: "center", gap: 1, minWidth: 0, maxWidth: "100%" }}>
              <Typography noWrap sx={{ color: ACCENT_PRIMARY, fontWeight: 700, fontSize: "0.95rem", minWidth: 0 }}>
                {prog.title}
              </Typography>
              <Typography noWrap sx={{ color: TEXT_MUTED, fontSize: "0.8rem", flexShrink: 0 }}>
                Level {prog.level}
              </Typography>
            </Stack>
            {inlineUp && (
              <Box
                sx={{
                  fontSize: "0.65rem",
                  fontWeight: 800,
                  letterSpacing: "0.08em",
                  textTransform: "uppercase",
                  whiteSpace: "nowrap",
                  color: "#1a1206",
                  background: `linear-gradient(180deg, ${ACCENT_BRIGHT}, ${ACCENT_PRIMARY})`,
                  padding: "2px 8px",
                  borderRadius: 999,
                  boxShadow: "0 1px 4px rgba(0,0,0,0.45)",
                  "@keyframes chipPop": {
                    "0%": { transform: "scale(0.6)", opacity: 0 },
                    "60%": { transform: "scale(1.14)" },
                    "100%": { transform: "scale(1)", opacity: 1 },
                  },
                  animation: "chipPop 0.5s cubic-bezier(0.2, 1.4, 0.5, 1)",
                }}
              >
                Level Up!
              </Box>
            )}
          </Stack>

          {/* Plaque XP bar (matches the nav card). Width is driven per-frame, so
              no CSS transition. */}
          <Box
            sx={{
              height: 10,
              borderRadius: 1,
              backgroundColor: SURFACE_BLACK,
              overflow: "hidden",
              border: "1px solid rgba(0, 0, 0, 0.55)",
              boxShadow: "0 1px 3px rgba(0, 0, 0, 0.55)",
            }}
          >
            <Box
              sx={{
                height: "100%",
                width: `${pct}%`,
                borderRadius: "999px",
                background: [
                  `linear-gradient(180deg, rgb(${PLAQUE.rim} / 0.4) 0%, rgb(${PLAQUE.rim} / 0) 45%)`,
                  `linear-gradient(180deg, ${PLAQUE.lift} 0%, ${PLAQUE.fill} 55%, ${PLAQUE.fill} 100%)`,
                ].join(", "),
                boxShadow: `inset 0 1px 0 rgb(${PLAQUE.rim} / ${PLAQUE.rimAlpha})`,
              }}
            />
          </Box>
          {/* Gems share the bar's caption line rather than taking a row of their own —
              this panel renders in the daily puzzle's ~300px side column, where every
              extra row pushes the board content down. */}
          <Stack
            direction="row"
            sx={{ mt: 0.5, alignItems: "center", justifyContent: gems ? "space-between" : "flex-end", gap: 1 }}
          >
            {gems && <GemGain amount={gems.amount} size={16} />}
            <Typography sx={{ fontSize: "0.72rem", color: TEXT_MUTED, fontVariantNumeric: "tabular-nums" }}>
              {Math.round(prog.xpIntoLevel)} / {prog.xpForNextLevel} XP
            </Typography>
          </Stack>
        </Box>
      </Stack>

      {/* New-Title celebration overlay. */}
      {overlay && (
        <Box
          onClick={() => setOverlay(null)}
          sx={{
            position: "fixed",
            inset: 0,
            display: "grid",
            placeItems: "center",
            backgroundColor: "rgba(8, 6, 4, 0.55)",
            zIndex: 1400,
            "@keyframes xpFade": { from: { opacity: 0 }, to: { opacity: 1 } },
            animation: "xpFade 0.25s ease",
          }}
        >
          <Box
            onClick={(e) => e.stopPropagation()}
            sx={{
              position: "relative",
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              gap: 0.5,
              px: 6,
              pt: 5,
              pb: 3.5,
              "@keyframes xpPop": { from: { transform: "scale(0.82)" }, to: { transform: "scale(1)" } },
              animation: "xpPop 0.35s cubic-bezier(0.2, 1.3, 0.5, 1)",
              // Radial gold glow behind the medallion.
              "&::before": {
                content: '""',
                position: "absolute",
                width: 320,
                height: 320,
                top: 8,
                left: "50%",
                transform: "translateX(-50%)",
                background: "radial-gradient(closest-side, rgba(224,191,106,0.5), rgba(224,191,106,0) 70%)",
                zIndex: 0,
              },
            }}
          >
            <Box sx={{ position: "relative", zIndex: 1, filter: "drop-shadow(0 0 10px rgba(224,191,106,0.6))" }}>
              <FramedAvatar username={player?.username ?? ""} avatarKey={player?.avatarKey} title={overlay.title} size={170} />
            </Box>
            <Typography sx={{ zIndex: 1, mt: 1.25, letterSpacing: "0.22em", fontSize: "0.8rem", fontWeight: 800, color: ACCENT_BRIGHT, textTransform: "uppercase" }}>
              New Title
            </Typography>
            <Typography sx={{ zIndex: 1, fontSize: "1.9rem", fontWeight: 800, color: MAIN_WHITE, textShadow: "0 2px 6px rgba(0,0,0,0.6)" }}>
              {overlay.title}
            </Typography>
            <Typography sx={{ zIndex: 1, fontSize: "0.9rem", color: TEXT_SECONDARY }}>Level {overlay.level}</Typography>
            <Box sx={{ zIndex: 1, mt: 1.75 }}>
              <GameButton variant="primary" onClick={() => setOverlay(null)}>
                Continue
              </GameButton>
            </Box>
          </Box>
        </Box>
      )}
    </Box>
  );
}
