import { useNavigate } from "react-router-dom";
import { Box, Stack, Typography } from "@mui/material";
import { GameButton } from "../components/GameButton";
import { GamePanel } from "../components/GamePanel";
import AppLogo from "../assets/images/hp-chess-nav-logo.webp";
import { SURFACE_800, TEXT_PRIMARY, TEXT_SECONDARY } from "../constants";

export default function NoAuthPage() {
  const navigate = useNavigate();

  return (
    <Box sx={{ display: "flex", justifyContent: "center", mt: { xs: 4, md: 8 } }}>
      <GamePanel
        // p:4 was 32px; the frame supplies 17-19 of that.
        inset={14}
        surface={SURFACE_800}
        sx={{
          maxWidth: 440,
          width: "100%",
          textAlign: "center",
          // Square, to match the gilt corner scrolls. The drop shadow survives
          // because the fill is a separate, separately-clipped layer.
          borderRadius: 0,
          boxShadow: "0 24px 60px rgba(0, 0, 0, 0.55)",
        }}
      >
        {/* The crest, at the same 100px GameDialog gives it — this page is the
            other half of a conversation with the login dialog, so it opens the
            same way. No tile behind it: the logo is finished art with its own
            shield, lighting and gold, and the gradient square it replaces was
            fighting all three. Decorative, since the heading below names the
            page. */}
        <Box
          component="img"
          src={AppLogo}
          alt=""
          aria-hidden
          sx={{ width: 100, height: 100, mx: "auto", mb: 2, objectFit: "contain", display: "block" }}
        />

        <Typography variant="h5" sx={{ fontWeight: 700, color: TEXT_PRIMARY, mb: 1 }}>
          Sign in required
        </Typography>
        <Typography variant="body2" sx={{ color: TEXT_SECONDARY, mb: 3, lineHeight: 1.6 }}>
          You need to be logged in to play a game or view your stats and game history. Use the{" "}
          <Box component="span" sx={{ color: TEXT_PRIMARY, fontWeight: 600 }}>
            Log In
          </Box>{" "}
          button in the sidebar to sign in, or head back home.
        </Typography>

        {/* SECONDARY, so this page has no primary at all — deliberately. The
            action it is asking for is Log In, and that lives in the sidebar,
            where it is now the gilt plaque. A gilt button here would compete
            with it and pull the eye to the exit instead. */}
        <Stack direction="row" sx={{ gap: "10px", justifyContent: "center" }}>
          <GameButton id="noauth-home" variant="secondary" onClick={() => navigate("/")}>
            Back to Home
          </GameButton>
        </Stack>
      </GamePanel>
    </Box>
  );
}
