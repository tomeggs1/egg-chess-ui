// Elixir target-picking rules, shared between the live game and HP puzzles —
// extracted from GamePage when the puzzle solve page needed the exact same
// logic. Mirrors the server's own guards in Engine.applyItem (own-piece,
// non-king), so a click the board highlights as valid is a click the server
// will actually accept.
import type { PlacedPiece } from "./fen";
import { uciFrom, type Square } from "./uci";
import type { ExhaustedPieceDto } from "../api/games";
import type { ElixirItemDef } from "../data/elixirItems";
import type { PieceColor } from "../data/pieceThemes";

/**
 * Which squares are legal next picks for `item`'s remaining target(s), given
 * the current board and — for Revive specifically — the caster's own
 * exhausted pieces. Board Effects aren't castable yet in every caller (a
 * puzzle has no board-effect state to show), but the targeting rules
 * themselves are modeled here regardless so the function is one source of
 * truth for the whole catalog.
 */
export function elixirValidTargets(
  item: ElixirItemDef,
  board: PlacedPiece[],
  myColor: PieceColor,
  exhausted: ExhaustedPieceDto[],
  alreadyPicked: Square[],
  boardWidth: number,
  boardHeight: number,
): Square[] {
  const isPicked = (f: number, r: number) => alreadyPicked.some((p) => p.file === f && p.rank === r);
  const isFullHp = (p: PlacedPiece) => p.currentHp != null && p.maxHp != null && p.currentHp >= p.maxHp;
  switch (item.code) {
    case "MEND":
    case "REJUVENATE":
      // A piece already at full HP has nothing for either to restore.
      return board
        .filter((p) => p.color === myColor && p.type !== "king" && !isPicked(p.file, p.rank) && !isFullHp(p))
        .map((p) => ({ file: p.file, rank: p.rank }));
    case "TRANSFUSION":
      // The source (1st pick) gives away 1 HP and can't drop below the
      // floor of 1, so it needs at least 2 now. The destination (2nd pick)
      // follows Mend/Rejuvenate's rule: nothing to gain if already full.
      return board
        .filter(
          (p) =>
            p.color === myColor &&
            p.type !== "king" &&
            !isPicked(p.file, p.rank) &&
            (alreadyPicked.length === 0 ? (p.currentHp ?? 0) > 1 : !isFullHp(p)),
        )
        .map((p) => ({ file: p.file, rank: p.rank }));
    case "REVIVE":
      return exhausted
        .filter((e) => e.color === myColor)
        .map((e) => uciFrom(e.homeSquare))
        // The home square must actually be empty — another piece may have
        // since moved there.
        .filter((sq) => !isPicked(sq.file, sq.rank) && !board.some((p) => p.file === sq.file && p.rank === sq.rank));
    // Enchantments: own non-king piece, same as Mend/Rejuvenate/Transfusion —
    // no king-targeting (locked decision), and no HP-based filter since none
    // of these five care about current HP. Recasting an already-enchanted
    // piece is allowed (refreshes it server-side), so it isn't excluded here.
    case "SWORD":
    case "SHIELD":
    case "VENGEANCE":
    case "WARD":
    case "IMMUNITY":
      return board
        .filter((p) => p.color === myColor && p.type !== "king" && !isPicked(p.file, p.rank))
        .map((p) => ({ file: p.file, rank: p.rank }));
    // Board Effects (the 5 square-targeted ones): any EMPTY square is a
    // legal target — no ownership rule (unlike Restoration/Enchantments),
    // but the square must be unoccupied, matching the server's own
    // applyItem dispatch — these mark terrain, not a piece.
    case "POISON":
    case "BARRICADE":
    case "QUICKSAND":
    case "SANCTUARY":
    case "HEALING_RUNE": {
      const out: Square[] = [];
      for (let r = 0; r < boardHeight; r++) {
        for (let f = 0; f < boardWidth; f++) {
          if (!isPicked(f, r) && !board.some((p) => p.file === f && p.rank === r)) out.push({ file: f, rank: r });
        }
      }
      return out;
    }
    // Freeze: the 6th Board Effect, but piece- rather than square-targeted —
    // mirrors the Enchantments case above with ownership flipped (an
    // opponent's non-king piece, not the caster's own).
    case "FREEZE":
      return board
        .filter((p) => p.color !== myColor && p.type !== "king" && !isPicked(p.file, p.rank))
        .map((p) => ({ file: p.file, rank: p.rank }));
    default:
      return [];
  }
}
