import { useNavigate } from "react-router-dom";
import { Box, Stack, Typography } from "@mui/material";
import BoltRoundedIcon from "@mui/icons-material/BoltRounded";
import { GameButton } from "../components/GameButton";
import { SmallIcon } from "../components/SmallIcon";
import AppLogo from "../assets/images/HPChessLogo.png";
import BoardScreenshot from "../assets/images/homepage-board-screenshot.webp";
import {
  ACCENT_AMBER,
  ACCENT_BRIGHT,
  ACCENT_COOL,
  ACCENT_DECOR,
  ACCENT_GREEN,
  ACCENT_PRIMARY,
  APP_NAME,
  CARVED,
  RADIUS,
  SURFACE_800,
  SURFACE_BLACK,
  SURFACE_BORDER,
  TEXT_MUTED,
  TEXT_PRIMARY,
  TEXT_SECONDARY,
} from "../constants";
import { Icons, type IconComponent } from "../icons";
import { OpponentType } from "../data/types";
import { useEffect, useState } from "react";
import StartGameDialog from "../components/StartGameDialog";
import { GamePanel } from "../components/GamePanel";
import { useAuth } from "../auth/AuthContext";

type Feature = {
  title: string;
  description: string;
  icon: IconComponent;
  color: string;
};

// Four accents, not the six the old grid used — a candle-lit palette stops
// reading as one place if you push more than a few hues through it.
const features: Feature[] = [
  {
    title: "Play anyone",
    description: "Challenge a friend, get matched with a random opponent, or sharpen up against the bot.",
    icon: Icons.play,
    color: ACCENT_PRIMARY,
  },
  {
    title: "HP Chess",
    description: "Every piece has hit points, and Elixir buys you spells mid-game — chess with real stakes.",
    icon: Icons.variants,
    color: ACCENT_DECOR,
  },
  {
    title: "Flexible time controls",
    description: "From 1-minute lightning to multi-day classical games, pick the pace that suits you.",
    icon: BoltRoundedIcon,
    color: ACCENT_BRIGHT,
  },
  {
    title: "Daily & random puzzles",
    description: "Train your tactics with a fresh daily puzzle or an endless stream of random ones.",
    icon: Icons.puzzles,
    color: ACCENT_COOL,
  },
  {
    title: "Learn the game",
    description: "New to chess? Pick up the pieces, openings, and core tactics at your own pace.",
    icon: Icons.learn,
    color: ACCENT_DECOR,
  },
  {
    title: "Rankings & ratings",
    description: "Earn a rating for every game type and climb the leaderboards as you improve.",
    icon: Icons.podium,
    color: ACCENT_GREEN,
  },
];

export default function HomePage() {
  const navigate = useNavigate();
  const { isAuthenticated, loading } = useAuth();
  const [startGameOpen, setStartGameOpen] = useState(false);

  // A signed-in player landing on "/" (a bookmark, a stray link, the logo
  // before the nav's own isAuthenticated check kicks in) belongs on the
  // dashboard instead — this generic pitch is for someone who hasn't signed
  // up yet. Waits out `loading` the same way RequireAuth does: isAuthenticated
  // is false for the first render or two while the session restores, and
  // redirecting on that intermediate state would bounce a signed-in player
  // through the marketing page on every reload. `replace` so the back button
  // doesn't land back here just to be redirected again.
  useEffect(() => {
    if (!loading && isAuthenticated) {
      navigate("/dashboard", { replace: true });
    }
  }, [loading, isAuthenticated, navigate]);

  if (loading || isAuthenticated) {
    return null;
  }

  return (
    <>
      <Box sx={{ maxWidth: 1000, mx: "auto" }}>
        {/* Shutdown notice.
            The site is offline because the hosted database cost more to run than
            a hobby project justifies. It sits ABOVE the hero rather than
            replacing the page: anyone who might want it back needs to see what
            they would be asking for, so the pitch and the screenshot stay. The
            Play/Puzzles buttons below are left alone — they lead to a login that
            explains itself, and greying them out would just be a dead end with
            no reason given. */}
        <GamePanel
          inset={10}
          surface={SURFACE_800}
          sx={{
            width: "100%",
            mt: { xs: 2, md: 4 },
            textAlign: "center",
            // REQUIRED: GamePanel paints `surface` on a z-index:-1 layer, which
            // lands behind <main>'s tiled stone unless this is a stacking
            // context. Without it the panel shows the page texture instead.
            isolation: "isolate",
          }}
        >
          <Typography
            sx={{
              color: ACCENT_AMBER,
              fontSize: "0.75rem",
              fontWeight: 700,
              letterSpacing: "0.1em",
              textTransform: "uppercase",
            }}
          >
            Servers offline
          </Typography>
          <Typography sx={{ color: TEXT_PRIMARY, fontSize: "1rem", fontWeight: 700, mt: 0.5 }}>
            {APP_NAME} has been shut down to stop the cloud bill
          </Typography>
          <Typography sx={{ color: TEXT_SECONDARY, fontSize: "0.9rem", lineHeight: 1.65, mt: 1, mx: "auto", maxWidth: 560 }}>
            Hosting it — the database above all — was costing more every month than a side
            project can carry, so the servers are off for now. If you would like to play,
            say so and I will look at bringing it back: {" "}
            <Box
              component="a"
              href="mailto:support@hpchess.com"
              sx={{
                color: ACCENT_BRIGHT,
                fontWeight: 700,
                textDecoration: "none",
                "&:hover": { textDecoration: "underline" },
              }}
            >
              support@hpchess.com
            </Box>
            .
          </Typography>
        </GamePanel>

        {/* Hero */}
        <Stack direction="column" sx={{ alignItems: "center", textAlign: "center", pt: { xs: 3, md: 4 }, pb: 5 }}>
          <Box
            component="img"
            src={AppLogo}
            alt={APP_NAME}
            sx={{ width: { xs: 120, md: 200 }, height: "auto", mb: 2 }}
          />
          <Typography
            variant="h3"
            sx={{
              fontWeight: 700,
              lineHeight: 1.15,
              backgroundImage: `linear-gradient(180deg, ${ACCENT_BRIGHT}, ${ACCENT_PRIMARY})`,
              backgroundClip: "text",
              WebkitBackgroundClip: "text",
              color: "transparent",
              // Engraved effect: a dark drop under gilt lettering.
              filter: "drop-shadow(0 2px 0 rgba(0, 0, 0, 0.6))",
            }}
          >
            Play. Solve. Improve.
          </Typography>

          {/* Rule: a hairline with a lozenge, standing in for a proper divider ornament. */}
          <Stack direction="row" sx={{ alignItems: "center", gap: 1.5, mt: 2.5, width: 260 }}>
            <Box
              sx={{ flex: 1, height: "1px", background: `linear-gradient(90deg, transparent, ${SURFACE_BORDER})` }}
            />
            <Box sx={{ width: 7, height: 7, backgroundColor: ACCENT_PRIMARY, transform: "rotate(45deg)" }} />
            <Box
              sx={{ flex: 1, height: "1px", background: `linear-gradient(90deg, ${SURFACE_BORDER}, transparent)` }}
            />
          </Stack>

          <Typography variant="h6" sx={{ color: TEXT_SECONDARY, fontWeight: 400, mt: 2.5, maxWidth: 640 }}>
            Start with HP Chess — hit points, Elixir, and a spellbook of game-changing items layered onto the game
            you know. Classic chess, tactics puzzles, and ranked play are here too.
          </Typography>

          <Stack direction="row" sx={{ gap: "12px", mt: 4, flexWrap: "wrap", justifyContent: "center" }}>
            {/* Playing is what the page is for, so it takes the one primary.
                Puzzles is the alternative, not a second call to action — it was
                already the quieter of the two, styled transparent against the
                other's fill, even though both declared type="primary". That prop
                never reached the old Button's styling.

                Both carry their nav crest: these are the page's hero actions and
                each mirrors a nav destination, so the icon ties the two together
                rather than merely decorating a label. */}
            <GameButton
              id="home-play"
              size="large"
              variant="primary"
              onClick={() => {
                if (!isAuthenticated) {
                  navigate("/noauth", { state: { message: "You must be logged in to play against another user." } });
                  return;
                }
                setStartGameOpen(true);
              }}
            >
              <SmallIcon name="play" />
              Play Now
            </GameButton>
            <GameButton
              id="home-puzzles"
              size="large"
              variant="secondary"
              onClick={() => navigate("/puzzles")}
            >
              <SmallIcon name="puzzle" />
              Solve Puzzles
            </GameButton>
          </Stack>

          {/* A real board, mid-game — HP badges, a Board Effect, a king in
              check — says more about what makes this different from standard
              chess in one glance than another paragraph of copy would. */}
          <Box
            component="img"
            src={BoardScreenshot}
            alt="An HP Chess game in progress, showing hit-point badges on every piece and a Barricade board effect"
            sx={{
              width: "100%",
              maxWidth: 560,
              height: "auto",
              mt: 5,
            }}
          />
        </Stack>

        {/* Feature grid */}
        <Box
          sx={{
            display: "grid",
            gap: "16px",
            gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr", md: "1fr 1fr 1fr" },
          }}
        >
          {features.map((feature) => {
            const Icon = feature.icon;
            return (
              <GamePanel
                key={feature.title}
                // The frame's clearance already holds content ~17-19px off the
                // edge; this is the extra breathing room, matching the p:3 the
                // bordered card used.
                inset={6}
                surface={SURFACE_800}
                sx={{
                  // Square: the gilt corner scrolls are square, so a radius
                  // would pull the surface away from them and show the page
                  // through the gap.
                  borderRadius: 0,
                  boxShadow: CARVED,
                  transition: "box-shadow 0.15s ease, transform 0.15s ease",
                  // The frame is raster gilt and cannot be tinted, so hover
                  // warms the card with the feature's accent instead of
                  // recolouring an edge.
                  "&:hover": {
                    transform: "translateY(-2px)",
                    boxShadow: `${CARVED}, 0 0 22px ${feature.color}38`,
                  },
                }}
              >
                {/* Icon niche — square-cut and recessed, not a rounded chip. */}
                <Box
                  sx={{
                    width: 46,
                    height: 46,
                    mb: 1.75,
                    borderRadius: `${RADIUS.sm}px`,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    backgroundColor: SURFACE_BLACK,
                    border: `1px solid ${SURFACE_BORDER}`,
                    boxShadow: "inset 0 2px 6px rgba(0, 0, 0, 0.6)",
                  }}
                >
                  <Icon htmlColor={feature.color} />
                </Box>
                <Typography variant="h6" sx={{ fontSize: 15, fontWeight: 700, color: TEXT_PRIMARY, mb: 0.75 }}>
                  {feature.title}
                </Typography>
                <Typography variant="body2" sx={{ color: TEXT_MUTED, lineHeight: 1.65 }}>
                  {feature.description}
                </Typography>
              </GamePanel>
            );
          })}
        </Box>
      </Box>
      <StartGameDialog open={startGameOpen} onClose={() => setStartGameOpen(false)} opponentType={OpponentType.HUMAN} />
    </>
  );
}
