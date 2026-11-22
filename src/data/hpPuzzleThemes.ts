// Planned HP-puzzle curriculum. Each theme's `key` is the tag stored in
// HpPuzzle.themes server-side. Hand-reviewing every puzzle means this won't
// scale to the thousands the regular puzzle academy has -- the target is ~5
// puzzles per theme, with more themes added later if a pillar needs it.
//
// Pillars 1 and 2 (HP Mechanics, Elixir Mechanics) are complete at 5/5 each
// and are organized by MECHANIC: every puzzle in them turns on a single
// capture or a single square, and none uses a named tactical motif. Pillar 3
// is deliberately cut the other way -- organized by CLASSICAL TACTIC, the
// patterns a new player already owns, with HP/elixir as the twist that
// re-prices them. Its four themes were redesigned from scratch on 2026-11-11,
// replacing four never-built placeholders (remove_the_defender,
// decoy_imposter_check, zwischenzug_via_cast, fork_pin_skewer_hp_catch); the
// lone puzzle ever seeded under those, hp-00003, was dropped in V105.
export const HP_PUZZLE_TARGET_PER_THEME = 5;

export interface HpPuzzleThemeDef {
  key: string;
  label: string;
  blurb: string;
}

export interface HpPuzzlePillarDef {
  key: string;
  label: string;
  blurb: string;
  themes: HpPuzzleThemeDef[];
}

/**
 * The display label for a stored theme tag. Prefers the curriculum's own
 * wording, because title-casing the slug gets it wrong the moment a label
 * isn't plain title case — "hold_the_square" is "Hold the Square", not "Hold
 * The Square", and "fork_pin_skewer_hp_catch" is "Fork / Pin / Skewer with a
 * Catch", not "Fork Pin Skewer Hp Catch". Falls back to the slug for a tag
 * that isn't in the curriculum yet.
 */
export function hpThemeLabel(theme: string): string {
  const known = THEME_BY_KEY.get(theme);
  if (known) {
    return known.label;
  }
  return theme
    .split("_")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

export const HP_PUZZLE_PILLARS: HpPuzzlePillarDef[] = [
  {
    key: "hp_mechanics",
    label: "HP Mechanics",
    blurb: "Attack stamina: what captures cost, and who survives them.",
    themes: [
      {
        key: "stamina_trade",
        label: "Stamina Trade",
        blurb: "A capture that wins material but costs you the attacker.",
      },
      {
        key: "pick_the_right_attacker",
        label: "Pick the Right Attacker",
        blurb: "Several pieces could make this capture -- only one survives it.",
      },
      {
        key: "spend_wisely",
        label: "Spend Wisely",
        blurb: "Is this trade even worth the stamina it costs?",
      },
      {
        key: "dead_piece_walking",
        label: "Dead Piece Walking",
        blurb: "A low-HP \"threat\" that isn't real -- it would self-exhaust capturing you.",
      },
      {
        key: "chip_damage",
        label: "Chip Damage",
        blurb: "No single move wins; it takes two or more captures to wear a piece down.",
      },
    ],
  },
  {
    key: "elixir_mechanics",
    label: "Elixir Mechanics",
    blurb: "Casting items well: the right item, the right target, the right moment.",
    themes: [
      {
        key: "mend_before_you_strike",
        label: "Mend Before You Strike",
        blurb: "Heal first so the capture that follows doesn't exhaust you.",
      },
      {
        key: "second_wind",
        label: "Second Wind",
        blurb: "Bring a fallen piece back into a fight it can still win.",
      },
      {
        key: "charmed_life",
        label: "Charmed Life",
        blurb: "A status on the right piece rewrites the math of the fight to come.",
      },
      {
        key: "hold_the_square",
        label: "Hold the Square",
        blurb: "Claim the square before the fight gets there.",
      },
      {
        key: "set_the_trap",
        label: "Set the Trap",
        blurb: "Make the ground itself the threat -- bait them into it.",
      },
    ],
  },
  {
    key: "hybrid_tactics",
    label: "Hybrid Tactics",
    blurb: "The tactics you already know, re-priced by HP and elixir.",
    themes: [
      {
        // Entry point: the first motif every beginner learns, and the twist is
        // pure arithmetic. A fork harvests min(targets, HP) -- a 1-HP knight
        // forking king+rook takes the rook and dies with it. Sword (next
        // capture costs 0 HP) is what buys the second prong back.
        key: "fork_on_a_budget",
        label: "Fork on a Budget",
        blurb: "A fork pays out only as far as your stamina goes.",
      },
      {
        // The one place HP ADDS a tactic instead of taxing one. A capture made
        // on a piece's last hit point removes BOTH pieces, so the destination
        // square ends up EMPTY -- capturing the blocker on your own line opens
        // that line, where a healthy piece would simply have taken its place
        // and kept it shut. Verified: same position, same Nxd5, "outcome
        // CHECK" on 1 HP and no check at all on 4. The other half of the theme
        // is the mirror image -- their captures cost THEIR stamina, so a free
        // (non-capturing) offer can be made to drain or self-destruct a guard.
        key: "sacrifice_and_discovery",
        label: "Sacrifice & Discovery",
        blurb: "Spend a piece to open a line, or make them spend to hold one.",
      },
      {
        // The elixir-led slot. Classically a pin needs geometry; Freeze is an
        // absolute pin with no line to block, Quicksand glues whoever steps
        // on it, and Barricade BREAKS an enemy pin by walling the line. Also
        // where the "a cast is not a move" rule gets taught (buying doesn't
        // consume your move, so a cast never costs tempo) -- that rule is the
        // enabling fact inside these puzzles, not a theme of its own.
        key: "pins_you_can_buy",
        label: "Pins You Can Buy",
        blurb: "Immobilization is a purchase, not just a diagram.",
      },
      {
        // Capstone: zugzwang fused with the win condition that does not exist
        // in chess. Force the king into a check whose only escape is a
        // capture, and make that capture its last HP -- KING_EXHAUSTED, no
        // checkmate required. The king case is the constructible one (a
        // non-king piece is rarely forced to capture).
        key: "exhaustion_mate",
        label: "Exhaustion Mate",
        blurb: "Make their only legal move the one that finishes them.",
      },
    ],
  },
];

/**
 * One theme's definition, or undefined for a tag outside the curriculum.
 *
 * Exported because THEME_BY_KEY is private and the tutorial's lesson page
 * resolves a theme from a URL slug — which may be anything a player types.
 */
export function hpThemeDef(theme: string): HpPuzzleThemeDef | undefined {
  return THEME_BY_KEY.get(theme);
}

/** The pillar a theme belongs to, or undefined for a tag outside the curriculum. */
export function hpPillarForTheme(theme: string): HpPuzzlePillarDef | undefined {
  return HP_PUZZLE_PILLARS.find((pillar) => pillar.themes.some((t) => t.key === theme));
}

/** Every curriculum theme, keyed by the tag stored in HpPuzzle.themes. */
const THEME_BY_KEY: Map<string, HpPuzzleThemeDef> = new Map(
  HP_PUZZLE_PILLARS.flatMap((pillar) => pillar.themes.map((theme) => [theme.key, theme] as const)),
);
