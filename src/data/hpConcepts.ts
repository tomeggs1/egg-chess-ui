// Worked examples for the HP Chess Tutorial's concept cards — one per lesson.
//
// WHY THESE ARE NOT THE LESSON'S OWN PUZZLES. The obvious design was "animate
// the lesson's easiest puzzle". It leaks: all five puzzles are required to
// clear a lesson, so playing one's solution on the concept card hands the
// player a free solve. These positions are purpose-built teaching diagrams
// instead — and they SHOULD be obvious, which is the opposite of the bar a
// real puzzle has to clear (a wrong option must stay legal and fail only on
// calculation).
//
// THE RULES THESE DEMONSTRATE, as the engine actually implements them:
//   - A capture ALWAYS removes the captured piece. HP is not durability.
//   - The ATTACKER pays 1 HP per capture. At 0 it is removed too, BEFORE it is
//     placed — so the destination square is left EMPTY (Option A self-removal).
//   - A cast is not a move: buying an item costs elixir, not your turn, and
//     resolves before the move it rides with.
//
// HP VALUES MUST NOT EXCEED THE ROSTER MAX (see V49 and MAX_HP below). The HP
// heart badge is a static asset keyed by (maxHp, currentHp) — an out-of-range
// value silently renders no badge at all rather than erroring.

import { parsePlacement, type PlacedPiece } from "../board/fen";
import { uciFrom } from "../board/uci";
import type { PieceType } from "./pieceThemes";

/** Starting HP per piece type in the 'hit-points' variant (V49). The badge art is keyed to these. */
export const MAX_HP: Record<PieceType, number> = {
  pawn: 2,
  knight: 4,
  bishop: 3,
  rook: 4,
  queen: 2,
  king: 5,
};

export interface HpConceptStep {
  /** FEN placement field, same convention as hp_puzzles.starting_position. */
  placement: string;
  /** Current HP by algebraic square. Every occupied square needs one. */
  hp: Record<string, number>;
  /** Active enchantments by square, e.g. { b1: ["SWORD"] }. */
  enchantments?: Record<string, string[]>;
  /** Board effects sitting on squares, e.g. { a4: "BARRICADE" }. */
  effects?: Record<string, string>;
  /** A move to tint, as UCI ("b1c3") — the step's own move, usually. */
  lastMove?: string;
  /** One or two sentences. This is the teaching, not a caption of the picture. */
  caption: string;
}

export interface HpConcept {
  /** Joins to the lesson's theme key. */
  theme: string;
  /** Two or three sentences: the rule the lesson turns on. */
  concept: string;
  /** One line: what to actually look at when a position like this comes up. */
  lookFor: string;
  steps: HpConceptStep[];
}

/** Pieces for one step, with HP, enchantments and stable ids for animation. */
export function piecesForStep(step: HpConceptStep): PlacedPiece[] {
  return parsePlacement(step.placement).map((piece) => {
    const square = String.fromCharCode(97 + piece.file) + (piece.rank + 1);
    return {
      ...piece,
      // Keyed by SQUARE, not by parse order, so a piece keeps its identity
      // across steps and the board animates it rather than cutting.
      id: `${piece.color}-${piece.type}-${square}`,
      currentHp: step.hp[square] ?? MAX_HP[piece.type],
      maxHp: MAX_HP[piece.type],
      enchantments: (step.enchantments?.[square] ?? []).map((code) => ({ code, turnsRemaining: null })),
    };
  });
}

/** Board-effect overlays for one step, in the shape the Board takes. */
export function effectsForStep(step: HpConceptStep) {
  return Object.entries(step.effects ?? {}).map(([square, code]) => {
    const { file, rank } = uciFrom(square);
    return { file, rank, code, turnsRemaining: null };
  });
}

export const HP_CONCEPTS: HpConcept[] = [
  {
    theme: "stamina_trade",
    concept:
      "Hit points are attack stamina, not armour. Every capture costs the attacker one hit point, and a piece that spends its last one is removed along with the piece it just took. So the question on every capture is not only what you win, but whether you survive winning it.",
    lookFor: "Before you take, read the attacker's hearts. One left means this capture is also its last move.",
    steps: [
      {
        placement: "4k3/8/8/8/8/6N1/8/4K2q",
        hp: { e8: 5, g3: 1, e1: 5, h1: 2 },
        caption: "Your knight is down to its last hit point, and their queen is one hop away on h1.",
      },
      {
        placement: "4k3/8/8/8/8/8/8/4K3",
        hp: { e8: 5, e1: 5 },
        lastMove: "g3h1",
        caption:
          "Nxh1 — the queen comes off and the knight goes with it. A queen for a knight is still a trade worth making, but you paid the whole knight to make it.",
      },
    ],
  },
  {
    theme: "pick_the_right_attacker",
    concept:
      "When several pieces can make the same capture, classical chess asks which one you can most afford to lose. HP chess asks a second question first: which of them is still standing afterwards. A piece on its last hit point does not capture — it trades itself.",
    lookFor: "List every piece that can take, then cross off the ones on one hit point.",
    steps: [
      {
        placement: "4k3/8/8/3p4/8/8/6B1/3RK3",
        hp: { e8: 5, d5: 2, g2: 3, d1: 1, e1: 5 },
        caption: "Both the rook and the bishop can take on d5. The rook has one hit point left; the bishop has three.",
      },
      {
        placement: "4k3/8/8/3B4/8/8/8/3RK3",
        hp: { e8: 5, d5: 2, d1: 1, e1: 5 },
        lastMove: "g2d5",
        caption:
          "Send the bishop. It takes the pawn and stands on d5 with two hit points to spare — the rook would have taken the same pawn and left the board with it.",
      },
    ],
  },
  {
    theme: "spend_wisely",
    concept:
      "A legal capture is not automatically a good one. Spending a piece's last hit point costs you the whole piece, so a capture has to be priced against what it actually wins. Winning a pawn with a rook's final swing loses you four points of material to gain one.",
    lookFor: "If this capture would exhaust the attacker, compare the attacker's value with the target's — not with zero.",
    steps: [
      {
        placement: "4k3/p7/8/8/8/8/8/R3K3",
        hp: { e8: 5, a7: 2, a1: 1, e1: 5 },
        caption: "A free pawn on a7, and a rook that can reach it. The rook is on its last hit point.",
      },
      {
        placement: "4k3/8/8/8/8/8/8/4K3",
        hp: { e8: 5, e1: 5 },
        lastMove: "a1a7",
        caption:
          "Rxa7 trades a whole rook for a pawn. Nothing illegal happened and it is still a blunder — leave the pawn and keep the rook.",
      },
    ],
  },
  {
    theme: "dead_piece_walking",
    concept:
      "A piece on one hit point cannot threaten anything without dying for it. It still looks like an attacker on the board — the geometry is real — but carrying out the threat removes it too. Reading that correctly saves you from defending against nothing.",
    lookFor: "An enemy piece attacking yours with one heart left is making an offer, not a threat.",
    steps: [
      {
        placement: "4k3/8/8/5n2/3R4/8/8/4K3",
        hp: { e8: 5, f5: 1, d4: 4, e1: 5 },
        caption: "Their knight attacks your rook. It has one hit point.",
      },
      {
        placement: "4k3/8/8/8/8/8/8/4K3",
        hp: { e8: 5, e1: 5 },
        lastMove: "f5d4",
        caption:
          "If it takes, both pieces leave — a knight for a rook, in their favour by a little, but you were never obliged to move. The threat was hollow; spend the tempo elsewhere.",
      },
    ],
  },
  {
    theme: "chip_damage",
    concept:
      "On a defended square, a capture starts an exchange, and each capture in it spends an attacker's hit point. Classical exchange theory says take with your cheapest piece first. HP chess can reverse that: a piece on its last hit point removes the defender and vanishes in the same instant, so the recapture never happens.",
    lookFor: "Count the whole exchange, not the first capture — and check who is still alive at the end of it.",
    steps: [
      {
        placement: "4k3/8/3p4/4r3/2N5/6B1/8/4K3",
        hp: { e8: 5, d6: 2, e5: 4, c4: 1, g3: 3, e1: 5 },
        caption: "Their rook on e5 is defended by the d6 pawn. Your knight has one hit point; your bishop has three.",
      },
      {
        placement: "4k3/8/3p4/8/8/6B1/8/4K3",
        hp: { e8: 5, d6: 2, g3: 3, e1: 5 },
        lastMove: "c4e5",
        caption:
          "Nxe5 removes the rook and exhausts the knight at once, leaving e5 EMPTY — the pawn has nothing to recapture. Leading with the healthy bishop instead invites the recapture and costs you both pieces.",
      },
    ],
  },
  {
    theme: "mend_before_you_strike",
    concept:
      "Restoration items put hit points back. Buying one is not a move — it costs elixir and resolves before the move it rides with, in the same turn. So a piece that could not afford a capture a moment ago can afford it now, with no tempo lost.",
    lookFor: "When the right attacker is one heart short, price the heal before you give up on the capture.",
    steps: [
      {
        placement: "4k3/8/8/8/8/2r5/8/1N4K1",
        hp: { e8: 5, c3: 4, b1: 1, g1: 5 },
        caption: "Your knight can reach the rook on c3 — and on one hit point it would go down with it.",
      },
      {
        placement: "4k3/8/8/8/8/2r5/8/1N4K1",
        hp: { e8: 5, c3: 4, b1: 2, g1: 5 },
        caption: "Mend the knight first, for elixir. The cast is not your move, so the position is otherwise untouched.",
      },
      {
        placement: "4k3/8/8/8/8/2N5/8/6K1",
        hp: { e8: 5, c3: 1, g1: 5 },
        lastMove: "b1c3",
        caption: "Now Nxc3 wins the rook and the knight is still on the board with one hit point left.",
      },
    ],
  },
  {
    theme: "second_wind",
    concept:
      "An exhausted piece is not gone forever. Revive returns it to its home square with one hit point — enough for exactly one more capture. Like every cast it resolves before your move, so the piece it brings back can move the very same turn.",
    lookFor: "Check your empty home squares. A revived piece arrives with one heart, so plan the single swing it can still make.",
    steps: [
      {
        placement: "4k3/8/8/8/8/2r5/8/6K1",
        hp: { e8: 5, c3: 4, g1: 5 },
        caption: "Your knight exhausted itself earlier in the game. Its home square, b1, is empty.",
      },
      {
        placement: "4k3/8/8/8/8/2r5/8/1N4K1",
        hp: { e8: 5, c3: 4, b1: 1, g1: 5 },
        caption:
          "Revive puts it back on b1 with one hit point. Because the cast lands before your move, it can take on c3 immediately — and that capture will be its last.",
      },
    ],
  },
  {
    theme: "charmed_life",
    concept:
      "Enchantments change what a fight costs rather than what it looks like. Sword is the clearest case: it makes the next capture free, so a piece on its last hit point can take something and survive. The board does not move — the arithmetic does.",
    lookFor: "Before healing a piece, ask whether making one capture free would do the same job cheaper.",
    steps: [
      {
        placement: "4k3/8/8/8/8/2r5/8/1N4K1",
        hp: { e8: 5, c3: 4, b1: 1, g1: 5 },
        caption: "The same problem Mend solved: one hit point, and a rook on c3 worth taking.",
      },
      {
        placement: "4k3/8/8/8/8/2r5/8/1N4K1",
        hp: { e8: 5, c3: 4, b1: 1, g1: 5 },
        enchantments: { b1: ["SWORD"] },
        caption: "Sword, on the knight. Its next capture costs no hit point at all.",
      },
      {
        placement: "4k3/8/8/8/8/2N5/8/6K1",
        hp: { e8: 5, c3: 1, g1: 5 },
        lastMove: "b1c3",
        enchantments: { c3: [] },
        caption:
          "Nxc3, and the knight still has its hit point — the swing was free. Sword is spent; the knight is back to needing care.",
      },
    ],
  },
  {
    theme: "hold_the_square",
    concept:
      "Board effects belong to squares, not pieces, and they can be bought onto a square before any fight reaches it. Barricade is the blunt one: it walls a square off, and nothing passes through. It is the only item that genuinely cuts a line.",
    lookFor: "Find the one square a line has to pass through, and ask what it would cost to own it.",
    steps: [
      {
        placement: "r3k3/8/8/8/8/8/8/K7",
        hp: { a8: 4, e8: 5, a1: 5 },
        caption: "Their rook rakes the whole a-file, straight at your king.",
      },
      {
        placement: "r3k3/8/8/8/8/8/8/K7",
        hp: { a8: 4, e8: 5, a1: 5 },
        effects: { a4: "BARRICADE" },
        caption:
          "Barricade on a4 shuts the file. You did not have to find a piece to block with, and you did not spend your move to do it.",
      },
    ],
  },
  {
    theme: "set_the_trap",
    concept:
      "Some board effects are worth nothing until an enemy piece steps onto them — so the skill is baiting, not placing. Quicksand holds whoever enters it. Lay the ground first, leave the bait exactly where it is, and let them come to you.",
    lookFor: "Ask which square they WANT to enter, and make that square the trap — never the one they are avoiding.",
    steps: [
      {
        placement: "3r3k/8/8/8/8/8/8/3R2K1",
        hp: { d8: 4, h8: 5, d1: 4, g1: 5 },
        caption: "Their rook will happily take yours on d1. Walling d1 off would only protect bait you want taken.",
      },
      {
        placement: "3r3k/8/8/8/8/8/8/3R2K1",
        hp: { d8: 4, h8: 5, d1: 4, g1: 5 },
        effects: { d1: "QUICKSAND" },
        caption: "Quicksand on your own rook's square. The bait has not moved, and neither have you — a cast is not a move.",
      },
      {
        placement: "7k/8/8/8/8/8/8/3r2K1",
        hp: { h8: 5, d1: 3, g1: 5 },
        effects: { d1: "QUICKSAND" },
        lastMove: "d8d1",
        caption: "They take, and they stick. The rook is deep in your position and cannot leave the square it won.",
      },
    ],
  },
  {
    theme: "fork_on_a_budget",
    concept:
      "A fork threatens several pieces at once, but you can only collect as many prongs as you have hit points. A knight on one hit point forking two pieces wins exactly one of them, and goes down taking it. Stamina, not geometry, is what caps the payout.",
    lookFor: "Count the prongs, then count the forking piece's hearts. The smaller number is what you actually win.",
    steps: [
      {
        placement: "3r3k/5N2/8/8/8/8/8/6K1",
        hp: { d8: 4, h8: 5, f7: 1, g1: 5 },
        caption: "A family fork: the knight checks the king and hits the rook. It has one hit point.",
      },
      {
        placement: "7k/8/8/8/8/8/8/6K1",
        hp: { h8: 5, g1: 5 },
        lastMove: "f7d8",
        caption:
          "The king steps aside, you take the rook — and the knight is spent. One heart bought one prong. With two, or with a Sword, the same fork pays twice.",
      },
    ],
  },
  {
    theme: "sacrifice_and_discovery",
    concept:
      "This is the one place hit points ADD a tactic instead of taxing one. An attacker that spends its last hit point is removed before it is ever placed, so the square it captured on ends up EMPTY. Capture the blocker sitting on your own line and the line opens — where a healthy piece would simply have taken its place and kept it shut.",
    lookFor: "A line of yours blocked by an enemy piece, and an attacker of yours on exactly one heart.",
    steps: [
      {
        placement: "k7/8/8/2N5/p7/8/8/R5K1",
        hp: { a8: 5, c5: 1, a4: 2, a1: 4, g1: 5 },
        caption: "Their pawn on a4 blocks your rook's file. Your knight can take it, and the knight has one hit point.",
      },
      {
        placement: "k7/8/8/8/8/8/8/R5K1",
        hp: { a8: 5, a1: 4, g1: 5 },
        lastMove: "c5a4",
        caption:
          "Both pieces vanish and a4 is left empty — check down the file. A healthy knight would have taken the same pawn and stood on a4, keeping the file shut.",
      },
    ],
  },
  {
    theme: "pins_you_can_buy",
    concept:
      "Classically, pinning a piece needs geometry: a line, a target and something valuable behind it. Freeze needs none of that. It is an absolute pin you simply buy — the piece cannot move or attack for its next two turns, wherever it stands.",
    lookFor: "Identify the single piece holding their position together, and price freezing it instead of attacking it.",
    steps: [
      {
        placement: "4k3/8/6n1/4R3/8/8/8/4K3",
        hp: { e8: 5, g6: 4, e5: 4, e1: 5 },
        caption: "Their knight on g6 is the only piece attacking your rook, and the only defender of that corner.",
      },
      {
        placement: "4k3/8/6n1/4R3/8/8/8/4K3",
        hp: { e8: 5, g6: 4, e5: 4, e1: 5 },
        enchantments: { g6: ["FREEZE"] },
        caption:
          "Freeze it. No line to find and nothing to block — for its next two turns the knight cannot move or capture, which is long enough to pay for a mate in two.",
      },
    ],
  },
  {
    theme: "exhaustion_mate",
    concept:
      "A king runs out of hit points like anything else, and losing them loses the game — no checkmate required. So the mating idea is zugzwang with a twist: take away every flight square, leave exactly one legal move, and make that move a capture the king cannot afford.",
    lookFor: "A king on one heart whose only legal reply is to take something. Cover the flight squares, leave the bait undefended.",
    steps: [
      {
        placement: "7k/7R/8/5N2/8/8/B7/K7",
        hp: { h8: 1, h7: 4, f5: 4, a2: 3, a1: 5 },
        caption:
          "The rook on h7 gives check and is undefended. The bishop covers g8, the knight covers g7, and their king is on one hit point.",
      },
      {
        placement: "8/8/8/5N2/8/8/B7/K7",
        hp: { f5: 4, a2: 3, a1: 5 },
        lastMove: "h8h7",
        caption:
          "Kxh7 is the only legal move on the board — and it spends the king's last hit point. The king is exhausted and the game is over, with no checkmate anywhere in it.",
      },
    ],
  },
];

/** One lesson's worked example, or undefined if it has none yet. */
export function hpConceptFor(theme: string): HpConcept | undefined {
  return HP_CONCEPTS.find((concept) => concept.theme === theme);
}
