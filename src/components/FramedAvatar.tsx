import { Box } from "@mui/material";
import { PlayerAvatar } from "./PlayerAvatar";
import { frameForTitle } from "../data/titleFrames";

/**
 * The transparent hole's diameter as a fraction of the frame image. Every frame
 * is normalized to this, so the hole — and therefore the avatar sitting in it —
 * is the SAME size and position for every Title. The ring and ornaments vary
 * within the image around that constant hole. (Keep in sync with the extraction:
 * HK = 1 / HOLE_RATIO.)
 */
const HOLE_RATIO = 0.476;

/**
 * A dark glow that hugs the frame's shape (drop-shadow follows the ring's alpha).
 * ONLY for light backgrounds — currently the game-over crest parchment, the one
 * light-surface avatar in the app. Tuned in prototypes/avatar-frames.html: a tight
 * aura + a softer offset drop, both fully opaque black. On dark surfaces the
 * frames read fine without it, so `glow` is off by default.
 */
const CREST_GLOW = "drop-shadow(0 0 4px rgba(0, 0, 0, 1)) drop-shadow(0 2px 6px rgba(0, 0, 0, 1))";

interface FramedAvatarProps {
  username: string;
  avatarKey?: string | null;
  /** The player's XP Title; selects the frame art. No matching frame → plain avatar. */
  title?: string | null;
  /** The frame image (medallion) footprint in px. The avatar fills the constant hole. */
  size?: number;
  /** Add the dark crest glow behind the ring. Only for light backgrounds. */
  glow?: boolean;
}

/**
 * A player's avatar with a decorative ring frame chosen by their Title. The frame
 * fills a `size`×`size` box; the portrait is centered and sized to the frame's
 * constant transparent hole (so it's identical across every Title). The ring and
 * ornaments — which vary per Title — occupy the rest of the image and may
 * overflow the card border (the card allows that). Falls back to a plain avatar
 * when the Title has no frame.
 */
export function FramedAvatar({ username, avatarKey, title, size = 56, glow }: FramedAvatarProps) {
  const frame = frameForTitle(title);
  if (!frame) {
    return <PlayerAvatar username={username} avatarKey={avatarKey} size={size} />;
  }
  const portrait = Math.round(size * HOLE_RATIO);
  return (
    <Box sx={{ position: "relative", width: size, height: size, flexShrink: 0 }}>
      {/* Portrait centered in the constant hole. */}
      <Box sx={{ position: "absolute", inset: 0, display: "grid", placeItems: "center" }}>
        <PlayerAvatar username={username} avatarKey={avatarKey} size={portrait} />
      </Box>
      {/* Frame fills the box on top; its hole reveals the portrait. The glow (light
          backgrounds only) is a drop-shadow on this image, so it follows the ring. */}
      <Box
        component="img"
        src={frame.src}
        alt=""
        aria-hidden
        sx={{
          position: "absolute",
          inset: 0,
          width: "100%",
          height: "100%",
          pointerEvents: "none",
          ...(glow ? { filter: CREST_GLOW } : {}),
        }}
      />
    </Box>
  );
}
