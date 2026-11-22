import { useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { Box, Stack, Typography } from "@mui/material";
import { GamePanel } from "../components/GamePanel";
import { ElixirCost } from "../components/ElixirCost";
import { Icon, type IconRole } from "../icons";
import { ELIXIR_CATEGORIES, elixirItemsByCategory, type ElixirCategory } from "../data/elixirItems";
import { elixirIconSrc } from "../data/elixirIcons";
import { HALLS } from "../data/academyHalls";
import { ACADEMY_DIFFICULTIES, ratingRangeLabel } from "../data/academyDifficulty";
import {
  ACCENT_PRIMARY,
  APP_NAME,
  RADIUS,
  SURFACE_700,
  SURFACE_800,
  TEXT_MUTED,
  TEXT_PRIMARY,
  TEXT_SECONDARY,
} from "../constants";
import HelpEmblem from "../assets/images/help-large.webp";

type SectionId = "getting-started" | "hp-chess" | "puzzle-academy" | "account" | "feedback";

interface Section {
  id: SectionId;
  label: string;
  icon: IconRole;
  content: ReactNode;
}

function Question({ question, children }: { question: string; children: ReactNode }) {
  return (
    <Box sx={{ mb: 2.5 }}>
      <Typography sx={{ fontWeight: 600, color: TEXT_PRIMARY, mb: 0.5 }}>{question}</Typography>
      <Typography sx={{ color: TEXT_SECONDARY }}>{children}</Typography>
    </Box>
  );
}

function CategoryBlock({ category }: { category: ElixirCategory }) {
  const items = elixirItemsByCategory(category);
  return (
    <Stack direction="column" sx={{ gap: 1 }}>
      {items.map((item) => {
        const iconSrc = elixirIconSrc(item.code);
        return (
          <Stack key={item.code} direction="row" sx={{ alignItems: "center", gap: 1.5 }}>
            {iconSrc ? (
              <Box component="img" src={iconSrc} alt="" aria-hidden sx={{ width: 28, height: 28, flexShrink: 0 }} />
            ) : (
              <Box sx={{ width: 28, flexShrink: 0 }} />
            )}
            <Box sx={{ flex: 1 }}>
              <Stack direction="row" sx={{ alignItems: "center", gap: 1 }}>
                <Typography sx={{ color: TEXT_PRIMARY, fontWeight: 600, fontSize: "0.92rem" }}>
                  {item.label}
                </Typography>
                <ElixirCost amount={item.cost} size={14} />
              </Stack>
              <Typography sx={{ color: TEXT_SECONDARY, fontSize: "0.85rem" }}>{item.description}</Typography>
            </Box>
          </Stack>
        );
      })}
    </Stack>
  );
}

const sections: Section[] = [
  {
    id: "getting-started",
    label: "Getting Started",
    icon: "help",
    content: (
      <>
        <Question question="How do I start playing?">
          Head to <Link to="/">the homepage</Link> and start a game — challenge another player or practice against a
          bot. No account needed just to try the board.
        </Question>
        <Question question="Do I need an account?">
          You can explore the board without one, but you'll need to <Link to="/login">log in</Link> (or sign up) to
          save games, earn Elixir and HP progress, track your rating, and appear on the{" "}
          <Link to="/rankings">rankings</Link>.
        </Question>
        <Question question="I'm new to chess. Where do I start?">
          Visit <Link to="/learn/board-explorer">the Board Explorer</Link> for the basics: how the pieces move and
          common openings. Once the fundamentals click, the <Link to="/puzzles/academy">Puzzle Academy</Link> builds
          your tactics from there.
        </Question>
      </>
    ),
  },
  {
    id: "hp-chess",
    label: "HP Chess",
    icon: "hp-chess",
    content: (
      <>
        <Typography sx={{ color: TEXT_SECONDARY, mb: 2.5 }}>
          HP Chess plays like chess, with two differences: pieces have Hit Points instead of dying in one hit, and
          you earn a resource called Elixir to cast spells as the game goes.
        </Typography>

        <Question question="How do Hit Points work?">
          Every piece has HP, shown on the heart badge in its corner. Capturing costs the <strong>attacker</strong>{" "}
          1 HP — not the defender. A piece that runs out of HP is removed the instant it lands its last attack. The
          king works the same way: lose all of its HP and you lose the game, no checkmate required.
        </Question>

        <Question question="How do I earn and spend Elixir?">
          You earn 1 Elixir per turn, capped at 10, shown in your Elixir Shop panel during a game. Spend it on an
          item once per turn alongside your move — casting and moving happen together, not as separate turns.
        </Question>

        <Typography sx={{ color: TEXT_PRIMARY, fontWeight: 700, mt: 3, mb: 1 }}>Restoration</Typography>
        <Typography sx={{ color: TEXT_SECONDARY, fontSize: "0.9rem", mb: 1.5 }}>
          Heals HP back, shores up your king, or brings an exhausted piece back from the dead.
        </Typography>
        <CategoryBlock category="restoration" />

        <Typography sx={{ color: TEXT_PRIMARY, fontWeight: 700, mt: 3, mb: 1 }}>Enchantments</Typography>
        <Typography sx={{ color: TEXT_SECONDARY, fontSize: "0.9rem", mb: 1.5 }}>
          Short-term buffs cast on your own pieces — free captures, blocked hits, temporary damage immunity, and
          more. None of these can target a king, except Freeze, which locks down an opponent's piece instead.
        </Typography>
        <CategoryBlock category="enchantments" />

        <Typography sx={{ color: TEXT_PRIMARY, fontWeight: 700, mt: 3, mb: 1 }}>Board Effects</Typography>
        <Typography sx={{ color: TEXT_SECONDARY, fontSize: "0.9rem", mb: 1.5 }}>
          Terrain you place on an empty square rather than a piece — it stays there and affects whoever stands on
          it.
        </Typography>
        <CategoryBlock category="boardEffects" />

        <Typography sx={{ color: TEXT_MUTED, fontSize: "0.85rem", mt: 2.5 }}>
          Playing your first HP game? The walkthrough that introduces all of this is one click away from the board —
          look for the help icon beside it.
        </Typography>
      </>
    ),
  },
  {
    id: "puzzle-academy",
    label: "Puzzle Academy",
    icon: "puzzles",
    content: (
      <>
        <Typography sx={{ color: TEXT_SECONDARY, mb: 2.5 }}>
          Train. Master. Become unstoppable. The Academy builds your tactics across every phase of the game in
          focused, 10-puzzle sessions.
        </Typography>

        <Question question="How do I pick what to practice?">
          Choose a hall, then a theme within it, then a difficulty for your session:
        </Question>
        <Stack direction="column" sx={{ gap: 1.5, mb: 2.5 }}>
          {HALLS.map((hall) => (
            <Box key={hall.slug}>
              <Typography sx={{ color: TEXT_PRIMARY, fontWeight: 600, fontSize: "0.92rem" }}>{hall.name}</Typography>
              <Typography sx={{ color: TEXT_SECONDARY, fontSize: "0.85rem" }}>{hall.subtitle}</Typography>
            </Box>
          ))}
        </Stack>

        <Question question="What do the difficulty bands mean?">
          Each band is a rating range with its own session weight — a harder session is worth more toward mastery
          than an easy one:
        </Question>
        <Stack direction="row" sx={{ gap: 2, flexWrap: "wrap", mb: 2.5 }}>
          {ACADEMY_DIFFICULTIES.map((band) => (
            <Typography key={band.level} sx={{ color: TEXT_SECONDARY, fontSize: "0.85rem" }}>
              <Box component="span" sx={{ color: TEXT_PRIMARY, fontWeight: 600 }}>
                {band.label}
              </Box>{" "}
              ({ratingRangeLabel(band)})
            </Typography>
          ))}
        </Stack>

        <Question question="How is my puzzle rating different from my game rating?">
          Your puzzle rating is fed by both the Daily Puzzle and Academy sessions, on its own timeline — it's
          separate from the per-pool ratings you earn from regular games.
        </Question>
      </>
    ),
  },
  {
    id: "account",
    label: "Account & Ratings",
    icon: "profile",
    content: (
      <>
        <Question question="How is my rating calculated?">
          Your rating updates after each rated game based on the result and your opponent's rating — win against
          stronger players to climb faster. Casual games don't affect it.
        </Question>
        <Question question="What are Gems?">
          Gems are the app's meta-currency, spent on puzzle/game hints and streak repair. You earn them from the
          Daily Puzzle, Academy mastery, and leveling up.
        </Question>
        <Question question="What are XP and Levels?">
          You earn XP from rated games and the Daily Puzzle. It's separate from your rating — a running measure of
          how much you've played rather than how well, with a Title that climbs alongside your level.
        </Question>
        <Question question="How do I update my profile?">
          Go to <Link to="/settings/account">Account</Link> to change your email, name, country, avatar, or
          password.
        </Question>
      </>
    ),
  },
  {
    id: "feedback",
    label: "Feedback & Support",
    icon: "feedback",
    content: (
      <>
        <Question question="I found a bug, or have a suggestion.">
          Open <strong>Send Feedback</strong> from the settings menu, pick Bug, Suggestion, or Compliment, and
          describe what happened. We automatically attach the page and game you were on, so you don't need to
          explain where you were.
        </Question>
        <Question question="Still need help?">
          <>
            Reach out to our team at{" "}
            <Box component="a" href="mailto:support@hpchess.com" sx={{ color: ACCENT_PRIMARY }}>
              support@hpchess.com
            </Box>{" "}
            and we&apos;ll get back to you.
          </>
        </Question>
      </>
    ),
  },
];

export default function HelpPage() {
  const [active, setActive] = useState<SectionId>("getting-started");
  const activeSection = sections.find((s) => s.id === active)!;

  return (
    <Box sx={{ maxWidth: 920 }}>
      {/* Decorative — the heading beside it already names the page. */}
      <Stack direction="row" sx={{ alignItems: "center", gap: 2, mb: 3 }}>
        <Box
          component="img"
          src={HelpEmblem}
          alt=""
          aria-hidden
          sx={{ width: 72, height: 72, flexShrink: 0, objectFit: "contain", display: "block" }}
        />
        <Box>
          <Typography variant="h4" sx={{ fontWeight: 700, color: TEXT_PRIMARY }}>
            Help &amp; Support
          </Typography>
          <Typography variant="body2" sx={{ color: TEXT_SECONDARY }}>
            Everything you need to know about playing {APP_NAME}.
          </Typography>
        </Box>
      </Stack>

      <Stack direction="row" sx={{ gap: 3, alignItems: "flex-start" }}>
        <Stack
          direction="column"
          sx={{ gap: "4px", width: 220, flexShrink: 0, position: "sticky", top: 16 }}
        >
          {sections.map((section) => {
            const isActive = section.id === active;
            return (
              <Stack
                key={section.id}
                direction="row"
                onClick={() => setActive(section.id)}
                sx={{
                  alignItems: "center",
                  gap: 1.25,
                  px: 1.5,
                  py: 1,
                  borderRadius: `${RADIUS.md}px`,
                  cursor: "pointer",
                  userSelect: "none",
                  backgroundColor: isActive ? SURFACE_700 : "transparent",
                  transition: "background-color 0.15s ease",
                  "&:hover": { backgroundColor: isActive ? SURFACE_700 : SURFACE_800 },
                }}
              >
                <Icon name={section.icon} sx={{ fontSize: 20, color: isActive ? ACCENT_PRIMARY : TEXT_MUTED }} />
                <Typography sx={{ color: isActive ? TEXT_PRIMARY : TEXT_SECONDARY, fontWeight: isActive ? 600 : 500 }}>
                  {section.label}
                </Typography>
              </Stack>
            );
          })}
        </Stack>

        <GamePanel inset={3} surface={SURFACE_800} sx={{ borderRadius: 0, flex: 1, minWidth: 0 }}>
          <Typography variant="h6" sx={{ color: TEXT_PRIMARY, mb: 2 }}>
            {activeSection.label}
          </Typography>
          {activeSection.content}
        </GamePanel>
      </Stack>
    </Box>
  );
}
