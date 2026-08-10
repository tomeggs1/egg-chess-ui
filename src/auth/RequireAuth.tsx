import { Box, Typography } from "@mui/material";
import { Navigate, Outlet } from "react-router-dom";
import { useAuth } from "./AuthContext";
import { TEXT_SECONDARY } from "../constants";

/**
 * Route guard for pages that have no signed-out variant.
 *
 * Wrap protected routes in this rather than repeating the check per page: the
 * session is restored asynchronously, so on a page reload `isAuthenticated` is
 * false for the first render or two while /api/me is in flight. A page that
 * redirects on that intermediate state bounces a signed-in player to /noauth —
 * and because the redirect is `replace`, the back button does not recover.
 * Holding the render until `loading` clears is the whole trick, and it is easy
 * to forget when adding a route, so it lives here once.
 */
export default function RequireAuth() {
  const { isAuthenticated, loading } = useAuth();

  if (loading) {
    return (
      <Box sx={{ p: 3 }}>
        <Typography sx={{ color: TEXT_SECONDARY }}>Loading…</Typography>
      </Box>
    );
  }
  if (!isAuthenticated) {
    return <Navigate to="/noauth" replace />;
  }
  return <Outlet />;
}
