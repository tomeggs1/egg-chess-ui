import { useState, type ReactNode } from "react";
import { Box, Stack, Typography } from "@mui/material";
import { GameDialog } from "./GameDialog";
import { GameButton } from "./GameButton";
import { SmallIcon } from "./SmallIcon";
import { Icon } from "../icons";
import { elixirIconSrc } from "../data/elixirIcons";
import { boardEffectOverlaySrc } from "../data/boardEffectOverlays";
import { hpHeartSrc } from "../data/hpHearts";
import HelpEmblem from "../assets/images/help-large.webp";
import { ACCENT_PRIMARY, ELIXIR, SURFACE_BLACK, SURFACE_BORDER, TEXT_MUTED, TEXT_PRIMARY, TEXT_SECONDARY } from "../constants";

interface StepDef {
  key: string;
  title: string;
  body: ReactNode;
}

/** A labelled piece of art + one-line caption, used by the three item-category steps. */
function ExampleCard({ icon, name, detail }: { icon: ReactNode; name: string; detail: string }) {
  return (
    <Stack
      direction="row"
      sx={{
        alignItems: "center",
        gap: 1.5,
        mt: 2,
        p: 1.5,
        borderRadius: "8px",
        backgroundColor: SURFACE_BLACK,
        border: `1px solid ${SURFACE_BORDER}`,
      }}
    >
      <Box sx={{ width: 44, height: 44, flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center" }}>
        {icon}
      </Box>
      <Box>
        <Typography sx={{ color: TEXT_PRIMARY, fontSize: "0.9rem", fontWeight: 700 }}>{name}</Typography>
        <Typography sx={{ color: TEXT_SECONDARY, fontSize: "0.82rem", lineHeight: 1.5 }}>{detail}</Typography>
      </Box>
    </Stack>
  );
}

function Body({ children }: { children: ReactNode }) {
  return (
    <Typography sx={{ color: TEXT_SECONDARY, fontSize: "0.92rem", lineHeight: 1.6 }}>{children}</Typography>
  );
}

/** One icon + label in the Welcome step's "what's ahead" strip. */
function PreviewItem({ icon, label }: { icon: ReactNode; label: string }) {
  return (
    <Stack sx={{ alignItems: "center", gap: 0.75, flex: 1 }}>
      <Box sx={{ width: 40, height: 40, display: "flex", alignItems: "center", justifyContent: "center" }}>
        {icon}
      </Box>
      <Typography
        sx={{
          color: TEXT_MUTED,
          fontSize: "0.72rem",
          fontWeight: 700,
          letterSpacing: "0.05em",
          textTransform: "uppercase",
          textAlign: "center",
        }}
      >
        {label}
      </Typography>
    </Stack>
  );
}

const mendIcon = elixirIconSrc("MEND");
const swordIcon = elixirIconSrc("SWORD");
const poisonOverlay = boardEffectOverlaySrc("POISON");
const heartFull = hpHeartSrc(4, 4, "lg");
const heartHit = hpHeartSrc(4, 2, "lg");

const STEPS: StepDef[] = [
  {
    key: "welcome",
    title: "Welcome to HP Chess",
    body: (
      <Stack sx={{ gap: 0 }}>
        <Body>
          This plays like chess, with two differences: pieces have Hit Points instead of dying in one hit, and you
          earn a resource called Elixir to cast spells as the game goes. The next few steps cover both — it only
          takes a minute.
        </Body>
        <Stack
          direction="row"
          sx={{
            mt: 3,
            p: 2,
            borderRadius: "8px",
            backgroundColor: SURFACE_BLACK,
            border: `1px solid ${SURFACE_BORDER}`,
          }}
        >
          <PreviewItem
            icon={heartFull && <Box component="img" src={heartFull} alt="" sx={{ width: "100%", height: "100%" }} />}
            label="Hit Points"
          />
          <PreviewItem icon={<SmallIcon name="elixir" size={32} />} label="Elixir" />
          <PreviewItem
            icon={swordIcon && <Box component="img" src={swordIcon} alt="" sx={{ width: "100%", height: "100%", objectFit: "contain" }} />}
            label="Items"
          />
        </Stack>
      </Stack>
    ),
  },
  {
    key: "hit-points",
    title: "Hit Points",
    body: (
      <Stack sx={{ gap: 0 }}>
        <Body>
          Every piece has HP, shown on the heart badge in its corner. Capturing costs the <b>attacker</b> 1 HP —
          not the defender. A piece that runs out of HP is removed the instant it lands its last attack.
        </Body>
        <Stack direction="row" sx={{ alignItems: "center", justifyContent: "center", gap: 2, mt: 2 }}>
          {heartFull && <Box component="img" src={heartFull} alt="" sx={{ width: 40, height: 40 }} />}
          <Typography sx={{ color: TEXT_MUTED, fontSize: "0.8rem" }}>attacks, loses 1 HP →</Typography>
          {heartHit && <Box component="img" src={heartHit} alt="" sx={{ width: 40, height: 40 }} />}
        </Stack>
        <Body>
          <Box component="span" sx={{ display: "block", mt: 2 }}>
            The king works the same way — lose all of its HP and you lose the game. No more checkmate-only endings.
          </Box>
        </Body>
      </Stack>
    ),
  },
  {
    key: "elixir",
    title: "Elixir",
    body: (
      <Stack sx={{ gap: 0 }}>
        <Stack direction="row" sx={{ alignItems: "center", justifyContent: "center", gap: 1.5, mb: 2 }}>
          <SmallIcon name="elixir" size={36} />
          <Typography sx={{ color: ELIXIR.text, fontSize: "1.1rem", fontWeight: 700 }}>+1 / turn, up to 10</Typography>
        </Stack>
        <Body>
          You earn 1 Elixir per turn, capped at 10, shown in your Elixir Shop panel. Spend it on an item once per
          turn alongside your move — casting and moving happen together, not as separate turns.
        </Body>
      </Stack>
    ),
  },
  {
    key: "restoration",
    title: "Restoration",
    body: (
      <Stack sx={{ gap: 0 }}>
        <Body>
          Five items heal HP back, shore up your king, or bring an exhausted piece back from the dead.
        </Body>
        <ExampleCard
          icon={mendIcon ? <Box component="img" src={mendIcon} alt="" sx={{ width: "100%", height: "100%", objectFit: "contain" }} /> : null}
          name="Mend"
          detail="Heals 1 HP on one of your own pieces."
        />
        <Body>
          <Box component="span" sx={{ display: "block", mt: 2 }}>
            The standout is <b>Revive</b>: it returns an exhausted piece to its home square — but only if that
            square is empty.
          </Box>
        </Body>
      </Stack>
    ),
  },
  {
    key: "enchantments",
    title: "Enchantments",
    body: (
      <Stack sx={{ gap: 0 }}>
        <Body>
          Short-term buffs cast on your own pieces — free captures, blocked hits, temporary damage immunity, and
          more. None of these can target a king.
        </Body>
        <ExampleCard
          icon={swordIcon ? <Box component="img" src={swordIcon} alt="" sx={{ width: "100%", height: "100%", objectFit: "contain" }} /> : null}
          name="Sword"
          detail="Your next capture costs no HP."
        />
        <Body>
          <Box component="span" sx={{ display: "block", mt: 2 }}>
            One exception: <b>Freeze</b> is cast on an <i>opponent&rsquo;s</i> piece instead, locking it in place
            for a couple of turns.
          </Box>
        </Body>
      </Stack>
    ),
  },
  {
    key: "board-effects",
    title: "Board Effects",
    body: (
      <Stack sx={{ gap: 0 }}>
        <Body>
          Terrain you place on an empty square rather than a piece — it stays there and affects whoever stands on
          it.
        </Body>
        <ExampleCard
          icon={
            poisonOverlay ? (
              <Box component="img" src={poisonOverlay} alt="" sx={{ width: "100%", height: "100%", objectFit: "contain" }} />
            ) : null
          }
          name="Poison"
          detail="Damages whoever is standing on it, every turn, until it fades."
        />
      </Stack>
    ),
  },
  {
    key: "tips",
    title: "A Few Tips",
    body: (
      <Stack sx={{ gap: 1.25 }}>
        {[
          "Watch your own HP, not just the opponent's — a “winning” trade can leave your piece one hit from exhausted.",
          "Elixir sitting at the cap isn't doing anything extra — if you've got nothing to spend it on, that's a sign to reconsider, not a reason to wait.",
          "Casting is free to consider — if nothing's worth it this turn, just move.",
          "Keep an eye on the king's HP bar like a clock, not just a check warning.",
        ].map((tip, i) => (
          <Stack key={i} direction="row" sx={{ gap: 1.25, alignItems: "flex-start" }}>
            <Box
              sx={{
                flexShrink: 0,
                width: 6,
                height: 6,
                borderRadius: "50%",
                backgroundColor: ACCENT_PRIMARY,
                mt: "7px",
              }}
            />
            <Typography sx={{ color: TEXT_SECONDARY, fontSize: "0.88rem", lineHeight: 1.55 }}>{tip}</Typography>
          </Stack>
        ))}
      </Stack>
    ),
  },
  {
    key: "ready",
    title: "You're All Set",
    body: (
      <Stack sx={{ gap: 0 }}>
        <Body>
          That's everything you need to get started. You can come back to any of this at any time during a game.
        </Body>
        <Stack sx={{ alignItems: "center", gap: 1, mt: 3 }}>
          <Box
            sx={{
              width: 44,
              height: 44,
              borderRadius: "50%",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              border: `1px solid ${SURFACE_BORDER}`,
              backgroundColor: SURFACE_BLACK,
              color: ACCENT_PRIMARY,
            }}
          >
            <Icon name="help" fontSize="medium" />
          </Box>
          <Typography sx={{ color: TEXT_MUTED, fontSize: "0.78rem", textAlign: "center" }}>
            Look for this icon next to your status panel
          </Typography>
        </Stack>
      </Stack>
    ),
  },
];

interface HpOnboardingWizardProps {
  open: boolean;
  /** Every exit path — Skip, the corner close, and Done on the last step. */
  onClose: () => void;
}

/**
 * The HP-variant walkthrough: what Hit Points and Elixir are, one example of
 * each item category, a few tips, and where to find this again.
 *
 * Auto-shown once per device the first time a player opens an HP-variant game
 * (see ONCE_FLAGS.hpOnboarding, wired in GamePage) and reopenable any time
 * from the board's help icon — both share this same component so the two
 * entry points can never drift into showing different content.
 */
export function HpOnboardingWizard({ open, onClose }: HpOnboardingWizardProps) {
  const [step, setStep] = useState(0);
  const isFirst = step === 0;
  const isLast = step === STEPS.length - 1;

  // Resets to the welcome step on close rather than resuming wherever a
  // previous visit left off — a half-remembered wizard reads as broken, not
  // helpful, when the point is a referenceable walkthrough.
  const handleClose = () => {
    onClose();
    setStep(0);
  };

  return (
    <GameDialog
      open={open}
      onClose={handleClose}
      maxWidth="sm"
      title={STEPS[step].title}
      emblem={HelpEmblem}
    >
      <Box sx={{ minHeight: 220 }}>{STEPS[step].body}</Box>

      <Stack direction="row" sx={{ justifyContent: "center", gap: 0.75, mt: 2 }} aria-hidden>
        {STEPS.map((s, i) => (
          <Box
            key={s.key}
            sx={{
              width: 7,
              height: 7,
              borderRadius: "50%",
              backgroundColor: i === step ? ACCENT_PRIMARY : SURFACE_BORDER,
              transition: "background-color 0.15s ease",
            }}
          />
        ))}
      </Stack>

      <Stack direction="row" sx={{ gap: 1.5, mt: 2.5, justifyContent: "space-between" }}>
        <GameButton variant="secondary" onClick={handleClose}>
          Skip
        </GameButton>
        <Stack direction="row" sx={{ gap: 1.5 }}>
          {!isFirst && (
            <GameButton variant="secondary" onClick={() => setStep((s) => s - 1)}>
              Back
            </GameButton>
          )}
          <GameButton variant="primary" onClick={() => (isLast ? handleClose() : setStep((s) => s + 1))}>
            {isLast ? "Done" : "Next"}
          </GameButton>
        </Stack>
      </Stack>
    </GameDialog>
  );
}
