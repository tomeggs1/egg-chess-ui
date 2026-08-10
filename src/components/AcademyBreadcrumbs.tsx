import { Box, Stack, Typography } from "@mui/material";
import { Link as RouterLink } from "react-router-dom";
import ChevronRightRoundedIcon from "@mui/icons-material/ChevronRightRounded";
import { ACCENT_PRIMARY, TEXT_PRIMARY, TEXT_SECONDARY } from "../constants";

export interface Crumb {
  label: string;
  /** Omit on the crumb for the page you are ON — it renders as plain text. */
  to?: string;
}

interface AcademyBreadcrumbsProps {
  crumbs: Crumb[];
}

/**
 * The trail back up the Academy: Puzzle Academy › Opening Hall › Sicilian Defense.
 *
 * Replaces the single "‹ Puzzle Academy" link the hall and session views each had. One
 * back link can only offer one destination, and from inside a session both are wanted —
 * the hall to pick another theme, the dashboard to switch phase entirely. A trail offers
 * every ancestor at once and, unlike a back link, says where you are as well as where you
 * came from.
 *
 * Deliberately NOT MUI's Breadcrumbs: that component brings its own separator, colour and
 * collapse behaviour, all of which would need overriding, for a row of links and chevrons.
 *
 * A crumb WITHOUT `to` is the current page. Rendering it as a link that goes nowhere is
 * the common breadcrumb mistake — it invites a click that does nothing.
 */
export function AcademyBreadcrumbs({ crumbs }: AcademyBreadcrumbsProps) {
  return (
    // `nav` + aria-label so it is announced and skippable as navigation rather than read
    // as a stray line of text above the heading.
    <Stack
      component="nav"
      aria-label="Breadcrumb"
      direction="row"
      sx={{
        alignItems: "center",
        flexWrap: "wrap",
        gap: 0.25,
        // 16px, set on the nav so every crumb and both chevrons scale from one number:
        // the crumbs inherit it and the separators size in `em`.
        fontSize: "1rem",
        // Separates the trail from the header panel below. On the nav rather than the
        // pages, so all three Academy views space it the same way.
        mb: 2.5,
      }}
    >
      {crumbs.map((crumb, i) => {
        const last = i === crumbs.length - 1;
        return (
          <Stack key={`${crumb.label}-${i}`} direction="row" sx={{ alignItems: "center", gap: 0.25 }}>
            {crumb.to ? (
              <Box
                component={RouterLink}
                to={crumb.to}
                sx={{
                  color: TEXT_SECONDARY,
                  textDecoration: "none",
                  transition: "color 0.15s ease",
                  "&:hover": { color: ACCENT_PRIMARY, textDecoration: "underline" },
                  textUnderlineOffset: "3px",
                }}
              >
                {crumb.label}
              </Box>
            ) : (
              // The current page. `aria-current` is what tells a screen reader which of
              // these is "here", since it is no longer distinguishable by not being a link.
              <Typography component="span" aria-current="page" sx={{ color: TEXT_PRIMARY, fontSize: "inherit" }}>
                {crumb.label}
              </Typography>
            )}
            {!last && (
              <ChevronRightRoundedIcon
                aria-hidden
                sx={{ fontSize: "1.15em", color: TEXT_SECONDARY, opacity: 0.6, mx: 0.25 }}
              />
            )}
          </Stack>
        );
      })}
    </Stack>
  );
}
