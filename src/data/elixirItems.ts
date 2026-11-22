/**
 * The locked elixir item catalog — 16 items, 3 categories — mirroring the
 * backend's `ElixirItem` enum (`egg-chess-service/.../engine/ElixirItem.java`).
 * `code` must match that enum's `name()` exactly; it's what gets posted as
 * `SubmitMove.itemCode`.
 *
 * Restoration and Enchantments both have a real effect server-side now
 * (`Engine.applyItem`), and so do 5 of Board Effects' 6 (every square-
 * targeted one) — only Freeze (piece-targeted) is still accepted and spends
 * elixir per the locked catalog without doing anything on the board yet.
 */

export type ElixirCategory = "restoration" | "enchantments" | "boardEffects";

export interface ElixirItemDef {
  code: string;
  label: string;
  cost: number;
  category: ElixirCategory;
  /** How many targets a cast needs before it's ready to submit (0, 1, or 2). */
  targetCount: 0 | 1 | 2;
  description: string;
}

export const ELIXIR_CATEGORIES: { id: ElixirCategory; label: string }[] = [
  { id: "restoration", label: "Restoration" },
  { id: "enchantments", label: "Enchantments" },
  { id: "boardEffects", label: "Board Effects" },
];

export const ELIXIR_ITEMS: ElixirItemDef[] = [
  // Restoration
  {
    code: "MEND",
    label: "Mend",
    cost: 3,
    category: "restoration",
    targetCount: 1,
    description: "+1 HP to one of your pieces (not the king).",
  },
  {
    code: "REJUVENATE",
    label: "Rejuvenate",
    cost: 5,
    category: "restoration",
    targetCount: 1,
    description: "+2 HP to one of your pieces (not the king).",
  },
  {
    code: "ROYAL_REMEDY",
    label: "Royal Remedy",
    cost: 6,
    category: "restoration",
    targetCount: 0,
    description: "+1 HP to your king.",
  },
  {
    code: "TRANSFUSION",
    label: "Transfusion",
    cost: 2,
    category: "restoration",
    targetCount: 2,
    description: "Move 1 HP from one of your pieces to another (not the king).",
  },
  {
    code: "REVIVE",
    label: "Revive",
    cost: 8,
    category: "restoration",
    targetCount: 1,
    description: "Return an exhausted piece to its home square, at 1 HP.",
  },
  // Enchantments
  {
    code: "SWORD",
    label: "Sword",
    cost: 4,
    category: "enchantments",
    targetCount: 1,
    description: "This piece's next capture costs it no HP.",
  },
  {
    code: "SHIELD",
    label: "Shield",
    cost: 4,
    category: "enchantments",
    targetCount: 1,
    description: "Prevents the next HP loss this piece would take.",
  },
  {
    code: "VENGEANCE",
    label: "Vengeance",
    cost: 3,
    category: "enchantments",
    targetCount: 1,
    description: "If this piece is captured, the attacker loses an extra HP.",
  },
  {
    code: "WARD",
    label: "Ward",
    cost: 2,
    category: "enchantments",
    targetCount: 1,
    description: "Immune to HP/effect damage for 1 turn.",
  },
  {
    code: "IMMUNITY",
    label: "Immunity",
    cost: 5,
    category: "enchantments",
    targetCount: 1,
    description: "Immune to HP/effect damage for 3 turns.",
  },
  // Board Effects
  {
    code: "POISON",
    label: "Poison",
    cost: 4,
    category: "boardEffects",
    targetCount: 1,
    description: "Any piece that enters this square loses 1 HP. Lasts 3 turns.",
  },
  {
    code: "BARRICADE",
    label: "Barricade",
    cost: 5,
    category: "boardEffects",
    targetCount: 1,
    description: "This square is impassable for 3 turns.",
  },
  {
    code: "QUICKSAND",
    label: "Quicksand",
    cost: 4,
    category: "boardEffects",
    targetCount: 1,
    description: "Any piece that enters this square can't move. Lasts 3 turns.",
  },
  {
    code: "SANCTUARY",
    label: "Sanctuary",
    cost: 5,
    category: "boardEffects",
    targetCount: 1,
    description: "Any non-king piece on this square can't be captured. Lasts 3 turns.",
  },
  {
    code: "HEALING_RUNE",
    label: "Healing Rune",
    cost: 3,
    category: "boardEffects",
    targetCount: 1,
    description: "The first piece to enter this square gains 1 HP, then it's spent.",
  },
  {
    code: "FREEZE",
    label: "Freeze",
    cost: 8,
    category: "boardEffects",
    targetCount: 1,
    description: "Targets an enemy non-king piece — it can't move or attack for 2 turns.",
  },
];

export function elixirItemsByCategory(category: ElixirCategory): ElixirItemDef[] {
  return ELIXIR_ITEMS.filter((item) => item.category === category);
}

/**
 * Whether `item` has a real effect server-side yet (`Engine.applyItem`).
 * Derived from category rather than a per-item flag, since "implemented"
 * usually lands a whole category at once as each one gets built. All 16
 * items are implemented now — Freeze (the piece-targeted 6th Board Effect)
 * was the last one, cast at an opponent's piece rather than a square.
 */
export function isElixirItemImplemented(item: ElixirItemDef): boolean {
  return item.category === "restoration" || item.category === "enchantments" || item.category === "boardEffects";
}
