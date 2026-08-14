import { Avatar, Badge, Box, type SxProps, type Theme } from "@mui/material";
import { AVATAR_PRESETS_BY_KEY, fallbackColor } from "../data/avatars";
import { botAvatarSrc } from "../data/botAvatars";
import { ACCENT_BRIGHT, ACCENT_PRIMARY, COLOR_SUCCESS, SURFACE_800, TEXT_MUTED, TEXT_PRIMARY } from "../constants";

interface PlayerAvatarProps {
  username: string;
  /** Preset key, or null/undefined for the initials fallback. */
  avatarKey?: string | null;
  /** Diameter in px (the face). A gilt rim, if enabled, is added around it. */
  size?: number;
  /** Tooltip / accessible label; defaults to the username. */
  title?: string;
  /**
   * Wrap the face in a raised gilt medallion rim (bright top lip, bevelled
   * shadow) — the app's default avatar "chrome". Adds ~8% of `size` of footprint
   * on every edge. Off by default so plain sites are unaffected.
   */
  rim?: boolean;
  /**
   * Online status. When provided, a colored status dot is shown (green online,
   * grey offline); omit it where presence isn't known to show no dot.
   */
  online?: boolean;
  sx?: SxProps<Theme>;
}

/**
 * Renders a player's avatar: the chosen preset medallion image when the player
 * has one, otherwise the first letter of their username on a solid color
 * derived deterministically from the name. Optionally overlays a presence dot.
 */
export function PlayerAvatar({ username, avatarKey, size = 40, title, rim, online, sx }: PlayerAvatarProps) {
  // Two catalogs behind one opaque key: the player presets, and bot portraits
  // (keyed "bot-<code>"). Bots live apart so they can't appear in the picker.
  const preset = avatarKey ? AVATAR_PRESETS_BY_KEY[avatarKey] : undefined;
  const src = preset?.src ?? (avatarKey ? botAvatarSrc(avatarKey, size) : undefined);

  const face = src ? (
    <Avatar
      src={src}
      alt={title ?? preset?.label ?? username}
      title={title ?? username}
      sx={{ width: size, height: size, bgcolor: "transparent", ...sx }}
    />
  ) : (
    <Avatar
      title={title ?? username}
      sx={{
        width: size,
        height: size,
        fontSize: size * 0.44,
        fontWeight: 700,
        lineHeight: 1,
        color: TEXT_PRIMARY,
        bgcolor: fallbackColor(username || "?"),
        userSelect: "none",
        ...sx,
      }}
    >
      {(username.trim()[0] ?? "?").toUpperCase()}
    </Avatar>
  );

  // Optional gilt rim: a raised gold ring the face sits inside. The ring is
  // padding around a linear-gradient plate; the shadows carve the bevel.
  const ring = Math.max(2, Math.round(size * 0.08));
  const avatar = rim ? (
    <Box
      sx={{
        width: size + ring * 2,
        height: size + ring * 2,
        boxSizing: "border-box",
        p: `${ring}px`,
        borderRadius: "50%",
        display: "grid",
        placeItems: "center",
        flexShrink: 0,
        background: `linear-gradient(145deg, ${ACCENT_BRIGHT} 0%, ${ACCENT_PRIMARY} 55%, ${ACCENT_PRIMARY} 100%)`,
        boxShadow: [
          "inset 0 1px 1px rgba(255, 255, 255, 0.55)", // top highlight lip
          "inset 0 -2px 3px rgba(0, 0, 0, 0.45)", // bottom bevel shadow
          "0 1px 3px rgba(0, 0, 0, 0.5)", // drop shadow
        ].join(", "),
      }}
    >
      {face}
    </Box>
  ) : (
    face
  );

  if (online === undefined) {
    return avatar;
  }

  return (
    <Badge
      overlap="circular"
      variant="dot"
      anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
      sx={{
        "& .MuiBadge-badge": {
          backgroundColor: online ? COLOR_SUCCESS : TEXT_MUTED,
          color: online ? COLOR_SUCCESS : TEXT_MUTED,
          boxShadow: `0 0 0 2px ${SURFACE_800}`,
        },
      }}
    >
      {avatar}
    </Badge>
  );
}
