import { useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { Box, CircularProgress, Stack, Typography } from "@mui/material";
import { GameButton } from "../components/GameButton";
import { GiltBar } from "../components/GiltBar";
import { HpTutorialLessonTile } from "../components/HpTutorialLessonTile";
import { hpChapterArt } from "../data/hpChapterArt";
import type { HpTutorialProgress } from "../api/hpTutorial";
import { useHpTutorialProgress } from "../hooks/useHpTutorial";
import { HP_PUZZLE_PILLARS, hpThemeLabel } from "../data/hpPuzzleThemes";
import {
  ACCENT_PRIMARY,
  SURFACE_700,
  SURFACE_800,
  SURFACE_900,
  SURFACE_BORDER,
  TEXT_MUTED,
  TEXT_PRIMARY,
  TEXT_SECONDARY,
} from "../constants";
import TutorialEmblem from "../assets/images/hp-chess-nav-logo.webp";

/**
 * Columns, not rows, and not the Academy's hub-and-spoke.
 *
 * The Academy splits phase -> hall -> theme because it has 55 themes and 28 in a
 * single hall; it has no choice. This course has 14 lessons, and the thing the
 * page is for is seeing how much is left — so every lesson is on one screen,
 * three chapter columns side by side, no scrolling on a laptop.
 *
 * The chapters run 5 / 5 / 4, which is why a 3x5 grid has exactly one cell to
 * spare: it holds the completion crest, bottom of the third column.
 */
const COLUMN_MIN = 240;

/** Below this the columns would be unreadably narrow, so they stack. */
const STACK_BREAKPOINT = 900;

/** Header height, art or not, so the three columns line up either way. */
const CHAPTER_HEADER_H = 100;

/** Banner width as a share of the header, matching the hall cards' proportion. */
const BANNER_WIDTH = "22%";

/**
 * A chapter's header: its painting when one exists, a plain styled band until
 * then.
 *
 * Both branches are the same height, so dropping the art in moves nothing else
 * on the page. The painted branch expects the scene to fade to near-black
 * across its lower third — that fade is what the title sits on, and it is why
 * there is no scrim here.
 */
function ChapterHeader({ pillarKey, label, blurb, lessons, muted }: {
  pillarKey: string;
  label: string;
  blurb: string;
  lessons: number;
  muted: boolean;
}) {
  const art = hpChapterArt(pillarKey);

  return (
    <Box
      sx={{
        position: "relative",
        height: CHAPTER_HEADER_H,
        px: 1.5,
        borderRadius: "8px",
        display: "flex",
        flexDirection: "column",
        justifyContent: art ? "flex-end" : "center",
        gap: 0.25,
        overflow: "hidden",
        ...(art
          ? { background: `${SURFACE_900} url(${art.painting}) center / cover no-repeat` }
          : { backgroundColor: SURFACE_700 }),
        // Same border on all three. The current chapter is NOT marked here: the
        // tile below already carries it (brighter paper + the bronze seal), and
        // saying it twice in two visual languages read as an unexplained accent.
        border: `1px solid ${SURFACE_BORDER}`,
        // Chapters ahead of the player are muted on the HEADER only. The tiles
        // below stay at full contrast: soft gating means later lessons are open,
        // just not recommended yet, and a dimmed tile reads as disabled.
        opacity: muted ? 0.7 : 1,
      }}
    >
      {art?.banner && (
        <Box
          component="img"
          src={art.banner}
          alt=""
          aria-hidden
          sx={{
            position: "absolute",
            top: 0,
            left: "50%",
            width: BANNER_WIDTH,
            // Percentage translate, so the lift resolves against the BANNER's
            // own height and holds at every column width.
            transform: `translate(-50%, -${art.rodOffset})`,
            pointerEvents: "none",
          }}
        />
      )}
      <Typography sx={{ color: TEXT_PRIMARY, fontWeight: 700, fontSize: "1.05rem" }}>{label}</Typography>
      {/* The blurb is dropped once there is a painting: the scene carries the
          chapter's character, and three lines of text over art reads as a
          caption pasted on a picture. */}
      {!art && (
        <Typography sx={{ color: TEXT_SECONDARY, fontSize: "0.82rem", lineHeight: 1.35 }}>{blurb}</Typography>
      )}
      <Typography sx={{ color: TEXT_MUTED, fontSize: "0.75rem", letterSpacing: "0.04em" }}>
        {lessons} LESSONS
      </Typography>
    </Box>
  );
}

function PageHeader({ progress }: { progress: HpTutorialProgress | null }) {
  const clear = progress?.lessonsClear ?? 0;
  const total = progress?.lessonsTotal ?? 0;
  const pct = total > 0 ? (100 * clear) / total : 0;

  return (
    <Stack direction="row" sx={{ alignItems: "center", gap: 2, flexWrap: "wrap" }}>
      {/* Decorative — the heading beside it already names the page. */}
      <Box
        component="img"
        src={TutorialEmblem}
        alt=""
        aria-hidden
        sx={{ width: 64, height: 64, flexShrink: 0, objectFit: "contain", display: "block" }}
      />
      <Typography variant="h4" sx={{ fontWeight: 700, color: TEXT_PRIMARY }}>
        HP Chess Tutorial
      </Typography>
      {/* Lessons, never puzzles. 14 reads as finishable; the 70 underneath it
          does not, which is why the puzzle count appears only as pips in a tile. */}
      <Stack sx={{ minWidth: 200, flexGrow: 1, maxWidth: 360, gap: 0.5 }}>
        <Typography sx={{ color: TEXT_SECONDARY, fontSize: "0.9rem", fontWeight: 600 }}>
          Lessons {clear} / {total || 14}
        </Typography>
        <GiltBar percent={pct} height={8} />
      </Stack>
    </Stack>
  );
}

export default function HpTutorialPage() {
  const navigate = useNavigate();
  // Cached, so returning here after a solve shows the new count without a
  // visible reload — the solve invalidates this key.
  const { data: progress, isLoading: loading, isError: error } = useHpTutorialProgress();

  /** Theme key -> its row, so a pillar can look its lessons up without scanning. */
  const byTheme = useMemo(
    () => new Map((progress?.lessons ?? []).map((lesson) => [lesson.theme, lesson])),
    [progress],
  );

  const resume = progress?.resume ?? null;

  /**
   * A chapter is muted once the player has reached one before it. The first
   * chapter with an unsolved puzzle is "current"; everything after it is ahead.
   * Nothing is locked — this is a tint, not a gate.
   */
  const currentPillarIndex = useMemo(() => {
    if (!resume) return HP_PUZZLE_PILLARS.length - 1;
    const index = HP_PUZZLE_PILLARS.findIndex((pillar) =>
      pillar.themes.some((theme) => theme.key === resume.theme),
    );
    return index === -1 ? 0 : index;
  }, [resume]);

  if (loading) {
    return (
      <section>
        <PageHeader progress={null} />
        <Stack direction="row" sx={{ alignItems: "center", gap: 1.5, mt: 4 }}>
          <CircularProgress size={20} sx={{ color: TEXT_SECONDARY }} />
          <Typography sx={{ color: TEXT_SECONDARY }}>Loading your progress…</Typography>
        </Stack>
      </section>
    );
  }

  if (error || !progress) {
    return (
      <section>
        <PageHeader progress={null} />
        <Typography sx={{ color: TEXT_SECONDARY, mt: 4 }}>
          Could not load the tutorial just now. Try again in a moment.
        </Typography>
      </section>
    );
  }

  return (
    <section>
      <PageHeader progress={progress} />

      {/* One decision above everything: a returning player resumes without
          scrolling and without choosing. Null resume means the course is done. */}
      <Box sx={{ mt: 2.5 }}>
        {resume ? (
          // Button sized to its label, with the context beside it rather than
          // inside it. Stretched to the grid's full width it stopped reading as
          // a button at all — a 700px gilt slab is a banner.
          <Stack direction="row" sx={{ alignItems: "center", gap: 2, flexWrap: "wrap" }}>
            <GameButton onClick={() => navigate(`/learn/hp-tutorial/${resume.theme}`)} sx={{ px: 3, py: 1 }}>
              Continue
            </GameButton>
            <Typography sx={{ color: TEXT_SECONDARY, fontSize: "0.95rem" }}>
              {`${hpThemeLabel(resume.theme)} — puzzle ${resume.puzzleIndex} of ${
                byTheme.get(resume.theme)?.total ?? 5
              }`}
            </Typography>
          </Stack>
        ) : (
          <Box
            sx={{
              p: 1.5,
              borderRadius: "8px",
              textAlign: "center",
              backgroundColor: SURFACE_800,
              border: `1px solid ${ACCENT_PRIMARY}`,
            }}
          >
            <Typography sx={{ color: TEXT_PRIMARY, fontWeight: 700 }}>
              Every lesson complete — you know HP chess.
            </Typography>
          </Box>
        )}
      </Box>

      <Box
        sx={{
          mt: 2.5,
          display: "grid",
          gap: 2,
          gridTemplateColumns: {
            xs: "1fr",
            md: `repeat(3, minmax(${COLUMN_MIN}px, 1fr))`,
          },
          [`@media (max-width: ${STACK_BREAKPOINT}px)`]: { gridTemplateColumns: "1fr" },
        }}
      >
        {HP_PUZZLE_PILLARS.map((pillar, pillarIndex) => (
          <Stack key={pillar.key} sx={{ gap: 1 }}>
            <ChapterHeader
              pillarKey={pillar.key}
              label={pillar.label}
              blurb={pillar.blurb}
              lessons={pillar.themes.length}
              muted={pillarIndex > currentPillarIndex}
            />
            {pillar.themes.map((theme) => {
              const lesson = byTheme.get(theme.key);
              return (
                <HpTutorialLessonTile
                  key={theme.key}
                  def={theme}
                  solved={lesson?.solved ?? 0}
                  total={lesson?.total ?? 0}
                  current={resume?.theme === theme.key}
                  onOpen={() => navigate(`/learn/hp-tutorial/${theme.key}`)}
                />
              );
            })}
          </Stack>
        ))}
      </Box>
    </section>
  );
}
