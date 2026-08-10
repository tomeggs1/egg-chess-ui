import { useState } from "react";
import { Box, Stack, Typography } from "@mui/material";
import { GamePanel } from "./GamePanel";
import { FramedAvatar } from "./FramedAvatar";
import { LevelBadge } from "./LevelBadge";
import { ProgressDialog } from "./ProgressDialog";
import titleFlairLeft from "../assets/images/title-flair-left.webp";
import titleFlairRight from "../assets/images/title-flair-right.webp";
import { useXp } from "../hooks/useXp";
import { ACCENT_PRIMARY, MAIN_WHITE, SURFACE_800, SURFACE_BLACK, TEXT_SECONDARY } from "../constants";
import { PLAQUE } from "../theme/tokens";

interface NavPlayerCardProps {
  username: string;
  avatarKey?: string | null;
  /**
   * Render permanently expanded and non-interactive — for showing the card in a
   * popover (e.g. from the collapsed rail's avatar) rather than the inline rail
   * toggle.
   */
  alwaysOpen?: boolean;
}

/** The framed medallion's footprint. The avatar fills the constant central hole
 *  (HOLE_RATIO of this); the ring/ornaments vary around it per Title. */
const AVATAR_SIZE = 100;
const HOLE_RATIO = 0.476; // must match FramedAvatar
const LEVEL_BADGE_SIZE = 28;
// The hole (and the avatar in it) is constant while the ring/ornaments vary per
// Title, so anchor the badge to the HOLE's lower-right 45° point — a constant
// spot — rather than the ring. It paints over the frame at the avatar's corner.
const HOLE_RADIUS = (AVATAR_SIZE * HOLE_RATIO) / 2;
const LEVEL_BADGE_INSET = AVATAR_SIZE / 2 - HOLE_RADIUS * Math.SQRT1_2 - LEVEL_BADGE_SIZE / 2 - 5;

/**
 * The player's profile card in the (expanded) nav rail. A GamePanel-framed card
 * with two states that ease between each other:
 *   - collapsed: medallion at the left, username (white) + Title (gold) to its right;
 *   - expanded (on click): the medallion eases to the top-centre — larger and
 *     ~20px above the panel — with the username, Title, and XP progress centred
 *     below it.
 *
 * Title/XP come from the XP endpoint; identity is passed in from the auth context.
 */
export function NavPlayerCard({ username, avatarKey, alwaysOpen = false }: NavPlayerCardProps) {
  const [openState, setOpen] = useState(false);
  const open = alwaysOpen || openState;
  const [progressOpen, setProgressOpen] = useState(false);
  const { data: xp } = useXp(true);

  const title = xp?.title ?? "…";
  const pct = xp && xp.xpForNextLevel > 0 ? Math.min(100, Math.round((xp.xpIntoLevel / xp.xpForNextLevel) * 100)) : 0;

  return (
    <>
    <GamePanel
      // No inner padding: the card's gilt border already reserves ~19px, and the
      // 80px framed avatar needs every px of the content area.
      inset={0}
      surface={SURFACE_800}
      role={alwaysOpen ? undefined : "button"}
      aria-expanded={alwaysOpen ? undefined : open}
      onClick={alwaysOpen ? undefined : () => setOpen((v) => !v)}
      sx={{
        borderRadius: 0,
        cursor: alwaysOpen ? "default" : "pointer",
        // Fixed heights per state. The collapsed card is intentionally shorter
        // than the framed avatar, so the medallion overflows into (and renders
        // over) the top/bottom border. Expanded is taller to fit the medallion
        // (now top-centred) plus the name/Title/XP stacked below it, and grows
        // 15px wider so it spills halfway into the stone divider on its right
        // (the nav lets this overflow through — see NavBar).
        height: open ? 256 : 96,
        width: open ? "calc(100% + 15px)" : "100%",
        transition: "height 0.2s ease, width 0.2s ease",
      }}
    >
      {/* Content is NOT clipped: the medallion is larger than the content area
          and (when expanded) extends above the panel. zIndex lifts it ABOVE the
          gilt border art (which GamePanel draws on top). Children are absolutely
          positioned and eased between the collapsed and expanded layouts. */}
      <Box sx={{ height: "100%", overflow: "visible", position: "relative", zIndex: 10 }}>
        {/* Avatar + level badge. Eases from left / vertically-centred (collapsed)
            to top-centre (expanded) — larger and ~20px above the panel top.
            Anchored by its centre so the scale grows symmetrically; both states
            share one transform structure so it interpolates smoothly. */}
        <Box
          sx={{
            position: "absolute",
            width: AVATAR_SIZE,
            height: AVATAR_SIZE,
            transformOrigin: "center center",
            zIndex: 2,
            transition: "left 0.25s ease, top 0.25s ease, transform 0.25s ease",
            ...(open
              ? { left: "50%", top: "30px", transform: "translate(-50%, -50%) scale(1.8)" }
              : { left: "30px", top: "29px", transform: "translate(-50%, -50%) scale(1)" }),
          }}
        >
          <Box sx={{ position: "relative", display: "flex" }}>
            <FramedAvatar username={username} avatarKey={avatarKey} title={xp?.title} size={AVATAR_SIZE} />
            {/* Collapsed only: the badge rides the medallion. When expanded it
                moves down beside the "Level" row (and would scale huge here). */}
            {!open && (
              <Box sx={{ position: "absolute", right: LEVEL_BADGE_INSET, bottom: LEVEL_BADGE_INSET }}>
                <LevelBadge level={xp?.level} size={LEVEL_BADGE_SIZE} />
              </Box>
            )}
          </Box>
        </Box>

        {/* Name + Title (+ XP when expanded). Sits to the right of the medallion
            when collapsed, or centred below it when expanded. */}
        <Box
          sx={{
            position: "absolute",
            display: "flex",
            flexDirection: "column",
            minWidth: 0,
            transition: "left 0.25s ease, top 0.25s ease, transform 0.25s ease, width 0.25s ease",
            ...(open
              ? {
                  left: "50%",
                  top: "100px",
                  transform: "translate(-50%, 0)",
                  width: "100%",
                  alignItems: "center",
                  textAlign: "center",
                }
              : {
                  left: "82px",
                  top: "50%",
                  transform: "translate(0, -50%)",
                  alignItems: "flex-start",
                  textAlign: "left",
                }),
          }}
        >
          <Typography
            noWrap
            sx={{
              color: MAIN_WHITE,
              fontWeight: 700,
              fontSize: open ? "20px" : "18px",
              lineHeight: 1.3,
              maxWidth: "100%",
              // Engraved into the stone: a faint light lip along the bottom edge
              // and a soft dark shadow along the top (the carved groove).
              textShadow: "0 1px 0 rgba(255, 255, 255, 0.15), 0 -1px 2px rgba(0, 0, 0, 0.6)",
            }}
          >
            {username}
          </Typography>
          {/* Title, flanked by gold flourishes when expanded (arrowheads point
              inward). Collapsed, the Stack holds just the Title, so the left-
              aligned header is unchanged. */}
          <Stack
            direction="row"
            sx={{ alignItems: "center", justifyContent: "center", gap: 0.5, maxWidth: "100%", px: 0.5 }}
          >
            {open && (
              <Box
                component="img"
                src={titleFlairLeft}
                alt=""
                aria-hidden
                sx={{ height: 11, flexShrink: 0, display: "block" }}
              />
            )}
            <Typography
              noWrap
              sx={{
                color: ACCENT_PRIMARY,
                fontWeight: 600,
                fontSize: open ? "17px" : "16px",
                lineHeight: 1.3,
                maxWidth: "100%",
                // Same engraved treatment as the username, a touch softer for the Title.
                textShadow: "0 1px 0 rgba(255, 255, 255, 0.1), 0 -1px 1px rgba(0, 0, 0, 0.5)",
              }}
            >
              {title}
            </Typography>
            {open && (
              <Box
                component="img"
                src={titleFlairRight}
                alt=""
                aria-hidden
                sx={{ height: 11, flexShrink: 0, display: "block" }}
              />
            )}
          </Stack>

          {open && (
            // Row: level badge · "Level" · the XP bar (with the XP count tucked
            // under the bar). The badge lives here when expanded (moved off the
            // medallion). The bar takes the remaining width.
            <Stack direction="row" sx={{ width: "100%", mt: 1.5, alignItems: "center", gap: 1 }}>
              <LevelBadge level={xp?.level} size={35} />
              <Typography sx={{ color: TEXT_SECONDARY, fontSize: "16px", fontWeight: 600, flexShrink: 0 }}>
                Level
              </Typography>
              <Box sx={{ flex: 1, minWidth: 0 }}>
                {/* Track + fill styled like the nav's active-row plaque: the fill
                    carries the same vertical blue gradient and the plate's inset
                    light rim; the track gets a dark edge + drop shadow so it reads
                    as a recessed channel. */}
                <Box
                  sx={{
                    height: 10,
                    borderRadius: 1,
                    backgroundColor: SURFACE_BLACK,
                    overflow: "hidden",
                    border: "1px solid rgba(100, 100, 100, 0.55)",
                    boxShadow: "0 1px 3px rgba(0, 0, 0, 0.55)",
                  }}
                >
                  <Box
                    sx={{
                      height: "100%",
                      width: `${pct}%`,
                      // Capsule: caps the leading (right) end with a rounded edge.
                      // The left matches the track's own rounding.
                      borderRadius: "999px",
                      // Light only at the TOP: a pale-blue highlight fading out by
                      // mid-height over the plaque blue (which darkens downward).
                      // No bottom shoulder/rim, so the sheen reads as top-only.
                      background: [
                        `linear-gradient(180deg, rgb(${PLAQUE.rim} / 0.4) 0%, rgb(${PLAQUE.rim} / 0) 45%)`,
                        `linear-gradient(180deg, ${PLAQUE.lift} 0%, ${PLAQUE.fill} 55%, ${PLAQUE.fill} 100%)`,
                      ].join(", "),
                      boxShadow: `inset 0 1px 0 rgb(${PLAQUE.rim} / ${PLAQUE.rimAlpha})`,
                    }}
                  />
                </Box>
                <Typography sx={{ color: TEXT_SECONDARY, fontSize: "0.7rem", mt: 0.5, textAlign: "right" }}>
                  {xp ? `${xp.xpIntoLevel} / ${xp.xpForNextLevel} XP` : ""}
                </Typography>
              </Box>
            </Stack>
          )}
          {open && (
            // Opens the XP ledger. stopPropagation so this click doesn't reach the
            // card's collapse toggle (the rest of the card still collapses on click).
            <Typography
              component="button"
              onClick={(e) => {
                e.stopPropagation();
                setProgressOpen(true);
              }}
              sx={{
                mt: 1,
                alignSelf: "center",
                border: "none",
                background: "none",
                p: 0,
                cursor: "pointer",
                color: TEXT_SECONDARY,
                fontSize: "0.72rem",
                fontWeight: 600,
                letterSpacing: "0.02em",
                transition: "color 0.15s ease",
                "&:hover": { color: MAIN_WHITE },
              }}
            >
              View Progress ›
            </Typography>
          )}
        </Box>
      </Box>
    </GamePanel>
      {/* Sibling of GamePanel (not a child): MUI portals it to <body>, but React
          synthetic events still bubble through the JSX tree — as a child its
          clicks would reach the card's collapse onClick. */}
      <ProgressDialog open={progressOpen} onClose={() => setProgressOpen(false)} />
    </>
  );
}
