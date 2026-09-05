import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  acceptDraw,
  claimTimeout,
  declineDraw,
  getGame,
  hintGame,
  offerDraw,
  resignGame,
  submitMove,
  undoGame,
  type GameHint,
  type GameState,
  type SubmitMove,
} from "../api/games";
import { parsePlacement, toPlacement } from "../board/fen";
import { useInvalidateGems } from "./useGems";

export const gameKeys = {
  all: ["game"] as const,
  detail: (id: string) => [...gameKeys.all, id] as const,
};

/**
 * Never let the board go backwards — except when the server actually sent it
 * backwards on purpose.
 *
 * Three writers race for this cache entry: the STOMP broadcast, the response to
 * your own move, and the reconnect refetch. They can land out of order — a bot
 * replies in tens of milliseconds, so its ply-12 broadcast routinely arrives
 * before the ply-11 response to the move that caused it. Whichever lands last
 * used to win, which stranded the UI on an older position showing "Waiting for
 * opponent" while the server had long since moved on.
 *
 * Ply count is the version number. Equal plies means something changed that
 * isn't a move (a draw offer, a resignation), so the newer state wins — except
 * that a finished game never reverts to an active one.
 *
 * Undo breaks the "moves only grow" assumption on purpose: it's the one
 * mutation whose whole point is a shorter history. `undosUsed` ticking up is
 * the signal that a shrink is real rather than a stale message — every genuine
 * undo increments it, so a smaller move count paired with a higher undosUsed
 * is accepted, and a smaller move count at the SAME undosUsed is still treated
 * as a stale straggler and rejected as before.
 */
function keepNewer(prev: GameState | undefined, next: GameState): GameState {
  if (!prev) return next;
  const undone = next.undosUsed > prev.undosUsed;
  if (!undone && next.moves.length < prev.moves.length) return prev;
  if (!undone && next.moves.length === prev.moves.length && prev.status !== "ACTIVE" && next.status === "ACTIVE") {
    return prev;
  }
  return next;
}

/** Live game state; kept fresh by the STOMP subscription (see useGameChannel). */
export function useGame(id: string) {
  return useQuery({
    queryKey: gameKeys.detail(id),
    queryFn: () => getGame(id),
    enabled: !!id,
    // Runs for fetch results AND setQueryData, so it guards every writer at once
    // rather than each call site having to remember.
    structuralSharing: (prev, next) => keepNewer(prev as GameState | undefined, next as GameState),
  });
}

/**
 * Where the piece lands, computed locally so it moves the instant you release it
 * rather than after a round trip.
 *
 * <p>A rendering approximation, not a rules engine: the server still validates
 * and its reply overwrites this a few hundred milliseconds later. Castling and en
 * passant are handled because getting them wrong is *visible* — a rook that jumps
 * late, a pawn that lingers — while everything else is a plain relocate.
 */
function optimisticPlacement(placement: string, move: SubmitMove): string {
  const pieces = parsePlacement(placement);
  const mover = pieces.find((p) => p.file === move.fromFile && p.rank === move.fromRank);
  if (!mover) return placement;

  const files = Math.abs(move.toFile - move.fromFile);
  const occupant = pieces.find((p) => p.file === move.toFile && p.rank === move.toRank);

  // En passant: a pawn steps diagonally onto an empty square, so the pawn it
  // takes is beside the destination rather than on it.
  const enPassant =
    mover.type === "pawn" && files === 1 && !occupant
      ? pieces.find((p) => p.file === move.toFile && p.rank === move.fromRank && p.color !== mover.color)
      : undefined;

  // Castling: the king travels more than one file, and the rook it passes comes
  // with it. The rook is the mover's own, on the far side in that direction.
  let rook: (typeof pieces)[number] | undefined;
  let rookTo = 0;
  if (mover.type === "king" && files > 1) {
    const towardKingside = move.toFile > move.fromFile;
    const candidates = pieces.filter(
      (p) =>
        p.type === "rook" &&
        p.color === mover.color &&
        p.rank === move.fromRank &&
        (towardKingside ? p.file > move.fromFile : p.file < move.fromFile),
    );
    rook = towardKingside
      ? candidates.sort((a, b) => b.file - a.file)[0]
      : candidates.sort((a, b) => a.file - b.file)[0];
    rookTo = towardKingside ? move.toFile - 1 : move.toFile + 1;
  }

  const next = pieces
    .filter((p) => p !== occupant || p.color === mover.color)
    .filter((p) => p !== enPassant)
    .map((p) => {
      if (p === mover) {
        return {
          ...p,
          file: move.toFile,
          rank: move.toRank,
          type: (move.promotion as typeof p.type) ?? p.type,
        };
      }
      if (rook && p === rook) return { ...p, file: rookTo };
      return p;
    });
  return toPlacement(next);
}

export function useSubmitMove(id: string) {
  const queryClient = useQueryClient();
  return useMutation<GameState, Error, SubmitMove, { previous?: GameState }>({
    mutationFn: (move) => submitMove(id, move),
    // Show the move at once. Deliberately does NOT append to `moves`: ply count is
    // the version number keepNewer compares on, so leaving it alone keeps this
    // state interchangeable with the server's and — crucially — lets a rollback
    // through, which a shorter history would be rejected as stale.
    onMutate: async (move) => {
      await queryClient.cancelQueries({ queryKey: gameKeys.detail(id) });
      const previous = queryClient.getQueryData<GameState>(gameKeys.detail(id));
      if (previous) {
        queryClient.setQueryData<GameState>(gameKeys.detail(id), {
          ...previous,
          placement: optimisticPlacement(previous.placement, move),
          sideToMove: previous.sideToMove === "white" ? "black" : "white",
          // No legal moves until the server answers, so a second move can't be
          // started against a position that hasn't been confirmed.
          legalMoves: [],
        });
      }
      return { previous };
    },
    onSuccess: (state) => queryClient.setQueryData(gameKeys.detail(id), state),
    // A rejected move (illegal / not your turn / stale) means our view drifted —
    // put the board back, then resync from the server.
    onError: (_error, _move, context) => {
      if (context?.previous) {
        queryClient.setQueryData(gameKeys.detail(id), context.previous);
      }
      queryClient.invalidateQueries({ queryKey: gameKeys.detail(id) });
    },
  });
}

/**
 * Reveal the next hint level. Invalidates gems on success because the charge
 * happens server-side, so the balance in the nav rail would otherwise be stale
 * until something else refreshed it.
 */
export function useHint(id: string) {
  const invalidateGems = useInvalidateGems();
  return useMutation<GameHint, Error, void>({
    mutationFn: () => hintGame(id),
    onSuccess: invalidateGems,
  });
}

export function useResign(id: string) {
  const queryClient = useQueryClient();
  return useMutation<GameState, Error, void>({
    mutationFn: () => resignGame(id),
    onSuccess: (state) => queryClient.setQueryData(gameKeys.detail(id), state),
  });
}

/** Take back the player's last move and the bot's reply to it (bot games only). */
export function useUndo(id: string) {
  const queryClient = useQueryClient();
  return useMutation<GameState, Error, void>({
    mutationFn: () => undoGame(id),
    onSuccess: (state) => queryClient.setQueryData(gameKeys.detail(id), state),
  });
}

export function useClaimTimeout(id: string) {
  const queryClient = useQueryClient();
  return useMutation<GameState, Error, void>({
    mutationFn: () => claimTimeout(id),
    onSuccess: (state) => queryClient.setQueryData(gameKeys.detail(id), state),
  });
}

/** Draw offer / response mutations (offer, accept, decline share this shape). */
function useDrawMutation(id: string, action: (id: string) => Promise<GameState>) {
  const queryClient = useQueryClient();
  return useMutation<GameState, Error, void>({
    mutationFn: () => action(id),
    onSuccess: (state) => queryClient.setQueryData(gameKeys.detail(id), state),
  });
}

export const useOfferDraw = (id: string) => useDrawMutation(id, offerDraw);
export const useAcceptDraw = (id: string) => useDrawMutation(id, acceptDraw);
export const useDeclineDraw = (id: string) => useDrawMutation(id, declineDraw);
