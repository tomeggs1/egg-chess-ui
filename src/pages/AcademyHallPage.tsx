import { Box, Stack, Typography } from "@mui/material";
import { Navigate, useNavigate, useParams } from "react-router-dom";
import { useCallback, useState } from "react";
import { AcademyBreadcrumbs } from "../components/AcademyBreadcrumbs";
import { AcademyDifficultyPicker } from "../components/AcademyDifficultyPicker";
import { AcademyResumeBanner } from "../components/AcademyResumeBanner";
import { AcademyThemeCard } from "../components/AcademyThemeCard";
import { GamePanel, frameInset } from "../components/GamePanel";
import { MasteryStars } from "../components/MasteryStars";
import { useAuth } from "../auth/AuthContext";
import { useQueryClient } from "@tanstack/react-query";
import { ApiError } from "../api/client";
import { academyKeys, useAcademyOverview, useStartAcademySession } from "../hooks/useAcademy";
import { ACADEMY_PATH, ACADEMY_SESSION_PATH, BANNER_SHADOW, SHELF_LABELS, hallForSlug } from "../data/academyHalls";
import { difficultyBand, loadDifficulty, saveDifficulty, type AcademyDifficultyLevel } from "../data/academyDifficulty";
import type { AcademyThemeProgress } from "../api/academy";
import { PANEL_FRAME } from "../theme/tokens";
import {
  ACCENT_PRIMARY,
  FONT,
  SURFACE_900,
  SURFACE_BLACK,
  SURFACE_BORDER,
  TEXT_MUTED,
  TEXT_PRIMARY,
  TEXT_SECONDARY,
} from "../constants";
import ThemeTotalIcon from "../assets/images/puzzle-theme-total.webp";
import ThemeMasteredIcon from "../assets/images/puzzle-theme-mastered.webp";
import ThemeInProgressIcon from "../assets/images/puzzle-theme-started.webp";
import ThemeNotStartedIcon from "../assets/images/puzzle-theme-not-started.webp";

/** Matches the dashboard, so the two pages read as one feature. */
const PAGE_MAX_WIDTH = 1000;

/**
 * The banner, sized by HEIGHT and vertically centred rather than hung from the top.
 * Width follows the art's 2:3, so only one number needs choosing.
 */
const BANNER_HEIGHT = 210;
const BANNER_WIDTH = Math.round((BANNER_HEIGHT * 640) / 960);

/** Gap between the banner and where the scrim begins to fade. */
const ART_GAP = 18;

/**
 * Extra separation for the banner here, on top of the shared BANNER_SHADOW.
 *
 * Added rather than raising the shared value, so the dashboard cards keep the
 * lighter treatment that already reads well against their own art.
 */
const BANNER_HALO = "drop-shadow(0 0 20px rgba(0, 0, 0, 0.85))";

/**
 * Separation for the mastery stars, which sit on the painting like the title does.
 *
 * Tighter than the banner's: a 32px star needs a shadow scaled to it, and the gold
 * ones land on the brightest part of these scenes. A hard contact shadow gives the
 * points edge definition, the soft one darkens whatever detail is behind them —
 * and the DIM stars need it most, being closest in value to the art.
 */
const STAR_SHADOW = "drop-shadow(0 1px 2px rgba(0, 0, 0, 0.95)) drop-shadow(0 0 7px rgba(0, 0, 0, 0.8))";

/**
 * How far the dark scrim extends past the art's left edge, fading out.
 *
 * The title sits on the painting now rather than on a plain row beneath it, and
 * these scenes are brightest exactly where it lands. The scrim buys contrast for the
 * text without dimming the whole picture.
 */
const SCRIM_WIDTH = 380;

/** Keeps a wrapped subtitle clear of the progress column on the right. */
const SUBTITLE_MAX_WIDTH = 440;

/**
 * Where the scrim holds full strength before it starts fading: the far edge of the
 * banner. Measured from the frame's own clearance rather than guessed, so resizing
 * the banner moves the fade with it.
 *
 * Named for the scrim, not the art — the painting now covers the whole panel, and an
 * earlier version of this constant marked where the picture began.
 */
const SCRIM_HOLD = Math.round(frameInset(PANEL_FRAME).left + BANNER_WIDTH + ART_GAP);

/**
 * Minimum theme-card width. With `auto-fill` this yields four columns at the page's
 * 1000px, and fewer as the window narrows — chosen over a fixed
 * `repeat(4, 1fr)` because the shelves are uneven (10 / 8 / 7 / 3 themes), and a
 * fixed count would stretch the three-card Flank shelf across the full width.
 */
const THEME_CARD_MIN = 210;

/**
 * A run of cards under one optional heading.
 *
 * Openings are shelved by family (Open Games, Semi-Open, Closed, Flank & Other);
 * the middlegame and endgame halls are one flat grid, because their themes are
 * motifs and material rather than a taxonomy worth splitting.
 */
interface Shelf {
  key: string;
  /** null renders no heading — a single unshelved run needs no label. */
  label: string | null;
  group: AcademyThemeProgress[];
}

/**
 * Split a hall's themes into shelves.
 *
 * Driven entirely by `groupKey`: the server sends it only for the opening themes, so
 * "which halls have shelves" is data, not a per-phase branch here. Shelf ORDER comes
 * from the key order in SHELF_LABELS (Open -> Semi-Open -> Closed -> Flank), which is
 * how an opening repertoire is conventionally listed; within a shelf the server's
 * sortOrder holds.
 */
function shelve(themes: AcademyThemeProgress[]): Shelf[] {
  const sorted = [...themes].sort((a, b) => a.sortOrder - b.sortOrder);
  if (!sorted.some((t) => t.groupKey)) {
    return [{ key: "all", label: null, group: sorted }];
  }
  // An unknown or missing key would otherwise drop its themes silently, so anything
  // outside SHELF_LABELS falls through to the catch-all shelf.
  const keys = [...Object.keys(SHELF_LABELS), "OTHER"];
  const keyOf = (t: AcademyThemeProgress) => (t.groupKey && t.groupKey in SHELF_LABELS ? t.groupKey : "OTHER");
  return keys
    .map((key) => ({
      key,
      label: SHELF_LABELS[key] ?? "Other",
      group: sorted.filter((t) => keyOf(t) === key),
    }))
    .filter((shelf) => shelf.group.length > 0);
}

/**
 * One hall — Opening Hall, Middlegame Grounds or Endgame Chamber — at
 * {@code /puzzles/academy/:phase}.
 *
 * ONE page serves all three. What differs between them is only the name, the
 * painting, and whether themes are shelved; everything else is identical, so a
 * per-hall page would have been three copies of the same grid. The hall config
 * lives in data/academyHalls.
 *
 * It reads the SAME cached overview query the dashboard populated, so entering a
 * hall costs no request — that is why the overview returns all 55 themes rather
 * than paginating by phase.
 *
 * Complete for browsing and starting: header, resume banner, difficulty picker, and a
 * shelved grid whose cards each start a session at the selected difficulty. What remains
 * is inside the session itself — solving, and the report card.
 */
export default function AcademyHallPage() {
  const { phase } = useParams<{ phase: string }>();
  // The route is wrapped in RequireAuth, so a session is guaranteed here.
  const { isAuthenticated } = useAuth();
  const { data: overview } = useAcademyOverview(isAuthenticated);
  const hall = hallForSlug(phase);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const start = useStartAcademySession();

  // Declared ABOVE the bad-slug redirect: hooks cannot sit after a conditional
  // return. The initialiser is a function reference, so localStorage is read once on
  // mount rather than on every render.
  const [difficulty, setDifficultyState] = useState<AcademyDifficultyLevel>(loadDifficulty);
  const setDifficulty = useCallback((level: AcademyDifficultyLevel) => {
    setDifficultyState(level);
    saveDifficulty(level);
  }, []);

  // Starting a session, and going to one already in flight.
  //
  // resumeSession takes no argument: the server has exactly one active session and the
  // session view fetches it itself, so passing an id would imply there could be others.
  const resumeSession = useCallback(() => navigate(ACADEMY_SESSION_PATH), [navigate]);

  const startSession = useCallback(
    (theme: AcademyThemeProgress) => {
      if (start.isPending) {
        return;
      }
      start.mutate(
        { themeKey: theme.themeKey, difficulty },
        {
          onSuccess: () => navigate(ACADEMY_SESSION_PATH),
          onError: (error) => {
            // 409 means a session already exists — a second tab, or a click that raced
            // the overview refetch that would have locked this card. It is not a
            // failure: the player HAS a session, so send them to it and let that page
            // load the real one. Anything else is left to the banner below.
            if (error instanceof ApiError && error.status === 409) {
              queryClient.invalidateQueries({ queryKey: academyKeys.overview });
              navigate(ACADEMY_SESSION_PATH);
            }
          },
        },
      );
    },
    [difficulty, navigate, queryClient, start],
  );

  // The server permits ONE active session per player, so while one is in flight EVERY card
  // refuses to start another — a POST would answer 409.
  //
  // Read off the overview rather than fetched: it already carries the active session, so a
  // hall costs no extra request to know it is locked.
  //
  // Including the session's OWN theme, which an earlier version left clickable on the
  // grounds that it was the card a player would want to act on. That was wrong twice over:
  // clicking it tried to START a second session rather than resume it, so it 409'd; and one
  // card behaving differently from its 27 neighbours, for no visible reason, reads as a bug.
  // Resuming is the banner's job, and the banner sits directly above the grid.
  const active = overview?.activeSession ?? null;
  const lockedBy = active ? active.themeLabel : null;

  // An unknown segment goes back to the Academy rather than rendering an empty
  // hall: /puzzles/academy/openings (say) would otherwise look like a hall with no
  // themes, which reads as data loss rather than a bad URL.
  if (!hall) {
    return <Navigate to="/puzzles/academy" replace />;
  }

  const themes = overview?.themes.filter((t) => t.phase === hall.phase) ?? [];
  const total = themes.length || hall.themeCount;

  // Mirrors how the server buckets the same three counts for the dashboard (see
  // PuzzleAcademyService.getOverview), so this hall's figures and the Academy
  // totals can never disagree:
  //   mastered    — at the top level (the API precomputes this as `mastered`)
  //   in progress — has earned points but is not mastered yet
  //   not started — no points at all
  //
  // `points > 0` is the test for "started", not sessionsDone: an abandoned session
  // awards nothing, and a theme whose only session was abandoned has genuinely made
  // no progress. Deriving notStarted by subtraction rather than filtering keeps the
  // three summing to `total` even while the request is in flight, when `themes` is
  // empty and `total` comes from the config fallback.
  const mastered = themes.filter((t) => t.mastered).length;
  const inProgress = themes.filter((t) => !t.mastered && t.points > 0).length;
  const notStarted = total - mastered - inProgress;
  const pct = total > 0 ? Math.round((100 * mastered) / total) : 0;
  const shelves = shelve(themes);

  return (
    <Box sx={{ maxWidth: PAGE_MAX_WIDTH, marginTop: "-10px" }}>
      <AcademyBreadcrumbs
        crumbs={[
          { label: "Puzzle Academy", to: ACADEMY_PATH },
          // No `to`: this IS the hall page.
          { label: hall.name },
        ]}
      />

      <GamePanel
        inset={0}
        // The painting rides in on `surface` rather than as a child Box, which is
        // what lets it BLEED to the panel's top and right edges: `surface` is a
        // z-index:-1 layer at inset 0, so it covers the frame's own padding, and
        // GamePanel clips it to the chamfered corners. A child would have been
        // trapped inside that padding, floating as a strip with a margin of surface
        // around it.
        //
        // Three layers, topmost first:
        //   1. a scrim, dark on the left and fading out to the right. It no longer
        //      masks the art to a solid block behind the banner — the painting now
        //      runs the FULL width of the panel — it just buys contrast for the
        //      banner and the title, both of which sit on the picture;
        //   2. the painting, `cover` so it fills without distorting. Stretching it
        //      into a ~1000x230 strip would smear a 0.71-aspect portrait beyond use,
        //      so it fills by cropping instead;
        //   3. the panel colour, as the fill while the image loads.
        surface={[
          `linear-gradient(90deg, rgba(14, 12, 10, 0.86) 0, rgba(14, 12, 10, 0.74) ${SCRIM_HOLD}px, ` +
            `rgba(14, 12, 10, 0) ${SCRIM_HOLD + SCRIM_WIDTH}px)`,
          `url(${hall.art}) center 28% / cover no-repeat`,
          SURFACE_900,
        ].join(", ")}
        sx={{
          borderRadius: 0,
          // As on every panel on these pages: GamePanel paints `surface` on a
          // z-index:-1 layer, which lands behind <main>'s stone unless the wrapper
          // is its own stacking context.
          isolation: "isolate",
        }}
      >
        {/* Banner, then title, then progress — all in normal flow now. The banner is
            vertically centred rather than hung from the top, so nothing overhangs
            the panel and the row can simply stack on a narrow screen. */}
        {/* `stretch`, not `center`: the content column has to FILL the row's height
            before it can distribute its three rows down it. With `center` the column
            was only as tall as its text and `height: 100%` did nothing — a
            percentage height resolves against the parent's height, which is auto
            here (set by whichever child is tallest, the banner). The banner keeps its
            own explicit height, so stretching the row doesn't distort it. */}
        <Stack direction={{ xs: "column", sm: "row" }} sx={{ alignItems: "stretch", gap: { xs: 1.5, sm: 2.5 } }}>
          {/* Sized by HEIGHT with width auto, so the 2:3 art can't be squashed.
              zIndex 4 clears GamePanel's frame art at 3. */}
          <Box
            component="img"
            src={hall.banner}
            alt=""
            aria-hidden
            sx={{
              height: BANNER_HEIGHT,
              width: "auto",
              flexShrink: 0,
              display: "block",
              zIndex: 4,
              pointerEvents: "none",
              // The shared directional shadow, plus an undirected dark halo. The
              // painting now runs behind the banner instead of stopping at a solid
              // block, so the banner needs separating from whatever scene is behind
              // it; chained drop-shadows both trace the alpha, so the halo follows
              // the finials and hem rather than boxing them.
              filter: `${BANNER_SHADOW} ${BANNER_HALO}`,
            }}
          />
          {/* Three rows beside the banner: title + stars, subtitle, stats.
              `flex: 1` so row 1 can space its two ends apart across the full width
              left of the banner; `space-evenly` spreads the three down the banner's
              height, which is what the parent's `stretch` makes available. The rows
              carry no vertical margins of their own — those would fight the even
              distribution and pull everything upward. */}
          <Stack direction="column" sx={{ justifyContent: "space-between", flex: 1, minWidth: 0 }}>
            {/* Row 1 — title at one end, stars at the other. */}
            <Stack direction="column">
              <Stack
                direction="row"
                sx={{ alignItems: "center", gap: 2, justifyContent: "space-between", marginRight: "20px" }}
              >
                {/* Sits on the painting, so it carries its own shadow as well as the
                  scrim's help: a tight contact shadow for edge definition plus a
                  wider soft one to darken bright detail behind it. */}
                <Typography
                  sx={{
                    fontFamily: FONT.display,
                    fontSize: "1.9rem",
                    fontWeight: 700,
                    color: TEXT_PRIMARY,
                    textShadow: `0 1px 1px rgba(0, 0, 0, 0.95), 0 2px 8px ${SURFACE_BLACK}, 0 0 22px rgba(0, 0, 0, 0.8)`,
                  }}
                >
                  {hall.name}
                </Typography>
                {/* Stars share row 1 with the title, pushed to the far edge. Hidden
                  rather than zeroed until progress arrives — "no stars" would be a
                  claim, absence is the truth. A hall's stars come from a PERCENTAGE
                  (one per whole 20% of its themes mastered); a single theme's will
                  come from its level directly. */}
                <MasteryStars
                  level={Math.floor(pct / 20)}
                  size={32}
                  sx={{
                    visibility: overview ? "visible" : "hidden",
                    // The stars sit on the painting like everything else in this
                    // header. drop-shadow on the WRAPPER still traces each star's own
                    // alpha, so all five get an outline rather than one box around the
                    // row; and it composes with the per-star grayscale on the unearned
                    // ones instead of replacing it.
                    filter: STAR_SHADOW,
                  }}
                />
              </Stack>

              {/* Row 2 — subtitle. */}
              <Typography
                sx={{
                  color: TEXT_PRIMARY,
                  fontSize: "0.95rem",
                  maxWidth: SUBTITLE_MAX_WIDTH,
                  textShadow: `0 1px 2px rgba(0, 0, 0, 0.9), 0 0 14px ${SURFACE_BLACK}`,
                  marginTop: "10px",
                }}
              >
                {hall.subtitle}
              </Typography>
            </Stack>

            {/* Row 3 — stats. The theme count always renders (it has a config
                fallback); only the mastery figures wait on the request. */}
            <Stack
              direction="row"
              sx={{
                alignItems: "baseline",
                gap: 1,
                color: TEXT_MUTED,
                fontSize: "0.85rem",
                textShadow: `0 1px 4px ${SURFACE_BLACK}`,
              }}
            >
              <StatBox label="Themes" value={total} color={TEXT_PRIMARY} icon={ThemeTotalIcon} />
              <StatBox label="Mastered" value={mastered} color={TEXT_PRIMARY} icon={ThemeMasteredIcon} />
              <StatBox label="In Progress" value={inProgress} color={TEXT_PRIMARY} icon={ThemeInProgressIcon} />
              <StatBox label="Not Started" value={notStarted} color={TEXT_PRIMARY} icon={ThemeNotStartedIcon} />
            </Stack>
          </Stack>
        </Stack>
      </GamePanel>

      {/* Above the toolbar on purpose: with a session in flight the picker cannot start
          anything and every card refuses, so the one thing that CAN be acted on leads.

          Rendered in EVERY hall, not just the session's own — a player who wandered into
          the Endgame Chamber still needs to know why nothing there responds. */}
      {active && (
        <Box sx={{ mt: 3 }}>
          <AcademyResumeBanner session={active} onResume={resumeSession} />
        </Box>
      )}

      {/* Page toolbar. Difficulty is chosen ONCE here, above the grid, so that
          clicking a theme can start a session immediately (see
          AcademyDifficultyPicker). Deliberately one row with room to its right: the
          status filter and the openings search land beside it, and the
          active-session banner goes above it. */}
      <Stack direction="row" sx={{ mt: 3, alignItems: "center", gap: 1, flexWrap: "wrap" }}>
        {/* The cards carry no button of their own, so the interaction is stated once
            here. Written in the order the player performs it, and it names the session
            length — a click commits to ten puzzles, which is worth knowing first. */}
        <Typography sx={{ color: TEXT_SECONDARY, fontSize: "1.1rem", maxWidth: 520 }}>
          Choose a difficulty, then pick a theme to begin a{" "}
          <Box component="span" sx={{ color: TEXT_PRIMARY, fontWeight: 700 }}>
            10-puzzle training session
          </Box>
          .
        </Typography>
        {/* `ml: auto` rather than justifyContent on the row: difficulty is pinned to
            the RIGHT edge, and the filter and search that land here later belong on
            the left with the instruction. */}
        <Box sx={{ ml: "auto" }}>
          <AcademyDifficultyPicker value={difficulty} onChange={setDifficulty} />
        </Box>
      </Stack>

      {/* The themes. Shelved only where a hall has shelves — see `shelve` above. */}
      <Box sx={{ mt: 3 }}>
        {themes.length === 0 ? (
          <Typography sx={{ color: TEXT_MUTED }}>Loading themes…</Typography>
        ) : (
          shelves.map(({ key, label, group }) => (
            <Box key={key} sx={{ "&:not(:first-of-type)": { mt: 3 } }}>
              {label && (
                <Stack direction="row" sx={{ alignItems: "baseline", gap: 1, mb: 1.25 }}>
                  <Typography
                    sx={{
                      color: ACCENT_PRIMARY,
                      fontSize: "0.85rem",
                      fontWeight: 700,
                      letterSpacing: "0.08em",
                      textTransform: "uppercase",
                    }}
                  >
                    {label}
                  </Typography>
                  <Typography sx={{ color: TEXT_MUTED, fontSize: "0.75rem" }}>{group.length}</Typography>
                  {/* A rule running to the right edge, so a shelf reads as a shelf
                      rather than as a stray label above a grid. */}
                  <Box
                    aria-hidden
                    sx={{
                      flex: 1,
                      height: 1,
                      ml: 0.5,
                      backgroundColor: SURFACE_BORDER,
                      boxShadow: `0 1px 0 rgba(0, 0, 0, 0.6)`,
                    }}
                  />
                </Stack>
              )}
              {/* auto-fill with a minimum, not a fixed column count: the shelves hold
                  10, 8, 7 and 3 themes, and a fixed count would leave the Flank shelf
                  stretching three cards across the full width. */}
              <Box
                sx={{
                  display: "grid",
                  gridTemplateColumns: `repeat(auto-fill, minmax(${THEME_CARD_MIN}px, 1fr))`,
                  gap: 1.5,
                }}
              >
                {group.map((t) => (
                  <AcademyThemeCard
                    key={t.themeKey}
                    theme={t}
                    difficultyLabel={difficultyBand(difficulty).label}
                    lockedBy={lockedBy}
                    onTrain={() => startSession(t)}
                  />
                ))}
              </Box>
            </Box>
          ))
        )}
      </Box>
    </Box>
  );
}

/**
 * One figure in the breakdown. The numeric face keeps the four values the same
 * width per digit, so the row stays visually even as counts change.
 *
 * Every figure carries the groove on its LEADING edge, including the first —
 * whose groove is the boundary with the headline. That used to be a separate
 * `divider` prop plus a groove on the figure group, but once the headline shares
 * the same grid there is nothing special about that boundary.
 */
function StatBox({ label, value, color, icon }: { label: string; value: number; color: string; icon: string }) {
  return (
    <Stack
      direction="row"
      sx={{
        minWidth: 0,
        px: { xs: 1, md: 2 },
        py: "5px",
        textAlign: "center",
        // Centres the trio within a grid cell stretched to the panel's height.
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        border: "1px solid rgba(255, 255, 255, 0.22)",
        borderRadius: "8px",
        backgroundColor: "rgba(0, 0, 0, 0.6)",
        gap: "15px",
      }}
    >
      <Box
        component="img"
        src={icon}
        alt=""
        aria-hidden
        sx={{ width: 40, height: 40, flexShrink: 0, objectFit: "contain", display: "block" }}
      />
      <Stack direction="column">
        <Typography
          sx={{
            fontFamily: FONT.numeric,
            fontSize: "1.75rem",
            fontWeight: 700,
            lineHeight: 1,
            color,
            marginTop: "5px",
          }}
        >
          {value}
        </Typography>
        <Typography sx={{ color: TEXT_SECONDARY, fontSize: "0.9rem", letterSpacing: "0.04em", mt: 0 }}>
          {label}
        </Typography>
      </Stack>
    </Stack>
  );
}
