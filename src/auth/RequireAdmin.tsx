import { Box, Typography } from "@mui/material";
import { Navigate, Outlet } from "react-router-dom";
import { useAuth } from "./AuthContext";
import { TEXT_SECONDARY } from "../constants";

/**
 * Route guard for the admin page. Same loading/redirect shape as RequireAuth
 * (see that file) — a non-admin, or a still-restoring session, lands on "/"
 * rather than a dedicated 403 page. The nav only links here for admins (see
 * NavBar), but this is the actual enforcement for anyone hitting the URL
 * directly.
 */
export default function RequireAdmin() {
  const { player, loading } = useAuth();

  if (loading) {
    return (
      <Box sx={{ p: 3 }}>
        <Typography sx={{ color: TEXT_SECONDARY }}>Loading…</Typography>
      </Box>
    );
  }
  if (!player?.isAdmin) {
    return <Navigate to="/" replace />;
  }
  return <Outlet />;
}
