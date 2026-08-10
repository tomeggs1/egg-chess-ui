// What each Academy theme actually IS, in one sentence — shown in a theme card's
// tooltip.
//
// Why here and not a `description` column on academy_theme: this is presentation
// copy. It gets edited far more often than the catalogue does, a typo should not need
// a Flyway migration, the API stays unchanged, and the same strings are wanted later
// on the session view and the report card. The trade is that a theme added to the
// server without a line here renders no description — see themeCopy(), which returns
// undefined rather than throwing, so that degrades quietly.
//
// Keys are academy_theme.theme_key (V33). All 55 are covered: 28 opening families,
// 18 middlegame motifs, 9 endgame themes (5 material + 4 concepts).

import { Chess } from "chess.js";
import WhiteRook from "../assets/images/pieces/ElegantBlueGold/white-rook.webp";
import WhitePawn from "../assets/images/pieces/ElegantBlueGold/white-pawn.webp";
import WhiteBishop from "../assets/images/pieces/ElegantBlueGold/white-bishop.webp";
import WhiteQueen from "../assets/images/pieces/ElegantBlueGold/white-queen.webp";
import WhiteKnight from "../assets/images/pieces/ElegantBlueGold/white-knight.webp";

/**
 * Position diagrams, wired up by FILENAME rather than by an import per theme.
 *
 * Drop `<theme-key>.webp` into assets/images/academy-positions and it appears in that
 * theme's tooltip — no code change. With 55 possible diagrams arriving a few at a time,
 * an explicit import each would mean editing this file 55 times, and a typo'd key would
 * fail silently either way. `eager` so the URLs resolve at build time like any other
 * asset import; Vite still hashes and emits each one.
 *
 * WEBP ONLY, deliberately. The `.png` beside each one is the lossless source and must
 * not ship: an earlier version of this glob matched both, which emitted a 648 KB
 * uncut PNG into the bundle alongside its 33 KB cutout — and if the cutout step were
 * ever skipped, the shipped diagram would be the one with a white background. Failing
 * to appear is the safer failure.
 *
 * A name that matches no theme key is simply never looked up, so a stray file is
 * harmless. Matching no file is the normal case: the tooltip just omits the diagram.
 */
const POSITIONS: Record<string, string> = Object.fromEntries(
  Object.entries(
    import.meta.glob<{ default: string }>("../assets/images/academy-positions/*.webp", { eager: true }),
  ).map(([path, mod]) => [path.replace(/^.*\/(.+)\.webp$/, "$1"), mod.default]),
);

/**
 * The board position an opening's move order reaches, as a FEN placement field.
 *
 * DERIVED from `moves`, not authored. The tooltip shows the move order and the diagram
 * together, so a hand-written FEN would be a second copy of the same fact that could
 * silently disagree with it — "1.e4 c5" beside a board showing something else. chess.js
 * is already a dependency (it backs openings.json), and parsing 28 four-ply PGNs at
 * module load is not measurable.
 *
 * Openings are the only themes with a `moves` line, so this is also what decides which
 * themes get a live board instead of a raster diagram.
 *
 * A move string chess.js cannot read yields no placement rather than throwing: the
 * tooltip then just omits the diagram, which is how every other missing piece of copy
 * behaves here.
 */
function placementFor(moves: string): string | undefined {
  try {
    const game = new Chess();
    game.loadPgn(moves);
    return game.fen().split(" ")[0];
  } catch {
    return undefined;
  }
}

export interface AcademyThemeCopy {
  /** One sentence: what the theme is, or what it teaches. */
  blurb: string;
  /**
   * Opening move order, e.g. "1.e4 c5". Openings only.
   *
   * Hand-written, NOT generated: openings.json is keyed by board placement and stores
   * only {eco, name}, and the source TSVs its builder read are no longer in the repo.
   * Reconstructing a move order from a placement would mean searching backwards
   * through the tree for 28 strings that are faster to type than to derive.
   *
   * Each is the shortest line that defines the family, so a reader can play it out.
   */
  moves?: string;
  /**
   * Illustration for the tooltip. Only where a picture genuinely says something the
   * sentence does not — which in practice means the five material endgames, where the
   * theme IS a piece. Motifs are deliberately bare: there is no honest glyph for
   * "Quiet Move", and a decorative one would imply a meaning it does not have.
   */
  image?: string;
  /**
   * A board diagram showing the theme — a motif caught in the act.
   *
   * NOT set in the table below: it is resolved from the filename, so adding a diagram
   * means adding a file. See POSITIONS.
   */
  position?: string;
  /**
   * FEN placement field for a live-rendered board, derived from `moves`. Set for every
   * opening and nothing else. See placementFor.
   */
  placement?: string;
}

const COPY: Readonly<Record<string, AcademyThemeCopy>> = {
  // ---------------------------------------------------------------------------
  // Opening Hall — 28 families. Blurbs say what the opening is TRYING to do,
  // since that is what changes how you play the resulting puzzles.
  // ---------------------------------------------------------------------------
  "sicilian-defense": {
    moves: "1.e4 c5",
    blurb: "Black answers on the wing instead of the centre, taking an unbalanced game and playing to win.",
  },
  "french-defense": {
    moves: "1.e4 e6",
    blurb: "Black builds a solid wall and strikes at the centre with d5, accepting a cramped bishop for structure.",
  },
  "caro-kann-defense": {
    moves: "1.e4 c6",
    blurb: "Like the French, but the bishop stays free — a sound, low-risk answer to 1.e4.",
  },
  "italian-game": {
    moves: "1.e4 e5 2.Nf3 Nc6 3.Bc4",
    blurb: "Fast, natural development aimed straight at f7, the weakest point in Black's camp.",
  },
  "queens-pawn-game": {
    moves: "1.d4",
    blurb: "The quieter first move: a slow squeeze for space rather than an immediate fight.",
  },
  "scandinavian-defense": {
    moves: "1.e4 d5",
    blurb: "Black challenges the centre at once and accepts an early queen trip to recapture.",
  },
  "scotch-game": {
    moves: "1.e4 e5 2.Nf3 Nc6 3.d4",
    blurb: "White breaks the centre open on move three, trading structure for fast, free pieces.",
  },
  "queens-gambit-declined": {
    moves: "1.d4 d5 2.c4 e6",
    blurb: "Black props up d5 rather than taking the pawn — the classical, most solid way to meet 1.d4.",
  },
  "english-opening": {
    moves: "1.c4",
    blurb: "A flank opening: White fights for d5 from the side before committing the centre pawns.",
  },
  "indian-defense": {
    moves: "1.d4 Nf6",
    blurb: "Black delays the centre pawns, developing first and striking once White has committed.",
  },
  "kings-gambit-accepted": {
    moves: "1.e4 e5 2.f4 exf4",
    blurb: "White gives up a pawn to rip open the f-file and hunt the king — the sharpest of the old gambits.",
  },
  "ruy-lopez": {
    moves: "1.e4 e5 2.Nf3 Nc6 3.Bb5",
    blurb: "The bishop presses the knight defending e5, starting the deepest theory in chess.",
  },
  "zukertort-opening": {
    moves: "1.Nf3",
    blurb: "A flexible knight move that keeps every pawn structure available for one more turn.",
  },
  "kings-pawn-game": {
    moves: "1.e4 e5",
    blurb: "The oldest symmetric fight: both sides claim the centre and open lines immediately.",
  },
  "vienna-game": {
    moves: "1.e4 e5 2.Nc3",
    blurb: "White prepares f4 behind the knight, aiming for a gambit attack without committing yet.",
  },
  "philidor-defense": {
    moves: "1.e4 e5 2.Nf3 d6",
    blurb: "Black defends e5 with a pawn, choosing a cramped but resilient set-up.",
  },
  "bishops-opening": {
    moves: "1.e4 e5 2.Bc4",
    blurb: "The bishop takes aim at f7 before the knights come out, sidestepping the main lines.",
  },
  "kings-gambit-declined": {
    moves: "1.e4 e5 2.f4 Bc5",
    blurb: "Black refuses the pawn and punishes the weakened diagonal into White's king instead.",
  },
  "pirc-defense": {
    moves: "1.e4 d6 2.d4 Nf6 3.Nc3 g6",
    blurb: "Black hands over the centre, then attacks it from a distance with a fianchettoed bishop.",
  },
  "modern-defense": {
    moves: "1.e4 g6",
    blurb: "The bishop goes to g7 before anything else — maximum flexibility, at the cost of space.",
  },
  "alekhine-defense": {
    moves: "1.e4 Nf6",
    blurb: "Black provokes White's pawns forward, planning to prove the advance overextended.",
  },
  "nimzowitsch-defense": {
    moves: "1.e4 Nc6",
    blurb: "An offbeat first move that hits d4 and steers the game away from theory at once.",
  },
  "queens-gambit-accepted": {
    moves: "1.d4 d5 2.c4 dxc4",
    blurb: "Black takes the pawn and gives up the centre, betting on quick freeing moves to hold it or return it.",
  },
  "slav-defense": {
    moves: "1.d4 d5 2.c4 c6",
    blurb: "Black holds d5 with a pawn and keeps the light-squared bishop's diagonal open.",
  },
  "benoni-defense": {
    moves: "1.d4 c5",
    blurb: "Black concedes central space for a queenside pawn majority and long-term counterplay.",
  },
  "englund-gambit": {
    moves: "1.d4 e5",
    blurb: "A pawn thrown in on move one for fast development — dubious, but dangerous unprepared.",
  },
  "bird-opening": {
    moves: "1.f4",
    blurb: "White claims e5 from the flank, accepting a slightly loose king for the space.",
  },
  "petrovs-defense": {
    moves: "1.e4 e5 2.Nf3 Nf6",
    blurb: "Black ignores the threat and counter-attacks e4 — symmetry, met with symmetry.",
  },

  // ---------------------------------------------------------------------------
  // Middlegame Grounds — 18 motifs. These are the tactical patterns themselves,
  // so the blurb defines the pattern rather than describing a plan.
  // ---------------------------------------------------------------------------
  "kingside-attack": {
    blurb: "Massing pieces and pawns against the castled king until something breaks.",
  },
  sacrifice: {
    blurb: "Giving up material on purpose, because what you get back is worth more than what you spent.",
  },
  fork: {
    blurb: "One piece attacking two targets at once, so only one of them can be saved.",
  },
  pin: {
    blurb: "A piece that cannot move without exposing something more valuable behind it.",
  },
  "discovered-attack": {
    blurb: "Moving one piece out of the way to unleash the attack of another behind it.",
  },
  attraction: {
    blurb: "Luring a piece — usually the king — onto a square where a tactic already waits.",
  },
  deflection: {
    blurb: "Forcing a defender to abandon the square or piece it was holding.",
  },
  "exposed-king": {
    blurb: "Punishing a king with no cover left, where checks come faster than defences.",
  },
  "hanging-piece": {
    blurb: "Spotting the piece that is simply undefended, before your opponent does.",
  },
  "queenside-attack": {
    blurb: "Pressing on the a-, b- and c-files, usually with a pawn majority behind it.",
  },
  "discovered-check": {
    blurb: "A discovered attack where the piece revealed gives check — so the reply is forced.",
  },
  clearance: {
    blurb: "Vacating a square or line, often with a sacrifice, so another piece can use it.",
  },
  "advanced-pawn": {
    blurb: "A pawn deep in enemy territory that has become the most dangerous piece on the board.",
  },
  intermezzo: {
    blurb: "The in-between move — inserting a bigger threat before making the expected reply.",
  },
  "trapped-piece": {
    blurb: "A piece with no safe squares left, which can be hunted down at leisure.",
  },
  "double-check": {
    blurb: "Two pieces checking at once. Nothing can block or capture both, so the king must move.",
  },
  skewer: {
    blurb: "A pin in reverse: the valuable piece is in front, and moving it loses what stood behind.",
  },
  "capturing-defender": {
    blurb: "Removing the guard, so the piece it was protecting falls next.",
  },

  // ---------------------------------------------------------------------------
  // Endgame Chamber — 5 material + 4 concepts. The material five carry a piece
  // image, because the theme IS that piece.
  // ---------------------------------------------------------------------------
  "rook-endgame": {
    image: WhiteRook,
    blurb: "The most common endgame of all: activity and cut-off files matter more than a pawn.",
  },
  "pawn-endgame": {
    image: WhitePawn,
    blurb: "Kings and pawns only, where a single tempo decides the game.",
  },
  "bishop-endgame": {
    image: WhiteBishop,
    blurb: "Long diagonals — including the endings a wrong bishop cannot win.",
  },
  "queen-endgame": {
    image: WhiteQueen,
    blurb: "Endless checks and long forks, where king safety still decides who promotes first.",
  },
  "knight-endgame": {
    image: WhiteKnight,
    blurb: "Short-range pieces and slow manoeuvres, where a knight cannot lose a tempo.",
  },
  promotion: {
    blurb: "Converting a pawn into a piece — and the tactics that clear its final square.",
  },
  zugzwang: {
    blurb: "Being forced to move when every move loses. The whole point is that passing is illegal.",
  },
  "defensive-move": {
    blurb: "Finding the one move that holds a position the engine says should already be lost.",
  },
  "quiet-move": {
    blurb: "No check, no capture, no threat — just the move that makes everything else work.",
  },
};

/**
 * The copy for a theme, or undefined if there is neither a written line nor a diagram
 * for that key.
 *
 * `position` is merged in here rather than stored in COPY, so a diagram can arrive
 * before its sentence is written (and vice versa) without either being blocked on the
 * other.
 */
export function themeCopy(themeKey: string): AcademyThemeCopy | undefined {
  const copy = COPY[themeKey];
  const position = POSITIONS[themeKey];
  if (!copy) {
    return position ? { blurb: "", position } : undefined;
  }
  const placement = copy.moves ? placementFor(copy.moves) : undefined;
  return { ...copy, ...(position ? { position } : {}), ...(placement ? { placement } : {}) };
}
