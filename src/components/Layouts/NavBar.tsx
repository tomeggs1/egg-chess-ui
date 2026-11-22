import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { NavLink } from "react-router-dom";
import Stack from "@mui/material/Stack";
import ChevronRightRoundedIcon from "@mui/icons-material/ChevronRightRounded";
import ChevronLeftRoundedIcon from "@mui/icons-material/ChevronLeftRounded";
// Expanded rail gets the full crest; collapsed keeps the small square mark,
// which stays legible at 40px where the crest's wordmark would not.
import AppLogo from "../../assets/images/hp-chess-nav-logo.webp";
import AppMark from "../../assets/images/HPSmallLogo.png";
import { SmallIcon, type SmallIconName } from "../SmallIcon";
import { ACCENT_PRIMARY, ACCENT_DECOR, ACCENT_COOL, ACCENT_GREEN, APP_NAME } from "../../constants";
import { NAV, PLAQUE, RADIUS } from "../../theme/tokens";
import { Icons, type IconComponent } from "../../icons";
import { GameButton } from "../GameButton";
import SignUpDialog from "../SignUpDialog";
import LoginDialog from "../LoginDialog";
import FriendsDialog from "../FriendsDialog";
import BoardSettingsDialog from "../BoardSettingsDialog";
import { FeedbackDialog } from "../FeedbackDialog";
import { NotificationsBell, type NotificationTarget } from "../NotificationsBell";
import { MessagesButton } from "../MessagesButton";
import { useAuth } from "../../auth/AuthContext";
import { useGame } from "../../hooks/useGame";
import { PlayerAvatar } from "../PlayerAvatar";
import { NavPlayerCard } from "../NavPlayerCard";
import { GemBalance } from "../GemBalance";
import { ProgressDialog } from "../ProgressDialog";
import { Menu } from "../Menu";
import { Box, IconButton, Popover, Tooltip } from "@mui/material";
import StartGameDialog from "../StartGameDialog";
import { OpponentType } from "../../data/types";

// Sidebar widths for the two states; collapsing swaps to a slim icon rail.
const NAV_WIDTH_EXPANDED = 220;
const NAV_WIDTH_COLLAPSED = 56;
/**
 * The crest is sized by HEIGHT, not width.
 *
 * It is portrait (0.83) where the old wordmark was landscape (1.06), so at
 * `width: 100%` it rendered 239px tall against the old 186px — shoving the
 * whole menu down and running past the rail's 16px padding. Fixing the height
 * keeps the vertical rhythm and lets the crest sit inside the padding.
 */
const NAV_LOGO_HEIGHT = 200;
// Persisted collapse preference. Only applies while signed in — signed-out
// users always see the full-width bar.
const NAV_COLLAPSED_KEY = "navCollapsed";

type MenuItem = {
  label: string;
  to?: string;
  onClick?: () => void;
  icon: IconComponent;
  iconColor?: string;
  /**
   * Painted crest that replaces `icon` for this row. `icon` stays required, so
   * anywhere that renders a MenuItem without honouring `image` — the flyout
   * Menu, for one — still has a glyph to fall back on.
   */
  image?: SmallIconName;
  subItems?: MenuItem[];
  /**
   * Extra routes that light this item, beyond `to` and its subItems' paths.
   * For sections whose pages do not live under their own prefix — a game is
   * part of Play Chess but its URL is /game/:id.
   */
  activePaths?: string[];
};

type Origin = { vertical: "top" | "bottom" | "center"; horizontal: "left" | "right" | "center" };

// The currently open flyout: which items to show, the element to anchor to, and
// optional origins (nav flyouts use the Menu defaults; settings overrides them).
type Submenu = {
  anchor: HTMLElement;
  items: MenuItem[];
  anchorOrigin?: Origin;
  transformOrigin?: Origin;
};

export default function NavBar() {
  const navigate = useNavigate();
  const { isAuthenticated, player, logout } = useAuth();
  const { pathname, state: navState } = useLocation();
  const [signUpOpen, setSignUpOpen] = useState(false);
  const [loginOpen, setLoginOpen] = useState(false);
  const [friendsOpen, setFriendsOpen] = useState(false);
  const [boardSettingsOpen, setBoardSettingsOpen] = useState(false);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [friendsTab, setFriendsTab] = useState<NotificationTarget>("friends");
  const [startGameOpen, setStartGameOpen] = useState(false);
  const [opponentType, setOpponentType] = useState<OpponentType>(OpponentType.HUMAN);
  // The nav item whose submenu is currently open, plus the element it anchors to.
  const [submenu, setSubmenu] = useState<Submenu | null>(null);
  // When the rail is collapsed, clicking the avatar opens the expanded player
  // card in a popover anchored here (there's no room to expand inline).
  const [profileAnchor, setProfileAnchor] = useState<HTMLElement | null>(null);
  const [gemLedgerOpen, setGemLedgerOpen] = useState(false);
  // Collapsed (icon-rail) preference, persisted. Gated on auth so signed-out
  // users always get the full-width bar regardless of the stored value.
  const [collapsedPref, setCollapsedPref] = useState<boolean>(() => {
    try {
      return localStorage.getItem(NAV_COLLAPSED_KEY) === "true";
    } catch {
      return false;
    }
  });
  // In-game override. Games auto-collapse the rail to give the board room, but
  // the user can still expand it — that choice is transient and deliberately
  // does NOT write to collapsedPref, so their global preference survives the
  // game. null = no override, follow the preference.
  const [gameOverride, setGameOverride] = useState<boolean | null>(null);
  const inGame = pathname.startsWith("/game/");
  // Only LIVE games auto-collapse the rail (to give the board room). Completed /
  // abandoned games — e.g. opened from history — behave like a normal page and
  // follow the saved preference. We read the shared game query (deduped with the
  // GamePage's own useGame, so no extra fetch); until it resolves, status is
  // unknown and we keep collapsing, so a fresh live game never flickers.
  const gameId = inGame ? (pathname.split("/")[2] ?? "") : "";
  const { data: currentGame } = useGame(gameId);
  const gameOver = !!currentGame && currentGame.status !== "ACTIVE";
  // Navigation hint from finished-game links (e.g. history rows) so we skip the
  // collapse immediately, before the query resolves — no flicker. The query-based
  // `gameOver` is the fallback (direct URL / refresh, where state is absent).
  const skipNavCollapse = (navState as { skipNavCollapse?: boolean } | null)?.skipNavCollapse === true;
  const forceCollapseGame = inGame && !gameOver && !skipNavCollapse;

  // NOTE: Academy training sessions deliberately do NOT auto-collapse. A live game is a
  // two-player clock running, where the board should take the screen; a training session
  // is self-paced, and having the rail vanish on entry then reappear on exit reads as the
  // page jumping rather than as focus. The session view is sized to fit beside the rail.
  const collapsed = isAuthenticated && (gameOverride ?? (forceCollapseGame || collapsedPref));

  const toggleCollapsed = () => {
    if (forceCollapseGame) {
      // Just for this live game; leave the saved preference alone.
      setGameOverride(!collapsed);
      return;
    }
    setCollapsedPref((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(NAV_COLLAPSED_KEY, String(next));
      } catch {
        // Ignore persistence failures; the in-memory choice still applies.
      }
      return next;
    });
  };

  // Tooltips only earn their keep on the collapsed icon rail — in the expanded
  // bar the labels are visible and hover tips over the horizontal icon row are
  // just noise. Wrap a single element; a no-op when expanded.
  const railTip = (label: string, node: React.ReactElement) =>
    collapsed ? (
      <Tooltip title={label} placement="right">
        {node}
      </Tooltip>
    ) : (
      node
    );

  // Close any open dialogs/menus on navigation — e.g. when an accepted challenge
  // sends both players into the game, a lingering Friends/Start Game dialog would
  // otherwise stay on top of the board. Also drops any in-game rail override, so
  // entering another game re-collapses.
  useEffect(() => {
    setSignUpOpen(false);
    setLoginOpen(false);
    setFriendsOpen(false);
    setBoardSettingsOpen(false);
    setFeedbackOpen(false);
    setStartGameOpen(false);
    setSubmenu(null);
    setProfileAnchor(null);
    setGameOverride(null);
  }, [pathname]);

  // Clear the session, THEN send the user to the public homepage.
  //
  // The order matters, and it flipped from "navigate, then clear" once
  // HomePage itself started redirecting a signed-in visitor straight to
  // /dashboard: navigating to "/" first used to be enough on its own (an
  // unguarded route, so RequireAuth could never catch it mid-session-clear),
  // but with that redirect in place it isn't terminal anymore — on whatever
  // render still has the old isAuthenticated=true, HomePage immediately
  // bounces back to /dashboard, and THAT route is the one RequireAuth guards.
  // Clearing auth first means isAuthenticated is already false by the time
  // HomePage (or RequireAuth) ever sees the new route, so neither fires.
  function handleLogout() {
    logout();
    // Deferred, not called inline: empirically, React Router does NOT land
    // this navigate() in the same commit as logout()'s state update (tested —
    // calling it right here, in either order relative to logout(), still lets
    // RequireAuth see one more render of the still-current protected route
    // with isAuthenticated already false, which fires ITS OWN redirect to
    // /noauth first). Queuing this for the next tick lets that settle, then
    // overwrites wherever it landed — so the final URL is always "/".
    setTimeout(() => navigate("/", { replace: true }), 0);
  }

  /**
   * Is the current route inside this item's section?
   *
   * Top-level items with subItems are not NavLinks — they open a flyout — so
   * they get no `isActive` and would only ever highlight while their flyout is
   * open. This walks the item's own path plus every subItem path, so "Play
   * Chess" stays lit on /play/stats and /play/history.
   *
   * Prefix matching is on the segment boundary, not the raw string: without the
   * trailing slash, /play would also claim a hypothetical /playground.
   */
  const sectionActive = (item: MenuItem): boolean => {
    const paths = [
      item.to,
      ...(item.subItems ?? []).map((s) => s.to),
      ...(item.activePaths ?? []),
    ].filter((p): p is string => p != null && p !== "/");
    return paths.some((p) => pathname === p || pathname.startsWith(`${p}/`));
  };

  const menuItems: MenuItem[] = [
    {
      label: "Play Chess",
      to: "/play",
      icon: Icons.play,
      iconColor: ACCENT_PRIMARY,
      image: "play",
      // A game is part of this section even though /game/:id sits outside /play.
      activePaths: ["/game"],
      subItems: [
        {
          label: "Play another user",
          onClick: () => {
            if (!isAuthenticated) {
              navigate("/noauth", { state: { message: "You must be logged in to play against another user." } });
              return;
            }
            setOpponentType(OpponentType.HUMAN);
            setStartGameOpen(true);
          },
          icon: Icons["play-human"],
          iconColor: ACCENT_PRIMARY,
        },
        {
          label: "Play bot",
          onClick: () => {
            if (!isAuthenticated) {
              navigate("/noauth", { state: { message: "You must be logged in to play against a bot" } });
              return;
            }
            setOpponentType(OpponentType.BOT);
            setStartGameOpen(true);
          },
          icon: Icons["play-bot"],
          iconColor: ACCENT_PRIMARY,
        },
        { label: "Stats", to: "/play/stats", icon: Icons.stats, iconColor: ACCENT_PRIMARY },
        { label: "Game History", to: "/play/history", icon: Icons.history, iconColor: ACCENT_PRIMARY },
      ],
    },
    {
      label: "Chess Puzzles",
      to: "/puzzles",
      icon: Icons.puzzles,
      iconColor: ACCENT_COOL,
      image: "puzzle",
      subItems: [
        { label: "Daily Puzzle", to: "/puzzles/daily", icon: Icons.daily, iconColor: ACCENT_COOL },
        { label: "Puzzle Academy", to: "/puzzles/academy", icon: Icons.random, iconColor: ACCENT_COOL },
        // HP puzzles reach players through the HP Chess Tutorial (under Learn
        // Chess) now. The flat /puzzles/hp list is still routed and still the
        // only view of all 70 with ratings and themes — it is kept for
        // authoring, just not advertised in the nav.
      ],
    },
    {
      label: "Learn Chess",
      to: "/learn",
      icon: Icons.learn,
      iconColor: ACCENT_DECOR,
      image: "learn",
      subItems: [
        { label: "Board Explorer", to: "/learn/board-explorer", icon: Icons.explore, iconColor: ACCENT_DECOR },
        { label: "HP Chess Tutorial", to: "/learn/hp-tutorial", icon: Icons["hp-chess"], iconColor: ACCENT_DECOR },
      ],
    },
    {
      label: "Rankings",
      to: "/rankings",
      icon: Icons.podium,
      iconColor: ACCENT_GREEN,
      image: "rankings",
    },
  ];

  const settingsMenuItems: MenuItem[] = [
    { label: "Account", to: "/settings/account", icon: Icons.profile, iconColor: ACCENT_PRIMARY },
    {
      label: "Board Settings",
      onClick: () => setBoardSettingsOpen(true),
      icon: Icons["board-settings"],
      iconColor: ACCENT_PRIMARY,
    },
    { label: "Help & Support", to: "/help", icon: Icons.help, iconColor: ACCENT_PRIMARY },
    {
      label: "Send Feedback",
      onClick: () => setFeedbackOpen(true),
      icon: Icons.feedback,
      iconColor: ACCENT_PRIMARY,
    },
    ...(player?.isAdmin
      ? [{ label: "Admin", to: "/admin", icon: Icons.admin, iconColor: ACCENT_PRIMARY }]
      : []),
    { label: "Log out", onClick: handleLogout, icon: Icons.logout, iconColor: ACCENT_PRIMARY },
  ];

  return (
    <Stack
      direction="column"
      sx={{
        backgroundColor: NAV.background,
        width: `${collapsed ? NAV_WIDTH_COLLAPSED : NAV_WIDTH_EXPANDED}px`,
        height: "100vh",
        color: NAV.textActive,
        padding: collapsed ? "8px 0px" : "8px 0px",
        justifyContent: "space-between",
        // Pin the sidebar so it stays in view while the main content scrolls.
        position: "sticky",
        top: 0,
        alignSelf: "flex-start",
        flexShrink: 0,
        // The nav itself does NOT clip: the top section scrolls on its own
        // (below), which pins the footer AND lets the expanded player card spill
        // a few px past the right edge, over the stone divider.
        overflow: "visible",
        // Above the stone divider (zIndex 1) so that spill sits on top of it.
        zIndex: 2,
        transition: "width 0.2s ease, padding 0.2s ease",
      }}
    >
      <Stack
        direction="column"
        sx={{
          gap: "24px",
          // Only this section scrolls on a short window, so the footer stays
          // pinned and its expanded card can overflow the nav's right edge.
          flex: "1 1 auto",
          minHeight: 0,
          overflowY: "auto",
          overflowX: "hidden",
        }}
      >
        {isAuthenticated && (
          <Stack direction="row" sx={{ justifyContent: collapsed ? "center" : "flex-end", marginBottom: "-20px" }}>
            {railTip(
              "Expand",
              <IconButton
                onClick={toggleCollapsed}
                size="small"
                aria-label={collapsed ? "Expand navigation" : "Collapse navigation"}
                sx={{ color: NAV.text, "&:hover": { color: NAV.textActive } }}
              >
                {collapsed ? <ChevronRightRoundedIcon /> : <ChevronLeftRoundedIcon />}
              </IconButton>,
            )}
          </Stack>
        )}
        <Stack direction="column" sx={{ alignItems: "center" }}>
          {railTip(
            APP_NAME,
            <NavLink to={isAuthenticated ? "/dashboard" : "/"} style={{ textDecoration: "none" }}>
              <img
                src={collapsed ? AppMark : AppLogo}
                alt={APP_NAME}
                style={
                  collapsed
                    ? { width: "40px", display: "block" }
                    : { height: `${NAV_LOGO_HEIGHT}px`, width: "auto", maxWidth: "100%", display: "block" }
                }
              />
            </NavLink>,
          )}
        </Stack>
        <Stack direction="column" component="nav" sx={{ gap: "4px" }}>
          {menuItems.map((item) => {
            const { label, to, icon: Icon, iconColor, image, subItems } = item;
            const hasSubItems = subItems != null && subItems.length > 0;

            // Shared row style; collapsed centers the icon and hides the label.
            //
            // The active row is a plaque: a CSS moss plate plus a three-sliced
            // gilt cap. The cap is dropped when collapsed — with no label there
            // is nothing for it to terminate, and at 40px of content it would
            // land on the icon.
            const rowSx = (active: boolean) => ({
              position: "relative",
              alignItems: "center",
              justifyContent: collapsed ? "center" : "flex-start",
              gap: collapsed ? 0 : "12px",
              padding: "10px 12px",
              // Reserve the active row's gilt-cap gutter on EVERY expanded row so
              // the submenu chevrons line up whether or not the row is active —
              // the cap simply fills this space when active.
              ...(collapsed ? {} : { paddingRight: `${PLAQUE.cap.width + 6}px` }),
              borderRadius: `${RADIUS.md}px`,
              cursor: "pointer",
              color: active ? NAV.textActive : NAV.text,
              fontWeight: active ? 600 : 500,
              transition: "background-color 0.15s ease, color 0.15s ease",
              ...(active
                ? {
                    overflow: "hidden",
                    background: `linear-gradient(180deg, ${PLAQUE.lift} 0%, ${PLAQUE.fill} 22%, ${PLAQUE.fill} 78%, ${PLAQUE.lift} 100%)`,
                    boxShadow: [
                      `inset 0 1px 0 rgb(${PLAQUE.rim} / ${PLAQUE.rimAlpha})`,
                      `inset 0 -1px 0 rgb(${PLAQUE.rim} / ${PLAQUE.rimAlpha * 0.8})`,
                      "0 1px 3px rgba(0, 0, 0, 0.55)",
                    ].join(", "),
                    ...(collapsed
                      ? {}
                      : {
                          // Right gutter is reserved in the base style above; here
                          // the cap just fills it.
                          "&::after": {
                            content: '""',
                            position: "absolute",
                            top: 0,
                            bottom: -1,
                            right: 0,
                            width: `${PLAQUE.cap.width}px`,
                            borderStyle: "solid",
                            borderWidth: `${PLAQUE.cap.rimWidth}px 0`,
                            borderImage: `url(${PLAQUE.cap.art}) ${PLAQUE.cap.slice} fill`,
                          },
                        }),
                  }
                : { "&:hover": { backgroundColor: NAV.hover, color: NAV.textActive } }),
            });
            // Raster art wins over the glyph when a row supplies it. Shared so
            // the two render branches below cannot drift apart.
            const glyph = image ? (
              <SmallIcon name={image} />
            ) : (
              <Icon fontSize="medium" htmlColor={iconColor} />
            );
            // When collapsed, a tooltip stands in for the hidden label.
            const withTip = (node: React.ReactElement) =>
              collapsed ? (
                <Tooltip key={label} title={label} placement="right">
                  {node}
                </Tooltip>
              ) : (
                node
              );

            // Items with subItems open a flyout Menu; the rest navigate directly.
            if (hasSubItems) {
              const isOpen = submenu?.items === subItems;
              return withTip(
                <Stack
                  key={label}
                  direction="row"
                  onClick={(e) => setSubmenu({ anchor: e.currentTarget, items: subItems })}
                  sx={rowSx(isOpen || sectionActive(item))}
                >
                  {glyph}
                  {!collapsed && <span style={{ flex: 1 }}>{label}</span>}
                  {!collapsed && <ChevronRightRoundedIcon fontSize="small" />}
                </Stack>,
              );
            }

            return (
              <NavLink
                key={label}
                to={to ?? "/"}
                style={{ textDecoration: "none" }}
                children={({ isActive }) =>
                  withTip(
                    <Stack direction="row" sx={rowSx(isActive)}>
                      {glyph}
                      {!collapsed && <span>{label}</span>}
                    </Stack>,
                  )
                }
              />
            );
          })}
          <Menu
            open={submenu != null}
            anchorEl={submenu?.anchor ?? null}
            items={submenu?.items ?? []}
            onClose={() => setSubmenu(null)}
            anchorOrigin={submenu?.anchorOrigin}
            transformOrigin={submenu?.transformOrigin}
          />
        </Stack>
      </Stack>
      {isAuthenticated ? (
        <Stack direction="column" sx={{ gap: "10px", flexShrink: 0 }}>
          {/* Gems, ABOVE the player card rather than below it. The card is the
              anchor of this corner and its medallion already spills above its own
              panel, so a row underneath would land between the card and the rail's
              bottom edge and read as an orphan. Always rendered — see GemBalance
              for why it is never hidden or dimmed. */}
          <Box sx={{ paddingLeft: collapsed ? "6px" : "10px", paddingRight: collapsed ? "6px" : "10px" }}>
            <GemBalance collapsed={collapsed} onClick={() => setGemLedgerOpen(true)} />
          </Box>
          {/* A SECOND ProgressDialog instance, opened straight onto the gem ledger.
              NavPlayerCard owns its own for "View Progress", and that card is rendered
              twice (in the rail and inside the collapsed-rail popover) with per-instance
              state — so hoisting one shared dialog would mean threading state through
              both. An unopened dialog fetches nothing, so the duplicate costs nothing. */}
          <ProgressDialog open={gemLedgerOpen} onClose={() => setGemLedgerOpen(false)} initialTab="gems" />
          {collapsed ? (
            <Tooltip title="Profile" placement="right">
              <Box
                component="button"
                onClick={(e: React.MouseEvent<HTMLElement>) => setProfileAnchor(e.currentTarget)}
                aria-label="Show profile card"
                aria-haspopup="dialog"
                sx={{
                  display: "flex",
                  justifyContent: "center",
                  padding: "10px 12px",
                  border: "none",
                  borderRadius: `${RADIUS.md}px`,
                  backgroundColor: NAV.hover,
                  cursor: "pointer",
                }}
              >
                <PlayerAvatar username={player?.username ?? ""} avatarKey={player?.avatarKey} size={32} rim />
              </Box>
            </Tooltip>
          ) : (
            <NavPlayerCard username={player?.username ?? ""} avatarKey={player?.avatarKey} />
          )}
          {/* The expanded card, popped out beside the collapsed rail. */}
          <Popover
            open={Boolean(profileAnchor)}
            anchorEl={profileAnchor}
            onClose={() => setProfileAnchor(null)}
            anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
            transformOrigin={{ vertical: "bottom", horizontal: "left" }}
            slotProps={{
              paper: {
                // Transparent: the card is a GamePanel with its own surface/border,
                // and its medallion overflows the top — so don't clip or double-frame.
                sx: { overflow: "visible", background: "transparent", boxShadow: "none", ml: "12px", width: 220 },
              },
            }}
          >
            <NavPlayerCard username={player?.username ?? ""} avatarKey={player?.avatarKey} alwaysOpen />
          </Popover>
          <Stack
            direction={collapsed ? "column" : "row"}
            sx={{
              justifyContent: collapsed ? "center" : "space-between",
              alignItems: "center",
              gap: "5px",
              marginTop: "-5px",
              marginLeft: collapsed ? "0px" : "10px",
              marginRight: collapsed ? "0px" : "10px",
            }}
          >
            {railTip(
              "Friends",
              <IconButton
                onClick={() => {
                  setFriendsTab("friends");
                  setFriendsOpen(true);
                }}
                aria-label="Friends"
              >
                <SmallIcon name="friends" />
              </IconButton>,
            )}
            <MessagesButton tooltip={collapsed ? "Messages" : undefined} />
            <NotificationsBell
              tooltip={collapsed ? "Notifications" : undefined}
              onNavigate={(target) => {
                setFriendsTab(target);
                setFriendsOpen(true);
              }}
            />
            {railTip(
              "Settings",
              <IconButton
                aria-label="Settings"
                onClick={(e) =>
                  setSubmenu({
                    anchor: e.currentTarget,
                    items: settingsMenuItems,
                    anchorOrigin: { vertical: "top", horizontal: "center" },
                    transformOrigin: { vertical: "bottom", horizontal: "center" },
                  })
                }
              >
                <SmallIcon name="settings" />
              </IconButton>,
            )}
          </Stack>
        </Stack>
      ) : (
        <Stack direction="column" sx={{ gap: "10px", marginLeft: "10px", marginRight: "10px", flexShrink: 0 }}>
          {/* NO CREST ON EITHER, and that is the point rather than an omission.
              Every row above these carries one, and so does Help below, because
              they are DESTINATIONS in a scanned list. These two are actions. The
              missing crest is what keeps them from reading as two more places to
              go — and there is no login or signup crest in the set anyway, so one
              would have to be a generic glyph restating the label.

              LOG IN TAKES THE PRIMARY, not Sign Up. This rail is persistent app
              chrome rather than an acquisition surface — the people who see it
              most are returning users, and the primary belongs on the action
              they came to take. It also sits in the top slot, which is where a
              vertical stack puts its primary. */}
          <GameButton
            id="login-button"
            variant="primary"
            block
            onClick={() => setLoginOpen(true)}
          >
            Log In
          </GameButton>
          <LoginDialog open={loginOpen} onClose={() => setLoginOpen(false)} />
          <GameButton
            id="signup-button"
            variant="secondary"
            block
            onClick={() => setSignUpOpen(true)}
          >
            Sign Up
          </GameButton>
          <SignUpDialog open={signUpOpen} onClose={() => setSignUpOpen(false)} />
          <NavLink
            to={"/help"}
            style={{ textDecoration: "none" }}
            children={({ isActive }) => (
              <Stack
                direction="row"
                sx={{
                  alignItems: "center",
                  gap: "12px",
                  padding: "10px 12px",
                  borderRadius: `${RADIUS.md}px`,
                  color: isActive ? NAV.textActive : NAV.text,
                  backgroundColor: isActive ? NAV.active : "transparent",
                  fontWeight: isActive ? 600 : 500,
                  transition: "background-color 0.15s ease, color 0.15s ease",
                  "&:hover": {
                    backgroundColor: NAV.hover,
                    color: NAV.textActive,
                  },
                }}
              >
                <Icons.help fontSize="small" htmlColor={ACCENT_PRIMARY} />
                <span>Help & Support</span>
              </Stack>
            )}
          />
        </Stack>
      )}
      <StartGameDialog open={startGameOpen} onClose={() => setStartGameOpen(false)} opponentType={opponentType} />
      <FriendsDialog open={friendsOpen} onClose={() => setFriendsOpen(false)} initialTab={friendsTab} />
      <BoardSettingsDialog open={boardSettingsOpen} onClose={() => setBoardSettingsOpen(false)} />
      <FeedbackDialog open={feedbackOpen} onClose={() => setFeedbackOpen(false)} />
    </Stack>
  );
}
