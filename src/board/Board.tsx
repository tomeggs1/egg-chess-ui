import { Box } from "@mui/material";
import { keyframes } from "@emotion/react";
import { useEffect, useMemo, useRef, useState } from "react";
import { usePieceTheme } from "../pieces/PieceThemeContext";
import { pieceSrc } from "../data/pieceAssets";
import { pieceHeightRatio, type PieceColor } from "../data/pieceThemes";
import { parsePlacement, STANDARD_START, type PlacedPiece } from "./fen";
import { useBoardTheme } from "./BoardThemeContext";
import { BoardDecals } from "./BoardDecals";
import { BoardSeams } from "./BoardSeams";
import { boardTileSrc, boardVariantCount, boardDecals } from "../data/boardAssets";
import { tileVariant, tileRotation, squaresFor } from "../data/boardThemes";
import type { MoveTarget } from "./moves";
import { ACCENT_DECOR, COLOR_ERROR, COLOR_ERROR_TRANSPARENT, CTA_PRIMARY } from "../constants";

/** An arrow drawn from one square to another (e.g. a suggested move). */
export interface BoardArrow {
  from: { file: number; rank: number };
  to: { file: number; rank: number };
  /** Stroke/fill color (edge color: green favors mover, red against). */
  color: string;
  /** 1-based rank, shown as a badge at the arrowhead. */
  rank: number;
}

interface BoardProps {
  /** FEN placement field (or full FEN). Defaults to the standard start. */
  position?: string;
  /** Which side is at the bottom. */
  orientation?: PieceColor;
  /** Show file/rank labels along the edges. */
  showCoordinates?: boolean;
  /** Max size of a single square in px (board caps at 8×). Squares shrink below this on narrow screens. */
  maxSquareSize?: number;
  /**
   * Stone border thickness in px. Defaults to FRAME_PAD, which is tuned for a
   * full-size board; pass a smaller value when rendering a small diagram, or the
   * border dominates it. The corner radius scales with it.
   */
  framePad?: number;
  /** The currently selected square (highlighted), or null. */
  selectedSquare?: { file: number; rank: number } | null;
  /** The king square to flag as in check, or null. */
  checkSquare?: { file: number; rank: number } | null;
  /** A move to preview (from/to squares outlined), or null. Used for suggestions. */
  hintMove?: { from: { file: number; rank: number }; to: { file: number; rank: number } } | null;
  /** The most recent move's from/to squares, tinted so the last move is visible. */
  lastMove?: { from: { file: number; rank: number }; to: { file: number; rank: number } } | null;
  /** When set (a finished game), the frame fades from gray to this gradient —
   *  a win/loss/draw accent. Left unset for active games (the gray stone frame). */
  outcomeAccent?: string | null;
  /** Suggestion arrows to draw over the board (top explorer moves). */
  arrows?: BoardArrow[];
  /** Red "beam" arrows from each checking piece to the king in check. */
  checkBeams?: Array<{ from: { file: number; rank: number }; to: { file: number; rank: number } }>;
  /** Squares to mark as available moves/captures for the selection. */
  moveTargets?: MoveTarget[];
  /** Called with the clicked square. Presence makes squares interactive. */
  onSquareClick?: (file: number, rank: number) => void;
  /** Which occupied squares a drag may start from. Defaults to any piece —
   *  pass the caller's "is this mine, is it my turn" rule so players can't lift
   *  pieces they aren't allowed to move (it would only snap back). */
  canDragFrom?: (file: number, rank: number) => boolean;
  /** Pieces with stable ids — enables smooth square-to-square animation. Falls
   *  back to parsing `position` (no animation) when omitted. */
  pieces?: PlacedPiece[];
}

// Pulsing red glow at the base of a king in check.
const checkPulse = keyframes`
  0%, 100% { opacity: 0.35; transform: translateX(-50%) scale(0.85); }
  50% { opacity: 0.9; transform: translateX(-50%) scale(1.1); }
`;

// Draw-in for the check beam: with each line's stroke-dashoffset seeded to its
// full length (hidden), animating it to 0 grows the beam from the attacker to
// the king. `from` is implicit (the seeded attribute), so no per-line CSS var.
const beamGrow = keyframes`
  to { stroke-dashoffset: 0; }
`;

// Square colors now come from the active board theme (see squaresFor). Each
// theme supplies flat fills plus an optional diagonal sheen — a hair lighter at
// the top-left, darker at the bottom-right — so the board reads as a subtly lit
// surface rather than flat color.
// Faint procedural grain (SVG turbulence, no asset file) for a bit of material.
const NOISE =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='120' height='120'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='2' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E\")";
const FILE_LETTERS = "abcdefgh";
// King fills this share of a square's height; other pieces scale down from it.
const KING_HEIGHT_PCT = 94;
// Square-canvas sprite sets (theme.squareCanvas) fill this share of the cell,
// centered. Near-full since their art already includes internal padding.
const SQUARE_CANVAS_FILL_PCT = 96;
// Carved-stone frame: a raised surround that reads as a physical board edge.
// Deliberately low-chroma so it doesn't fight any board theme (grass/sand,
// slate, green) — but WARM rather than the cool grey it used to be, which was
// the one cool element left on an otherwise warm-stone page.
// px of stone border around the playfield, at full size. Overridable, because it is a
// FIXED number rather than a share of the board: at the ~23px squares the Academy's
// theme tooltips use, a 16px border is 9% of the board on every side instead of the 2.5%
// it is on a 640px board, and the diagram reads as a frame with a board inside it.
const FRAME_PAD = 16;
/** Corner radius at the default FRAME_PAD; scaled with it so a small board is not blobby. */
const FRAME_RADIUS = 16;
// Diagonal bevel: lit stone at the top-left → shadowed at the bottom-right.
const STONE_FRAME_BG = "linear-gradient(150deg, #6f665a 0%, #554d43 52%, #3f3830 100%)";
const FRAME_SHADOW = [
  "inset 0 2px 1px rgba(255,255,255,0.18)", // top inner bevel highlight
  "inset 0 -5px 9px rgba(0,0,0,0.5)", // bottom inner shadow (raised look)
  "0 0 0 1px rgba(0,0,0,0.55)", // crisp outer edge so it reads on a dark page
  "0 16px 34px rgba(0,0,0,0.5)", // grounding drop shadow
].join(", ");
// Pointer travel (px) before a press turns from a click into a drag. Below it,
// the gesture stays a click so a slightly-shaky tap still selects.
const DRAG_THRESHOLD_PX = 5;
// The lifted piece grows a touch and casts a longer shadow while in hand.
const DRAG_SCALE = 1.08;
// How long a dropped piece may sit on its destination before the position has
// caught up. Only reached when no position update arrives at all — e.g. the
// server rejected the move and the placement came back byte-identical, leaving
// nothing to re-render off. Long enough to cover a normal round trip.
const DROP_PIN_TIMEOUT_MS = 2000;
const GRID_RING = [
  "0 0 0 3px #37312a", // dark stone trim ring (warm, matching the frame)
  "0 0 0 4px rgba(0,0,0,0.5)", // thin dark line just outside the trim
  "inset 0 0 0 2px rgba(0,0,0,0.28)", // inner edge for the squares
].join(", ");

/**
 * A presentational chess board. Given a position and orientation it renders an
 * 8×8 grid and the pieces (using the active piece theme). It knows nothing about
 * turns, move legality, or where the position came from — rules layer on top.
 *
 * Input is reported purely as onSquareClick(file, rank). Both supported gestures
 * reduce to it: click a piece then click a destination, or drag the piece to the
 * destination (which fires the same origin-then-destination pair). Callers need
 * only the one handler to get both.
 */
export function Board({
  position = STANDARD_START,
  orientation = "white",
  showCoordinates = true,
  maxSquareSize = 80,
  framePad = FRAME_PAD,
  selectedSquare = null,
  checkSquare = null,
  hintMove = null,
  lastMove = null,
  outcomeAccent = null,
  arrows = [],
  checkBeams = [],
  moveTargets,
  onSquareClick,
  canDragFrom,
  pieces,
}: BoardProps) {
  const { theme } = usePieceTheme();
  const { theme: boardTheme } = useBoardTheme();
  const squares = squaresFor(boardTheme);
  const boardVariants = boardVariantCount(boardTheme);
  const decals = boardDecals(boardTheme);

  const targetKind = useMemo(() => {
    const map = new Map<string, MoveTarget["kind"]>();
    for (const t of moveTargets ?? []) map.set(`${t.file},${t.rank}`, t.kind);
    return map;
  }, [moveTargets]);

  const occupant = useMemo(() => {
    const map = new Map<string, ReturnType<typeof parsePlacement>[number]>();
    for (const piece of parsePlacement(position)) map.set(`${piece.file},${piece.rank}`, piece);
    return map;
  }, [position]);

  // Prefer the id-carrying pieces (animated); fall back to the parsed position.
  const pieceList: PlacedPiece[] = pieces ?? Array.from(occupant.values());

  // Top→bottom rows and left→right columns depend on orientation.
  const ranks = orientation === "white" ? [7, 6, 5, 4, 3, 2, 1, 0] : [0, 1, 2, 3, 4, 5, 6, 7];
  const files = orientation === "white" ? [0, 1, 2, 3, 4, 5, 6, 7] : [7, 6, 5, 4, 3, 2, 1, 0];
  const bottomRank = ranks[7];
  const firstFile = files[0];

  // ── Drag to move ────────────────────────────────────────────────────────
  // Click-to-move is the baseline and is untouched. Dragging layers on top by
  // synthesizing the SAME two onSquareClick calls the click path makes — the
  // origin on drag start, the destination on drop — so legality, promotion,
  // castling and en passant behave identically whichever input is used.
  //
  // Pointer events (not HTML5 drag-and-drop) so mouse, touch and pen share one
  // path, and pointer capture keeps the drag alive outside the board.
  const playfieldRef = useRef<HTMLDivElement | null>(null);
  // Live drag bookkeeping lives in a ref: following the pointer must not
  // re-render 64 cells per frame, so the lifted piece is transformed
  // imperatively. React state only carries what styling depends on (below).
  const dragRef = useRef<{
    pointerId: number;
    from: { file: number; rank: number };
    /** Id of the piece being lifted, when the caller supplies stable ids. */
    pieceId?: string;
    startX: number;
    startY: number;
    /** Whether this square is even allowed to be lifted. */
    canDrag: boolean;
    /** Set once the pointer passes the threshold — a click until then. */
    active: boolean;
  } | null>(null);
  // The square being dragged from, or null. Changes once per drag, so the
  // re-render it triggers is cheap.
  const [dragFrom, setDragFrom] = useState<{ file: number; rank: number } | null>(null);
  // A piece released onto `to` whose move the position hasn't applied yet.
  //
  // Callers that commit through a server (the live game) don't update the
  // position until the response lands. Without this the piece would spring back
  // to `from` on release and only slide to `to` a beat later. Instead it is held
  // where it was dropped, so when the position catches up the slot is already
  // there and the piece never visibly moves at all.
  //
  // Held declaratively (not as an inline style like the live drag) because it
  // changes at most twice per move: the pin must be released in the SAME commit
  // that moves the slot, which only React can guarantee.
  const [pinnedDrop, setPinnedDrop] = useState<{
    pieceId: string;
    from: { file: number; rank: number };
    to: { file: number; rank: number };
  } | null>(null);

  const pieceAt = (file: number, rank: number) => pieceList.find((p) => p.file === file && p.rank === rank);

  const isDraggable = (file: number, rank: number) =>
    onSquareClick != null && pieceAt(file, rank) != null && (canDragFrom?.(file, rank) ?? true);

  // Let go of a pinned piece once the position has moved it (the pin becomes
  // redundant, and that render is visually identical), or if nothing ever
  // arrives to move it.
  useEffect(() => {
    if (!pinnedDrop) return;
    const piece = pieceList.find((p) => p.id === pinnedDrop.pieceId);
    if (!piece || piece.file !== pinnedDrop.from.file || piece.rank !== pinnedDrop.from.rank) {
      setPinnedDrop(null);
      return;
    }
    const t = window.setTimeout(() => setPinnedDrop(null), DROP_PIN_TIMEOUT_MS);
    return () => window.clearTimeout(t);
  }, [pinnedDrop, pieceList]);

  /** Client coords → board square, or null when outside the playfield. */
  const squareAt = (clientX: number, clientY: number) => {
    const rect = playfieldRef.current?.getBoundingClientRect();
    if (!rect) return null;
    const col = Math.floor(((clientX - rect.left) / rect.width) * 8);
    const row = Math.floor(((clientY - rect.top) / rect.height) * 8);
    if (col < 0 || col > 7 || row < 0 || row > 7) return null;
    // files/ranks already encode orientation, so this reads out board coords.
    return { file: files[col], rank: ranks[row] };
  };

  // A single ring element parked over whichever square the pointer is over
  // during a drag. Moved imperatively (like the lifted piece) so tracking the
  // pointer costs no re-renders.
  //
  // Shown only over squares the piece may actually land on — ringing every
  // square the pointer crossed implied any of them was a valid drop.
  const hoverRingRef = useRef<HTMLDivElement | null>(null);
  const placeHoverRing = (sq: { file: number; rank: number } | null) => {
    const el = hoverRingRef.current;
    if (!el) return;
    if (!sq || !targetKind.has(`${sq.file},${sq.rank}`)) {
      el.style.opacity = "0";
      return;
    }
    const col = orientation === "white" ? sq.file : 7 - sq.file;
    const row = orientation === "white" ? 7 - sq.rank : sq.rank;
    el.style.left = `${col * 12.5}%`;
    el.style.top = `${row * 12.5}%`;
    el.style.opacity = "1";
  };

  /** The lifted piece's slot element, found by the marker it renders with. */
  const dragNode = (from: { file: number; rank: number }) =>
    playfieldRef.current?.querySelector<HTMLElement>(`[data-drag-slot="${from.file},${from.rank}"]`) ?? null;

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!onSquareClick) return;
    // Primary button only (mouse). Touch/pen report button 0 as well.
    if (e.button !== 0) return;
    const sq = squareAt(e.clientX, e.clientY);
    if (!sq) return;
    dragRef.current = {
      pointerId: e.pointerId,
      from: sq,
      pieceId: pieceAt(sq.file, sq.rank)?.id,
      startX: e.clientX,
      startY: e.clientY,
      canDrag: isDraggable(sq.file, sq.rank),
      active: false,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (!d || d.pointerId !== e.pointerId || !d.canDrag) return;
    if (!d.active) {
      if (Math.hypot(e.clientX - d.startX, e.clientY - d.startY) < DRAG_THRESHOLD_PX) return;
      d.active = true;
      e.currentTarget.setPointerCapture(e.pointerId);
      // Only one piece can be held at a time; a new lift retires any previous
      // pin (which will have been a stale position we no longer need to cover).
      setPinnedDrop(null);
      // Select the origin so the highlight and legal-move dots are visible for
      // the duration of the drag. Skipped when it's already selected, because
      // callers treat a repeat click on the selection as "deselect".
      if (!(selectedSquare?.file === d.from.file && selectedSquare?.rank === d.from.rank)) {
        onSquareClick?.(d.from.file, d.from.rank);
      }
      setDragFrom(d.from);
    }
    // Offset dragging (the piece keeps the grab point) rather than snapping its
    // center to the cursor — steadier for the tall pieces that stand on a square.
    const node = dragNode(d.from);
    if (node) {
      node.style.transform = `translate(${e.clientX - d.startX}px, ${e.clientY - d.startY}px) scale(${DRAG_SCALE})`;
    }
    // Ring the square this would land on, so the drop point is never a guess.
    placeHoverRing(squareAt(e.clientX, e.clientY));
  };

  /** Drop the piece back into its slot; the position update then animates it. */
  const releaseDrag = (from: { file: number; rank: number }) => {
    const node = dragNode(from);
    if (node) node.style.transform = "";
    placeHoverRing(null);
    setDragFrom(null);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (!d || d.pointerId !== e.pointerId) return;
    dragRef.current = null;

    if (d.active) {
      releaseDrag(d.from);
      const to = squareAt(e.clientX, e.clientY);
      // Off-board or back onto the origin: keep the selection and let it snap
      // home — the player changed their mind, they didn't make a move.
      if (to && !(to.file === d.from.file && to.rank === d.from.rank)) {
        // Hold the piece where it was dropped until the position applies the
        // move, so it never springs back to the origin first.
        //
        // ONLY for a legal destination. Pinning an illegal drop would park the
        // piece on a square it never moved to until the timeout expired — the
        // move gets refused, so the piece must return immediately instead.
        // moveTargets is the caller's own legality answer for the dragged piece
        // (it selected on drag start), and an absent one means "don't pin".
        const legal = targetKind.has(`${to.file},${to.rank}`);
        // Set before the callback: callers that update synchronously move the
        // piece in this same batch, and the pin still suppresses the slide.
        if (legal && d.pieceId != null) setPinnedDrop({ pieceId: d.pieceId, from: d.from, to });
        onSquareClick?.(to.file, to.rank);
      }
      return;
    }
    // Never became a drag → an ordinary click, as long as it ended where it began.
    const sq = squareAt(e.clientX, e.clientY);
    if (sq && sq.file === d.from.file && sq.rank === d.from.rank) onSquareClick?.(sq.file, sq.rank);
  };

  const handlePointerCancel = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (!d || d.pointerId !== e.pointerId) return;
    dragRef.current = null;
    if (d.active) releaseDrag(d.from);
  };

  // Shared by the frame and the two layers stacked on it, so a shrunken frame does
  // not show square-cornered overlays over rounded stone.
  const frameRadius = Math.round((FRAME_RADIUS * framePad) / FRAME_PAD);

  return (
    <Box
      sx={{
        position: "relative",
        width: "100%",
        maxWidth: maxSquareSize * 8 + framePad * 2,
        p: `${framePad}px`,
        borderRadius: `${frameRadius}px`,
        background: STONE_FRAME_BG,
        boxShadow: FRAME_SHADOW,
        userSelect: "none",
        // Faint wood grain on the frame (reuses the square-grain SVG).
        "&::before": {
          content: '""',
          position: "absolute",
          inset: 0,
          borderRadius: `${frameRadius}px`,
          backgroundImage: NOISE,
          backgroundSize: "160px 160px",
          opacity: 0.1,
          mixBlendMode: "overlay",
          pointerEvents: "none",
        },
      }}
    >
      {/* Finished-game frame tint: fades a win/loss/draw gradient over the gray
          stone frame, visible in the border around the board. Absent (fully
          transparent → gray) for active games; the opacity transition makes the
          color sweep in when a live game ends. */}
      <Box
        aria-hidden
        sx={{
          position: "absolute",
          inset: 0,
          borderRadius: `${frameRadius}px`,
          background: outcomeAccent ?? "transparent",
          opacity: outcomeAccent ? 1 : 0,
          transition: "opacity 0.8s ease",
          pointerEvents: "none",
        }}
      />
      <Box
        ref={playfieldRef}
        onPointerDown={onSquareClick ? handlePointerDown : undefined}
        onPointerMove={onSquareClick ? handlePointerMove : undefined}
        onPointerUp={onSquareClick ? handlePointerUp : undefined}
        onPointerCancel={onSquareClick ? handlePointerCancel : undefined}
        sx={{
          position: "relative",
          zIndex: 1,
          width: "100%",
          aspectRatio: "1 / 1",
          borderRadius: "4px",
          // A dragged piece leaves its cell; without this it'd be clipped at
          // the board edge mid-drag.
          overflow: dragFrom ? "visible" : "hidden",
          boxShadow: GRID_RING,
        }}
      >
        {/* Layer 1 — tiles + coordinate labels */}
        <Box
          sx={{
            position: "absolute",
            inset: 0,
            display: "grid",
            gridTemplateColumns: "repeat(8, 1fr)",
            gridTemplateRows: "repeat(8, 1fr)",
          }}
        >
          {ranks.map((rank) =>
            files.map((file) => {
              // a1 (file 0, rank 0) is a dark square.
              const isLight = (file + rank) % 2 === 1;
              // Image board theme: a randomized tile variant; otherwise CSS gradient.
              const tile = boardTileSrc(
                boardTheme,
                isLight ? "white" : "black",
                tileVariant(file, rank, boardVariants),
              );
              const rotation = tile ? tileRotation(file, rank) : 0;
              const isSelected = selectedSquare?.file === file && selectedSquare?.rank === rank;
              const isCheck = checkSquare?.file === file && checkSquare?.rank === rank;
              const isHint =
                (hintMove?.from.file === file && hintMove?.from.rank === rank) ||
                (hintMove?.to.file === file && hintMove?.to.rank === rank);
              const isLastMove =
                (lastMove?.from.file === file && lastMove?.from.rank === rank) ||
                (lastMove?.to.file === file && lastMove?.to.rank === rank);
              const kind = targetKind.get(`${file},${rank}`);
              const canLift = isDraggable(file, rank);
              return (
                <Box
                  key={`${file},${rank}`}
                  sx={{
                    position: "relative",
                    // Clicks are handled by the playfield's pointer handlers (one
                    // code path for click and drag), so cells only style the cursor.
                    cursor: dragFrom ? "grabbing" : canLift ? "grab" : onSquareClick ? "pointer" : "default",
                    // Suppress the browser's own touch gestures only on squares a
                    // drag can start from, so swipes over the rest of the board
                    // still scroll the page.
                    touchAction: canLift ? "none" : undefined,
                    // Solid color is always the fallback (also the Classic look base).
                    backgroundColor: isLight ? squares.light : squares.dark,
                    // CSS sheen only; image tiles render as a rotated child layer below.
                    backgroundImage: tile ? undefined : isLight ? squares.lightBg : squares.darkBg,
                    boxShadow: "inset 0 1px 0 rgba(255,255,255,0.14)",
                    minWidth: 0,
                    minHeight: 0,
                    // Lift the selected cell so its oversized highlight isn't clipped by neighbors.
                    zIndex: isSelected ? 2 : undefined,
                    // Faint grain overlay for the CSS Classic theme only.
                    ...(tile
                      ? {}
                      : {
                          "&::before": {
                            content: '""',
                            position: "absolute",
                            inset: 0,
                            backgroundImage: NOISE,
                            backgroundSize: "120px 120px",
                            opacity: isLight ? 0.05 : 0.08,
                            mixBlendMode: "overlay",
                            pointerEvents: "none",
                          },
                        }),
                  }}
                >
                  {tile && (
                    <Box
                      aria-hidden
                      sx={{
                        position: "absolute",
                        inset: 0,
                        backgroundImage: `url(${tile})`,
                        backgroundSize: "cover",
                        backgroundPosition: "center",
                        // Square tile in a square cell → 90/270° still fills it exactly.
                        transform: `rotate(${rotation}deg)`,
                        pointerEvents: "none",
                      }}
                    />
                  )}
                  {showCoordinates && file === firstFile && (
                    <Box
                      component="span"
                      sx={{
                        position: "absolute",
                        top: 2,
                        left: 3,
                        fontSize: 10,
                        fontWeight: 700,
                        lineHeight: 1,
                        // Light text with a dark outline — legible over any tile/theme.
                        color: "#f4f4ef",
                        textShadow:
                          "-1px -1px 0 rgba(0,0,0,0.75), 1px -1px 0 rgba(0,0,0,0.75), -1px 1px 0 rgba(0,0,0,0.75), 1px 1px 0 rgba(0,0,0,0.75), 0 1px 3px rgba(0,0,0,0.6)",
                        zIndex: 2,
                      }}
                    >
                      {rank + 1}
                    </Box>
                  )}
                  {showCoordinates && rank === bottomRank && (
                    <Box
                      component="span"
                      sx={{
                        position: "absolute",
                        bottom: 2,
                        right: 4,
                        fontSize: 10,
                        fontWeight: 700,
                        lineHeight: 1,
                        // Light text with a dark outline — legible over any tile/theme.
                        color: "#f4f4ef",
                        textShadow:
                          "-1px -1px 0 rgba(0,0,0,0.75), 1px -1px 0 rgba(0,0,0,0.75), -1px 1px 0 rgba(0,0,0,0.75), 1px 1px 0 rgba(0,0,0,0.75), 0 1px 3px rgba(0,0,0,0.6)",
                        zIndex: 2,
                      }}
                    >
                      {FILE_LETTERS[file]}
                    </Box>
                  )}
                  {isLastMove && (
                    <Box
                      aria-hidden
                      sx={{
                        position: "absolute",
                        inset: 0,
                        // Flat squares take a bright amber wash. On textured image
                        // tiles amber blends into the sand, so instead darken the
                        // square with a warm radial glow centered under the piece —
                        // darkest at the center, fading to clear at the edges — so
                        // it reads via brightness (independent of hue).
                        ...(tile
                          ? {
                              backgroundImage:
                                "radial-gradient(circle closest-side, rgba(30,18,0,0.56) 0%, rgba(30,18,0,0) 92%)",
                            }
                          : { backgroundColor: "rgba(255,199,64,0.40)" }),
                        pointerEvents: "none",
                        zIndex: 1,
                      }}
                    />
                  )}
                  {isCheck && (
                    <Box
                      aria-hidden
                      sx={{
                        position: "absolute",
                        inset: 0,
                        backgroundColor: "rgba(239,68,68,0.32)",
                        pointerEvents: "none",
                        zIndex: 1,
                      }}
                    />
                  )}
                  {isCheck && (
                    <Box
                      aria-hidden
                      sx={{
                        position: "absolute",
                        left: "50%",
                        bottom: "4%",
                        width: "80%",
                        height: "42%",
                        transform: "translateX(-50%)",
                        borderRadius: "50%",
                        background:
                          "radial-gradient(ellipse at center, rgba(239,68,68,0.9) 0%, rgba(239,68,68,0.45) 40%, rgba(239,68,68,0) 72%)",
                        filter: "blur(1px)",
                        pointerEvents: "none",
                        zIndex: 1,
                        animation: `${checkPulse} 1.3s ease-in-out infinite`,
                      }}
                    />
                  )}
                  {isSelected && (
                    <Box
                      aria-hidden
                      sx={{
                        position: "absolute",
                        // Extend past the cell so the highlight covers the tile edge/seam.
                        inset: "-3px",
                        backgroundColor: "rgba(201,162,39,0.30)",
                        boxShadow: `inset 0 0 0 3px ${CTA_PRIMARY}`,
                        pointerEvents: "none",
                        zIndex: 1,
                      }}
                    />
                  )}
                  {isHint && (
                    <Box
                      aria-hidden
                      sx={{
                        position: "absolute",
                        inset: 0,
                        backgroundColor: "rgba(34,211,238,0.22)",
                        boxShadow: `inset 0 0 0 3px ${ACCENT_DECOR}`,
                        pointerEvents: "none",
                        zIndex: 1,
                      }}
                    />
                  )}
                  {kind === "move" && (
                    <Box
                      aria-hidden
                      sx={{
                        position: "absolute",
                        top: "50%",
                        left: "50%",
                        width: "26%",
                        height: "26%",
                        transform: "translate(-50%, -50%)",
                        borderRadius: "50%",
                        // Dual-tone: pale core reads on dark tiles, dark ring/shadow on light tiles.
                        backgroundColor: "#8c6f1889",
                        boxShadow: "0 0 0 1px rgba(0,0,0,0.45), 0 1px 3px rgba(0,0,0,0.5)",
                        pointerEvents: "none",
                        zIndex: 1,
                      }}
                    />
                  )}
                  {kind === "capture" && (
                    <Box
                      aria-hidden
                      sx={{
                        position: "absolute",
                        inset: "7%",
                        pointerEvents: "none",
                        zIndex: 1,
                        // Dark outline so the red reticle reads on any tile.
                        filter: "drop-shadow(0 0 1.5px rgba(0,0,0,0.85))",
                      }}
                    >
                      {[
                        {
                          top: 0,
                          left: 0,
                          borderTop: `3px solid ${COLOR_ERROR_TRANSPARENT}`,
                          borderLeft: `3px solid ${COLOR_ERROR_TRANSPARENT}`,
                          borderTopLeftRadius: "3px",
                        },
                        {
                          top: 0,
                          right: 0,
                          borderTop: `3px solid ${COLOR_ERROR_TRANSPARENT}`,
                          borderRight: `3px solid ${COLOR_ERROR_TRANSPARENT}`,
                          borderTopRightRadius: "3px",
                        },
                        {
                          bottom: 0,
                          left: 0,
                          borderBottom: `3px solid ${COLOR_ERROR_TRANSPARENT}`,
                          borderLeft: `3px solid ${COLOR_ERROR_TRANSPARENT}`,
                          borderBottomLeftRadius: "3px",
                        },
                        {
                          bottom: 0,
                          right: 0,
                          borderBottom: `3px solid ${COLOR_ERROR_TRANSPARENT}`,
                          borderRight: `3px solid ${COLOR_ERROR_TRANSPARENT}`,
                          borderBottomRightRadius: "3px",
                        },
                      ].map((corner, i) => (
                        <Box key={i} sx={{ position: "absolute", width: "30%", height: "30%", ...corner }} />
                      ))}
                    </Box>
                  )}
                </Box>
              );
            }),
          )}
        </Box>

        {/* Layer 2 — organic seams (dark crease) then decals, above tiles/below pieces */}
        {boardTheme.seams && <BoardSeams />}
        {decals.length > 0 && <BoardDecals decals={decals} />}

        {/* Drop target ring — follows the pointer during a drag (hidden otherwise).
            Above the tiles, below the pieces. */}
        {onSquareClick && (
          <Box
            ref={hoverRingRef}
            aria-hidden
            sx={{
              position: "absolute",
              left: 0,
              top: 0,
              width: "12.5%",
              height: "12.5%",
              opacity: 0,
              zIndex: 2,
              pointerEvents: "none",
              // A white ring reads against every board theme; the gold selection
              // ring already marks the origin, so this stays neutral.
              boxShadow: "inset 0 0 0 3px rgba(255,255,255,0.85), inset 0 0 0 4px rgba(0,0,0,0.35)",
              transition: "opacity 0.1s ease",
            }}
          />
        )}

        {/* Layer 3 — pieces (above the selection highlight, which can lift a cell to z-index 2).
            Each piece is an absolutely-positioned slot keyed by its stable id, so moving a piece
            just changes its left/top and CSS transitions it across the board. */}
        <Box sx={{ position: "absolute", inset: 0, zIndex: 3, pointerEvents: "none" }}>
          {pieceList.map((piece) => {
            // Board coords → screen slot (depends on orientation).
            const screenCol = orientation === "white" ? piece.file : 7 - piece.file;
            const screenRow = orientation === "white" ? 7 - piece.rank : piece.rank;
            const isDragging = dragFrom?.file === piece.file && dragFrom?.rank === piece.rank;
            // A dropped piece awaiting its position update. The offset is held
            // only while the piece is still recorded at the origin: the moment
            // the position moves it, this goes false in the same commit that
            // moves the slot, so the two cancel and nothing visibly shifts.
            const isPinned = pinnedDrop != null && piece.id === pinnedDrop.pieceId;
            const holdAtDrop =
              isPinned && piece.file === pinnedDrop.from.file && piece.rank === pinnedDrop.from.rank;
            // Slots are exactly one square wide, so a whole-square offset is a
            // plain 100%-per-square translate — no pixel math, resize-proof.
            const dropShift = holdAtDrop
              ? {
                  x: (orientation === "white" ? 1 : -1) * (pinnedDrop.to.file - pinnedDrop.from.file),
                  y: (orientation === "white" ? -1 : 1) * (pinnedDrop.to.rank - pinnedDrop.from.rank),
                }
              : null;
            return (
              <Box
                key={piece.id ?? `${piece.file},${piece.rank}`}
                // Marker the drag handlers use to find this slot and transform it
                // directly, instead of re-rendering the board on every pointer move.
                data-drag-slot={`${piece.file},${piece.rank}`}
                sx={{
                  position: "absolute",
                  left: `${screenCol * 12.5}%`,
                  top: `${screenRow * 12.5}%`,
                  width: "12.5%",
                  height: "12.5%",
                  // The lifted piece must track the pointer with no easing, and
                  // sit above every other piece it passes over. A pinned piece
                  // keeps easing off too: the slide it would otherwise animate
                  // is the origin→destination hop the pin exists to hide.
                  transition: isDragging || isPinned ? "none" : "left 0.4s ease, top 0.4s ease",
                  ...(dropShift && { transform: `translate(${dropShift.x * 100}%, ${dropShift.y * 100}%)` }),
                  ...(isDragging && { filter: "drop-shadow(0 10px 10px rgba(0,0,0,0.45))" }),
                  ...((isDragging || holdAtDrop) && { zIndex: 1 }),
                }}
              >
                <Box
                  component="img"
                  src={pieceSrc(theme, piece.color, piece.type)}
                  alt={`${piece.color} ${piece.type}`}
                  draggable={false}
                  sx={{
                    position: "absolute",
                    ...(theme.squareCanvas
                      ? {
                          // Pre-proportioned square sprites: fill the cell,
                          // centered. Relative piece sizes are baked into the
                          // art, so the per-type ratios don't apply.
                          inset: 0,
                          margin: "auto",
                          width: `${SQUARE_CANVAS_FILL_PCT}%`,
                          height: `${SQUARE_CANVAS_FILL_PCT}%`,
                          objectFit: "contain",
                        }
                      : {
                          // Tall art bled to the canvas edges: size by the
                          // king-relative ratios and stand it on the square.
                          bottom: "10%",
                          left: "50%",
                          transform: "translateX(-50%)",
                          height: `${(pieceHeightRatio(theme, piece.type) * KING_HEIGHT_PCT).toFixed(1)}%`,
                          width: "auto",
                        }),
                    filter: "drop-shadow(0 2px 2px rgba(0,0,0,0.55))",
                  }}
                />
              </Box>
            );
          })}
        </Box>

        {/* Suggestion arrows — below the pieces (zIndex 2) so pieces sit on top.
            viewBox is 0..8 in board squares; centers sit at (col+0.5, row+0.5). */}
        {arrows.length > 0 && (
          <Box
            component="svg"
            viewBox="0 0 8 8"
            preserveAspectRatio="xMidYMid meet"
            aria-hidden
            sx={{ position: "absolute", inset: 0, zIndex: 2, width: "100%", height: "100%", pointerEvents: "none" }}
          >
            {(() => {
              const matches = (a: BoardArrow) =>
                hintMove != null &&
                a.from.file === hintMove.from.file &&
                a.from.rank === hintMove.from.rank &&
                a.to.file === hintMove.to.file &&
                a.to.rank === hintMove.to.rank;
              const anyHover = arrows.some(matches);
              return arrows.map((a) => {
                const fCol = orientation === "white" ? a.from.file : 7 - a.from.file;
                const fRow = orientation === "white" ? 7 - a.from.rank : a.from.rank;
                const tCol = orientation === "white" ? a.to.file : 7 - a.to.file;
                const tRow = orientation === "white" ? 7 - a.to.rank : a.to.rank;
                const x1 = fCol + 0.5;
                const y1 = fRow + 0.5;
                const x2 = tCol + 0.5;
                const y2 = tRow + 0.5;
                const len = Math.hypot(x2 - x1, y2 - y1) || 1;
                const ux = (x2 - x1) / len;
                const uy = (y2 - y1) / len;
                const nx = -uy;
                const ny = ux;
                const headLen = 0.48;
                const headHalf = 0.28;
                const sx0 = x1; // origin square center
                const sy0 = y1;
                const tipX = x2; // destination square center
                const tipY = y2;
                const baseX = tipX - ux * headLen;
                const baseY = tipY - uy * headLen;
                // Rank badge sits at the arrow's midpoint (clear of both pieces).
                const midX = (x1 + x2) / 2;
                const midY = (y1 + y2) / 2;
                const isHover = matches(a);
                const opacity = anyHover ? (isHover ? 1 : 0.28) : 0.7;
                return (
                  <g key={`${a.from.file},${a.from.rank}-${a.to.file},${a.to.rank}`} opacity={opacity}>
                    <line
                      x1={sx0}
                      y1={sy0}
                      x2={baseX}
                      y2={baseY}
                      stroke={a.color}
                      strokeWidth={isHover ? 0.3 : 0.25}
                      strokeLinecap="round"
                    />
                    <polygon
                      points={`${tipX},${tipY} ${baseX + nx * headHalf},${baseY + ny * headHalf} ${baseX - nx * headHalf},${baseY - ny * headHalf}`}
                      fill={a.color}
                    />
                    <circle cx={midX} cy={midY} r={0.26} fill={a.color} stroke="rgba(0,0,0,0.4)" strokeWidth={0.03} />
                    <text
                      x={midX}
                      y={midY}
                      fill="#fff"
                      fontSize={0.32}
                      fontWeight={700}
                      textAnchor="middle"
                      dominantBaseline="central"
                    >
                      {a.rank}
                    </text>
                  </g>
                );
              });
            })()}
          </Box>
        )}

        {/* Check beams — a translucent red arrow from each checking piece to the
            king. Behind the pieces (zIndex 2, like the suggestion arrows) so the
            pieces sit on top of the beam. */}
        {checkBeams.length > 0 && (
          <Box
            component="svg"
            viewBox="0 0 8 8"
            preserveAspectRatio="xMidYMid meet"
            aria-hidden
            sx={{
              position: "absolute",
              inset: 0,
              zIndex: 2,
              width: "100%",
              height: "100%",
              pointerEvents: "none",
              // Each beam line draws in from the attacker toward the king.
              "& line": { animation: `${beamGrow} 0.45s ease-out forwards` },
            }}
          >
            {checkBeams.map((b) => {
              const fCol = orientation === "white" ? b.from.file : 7 - b.from.file;
              const fRow = orientation === "white" ? 7 - b.from.rank : b.from.rank;
              const tCol = orientation === "white" ? b.to.file : 7 - b.to.file;
              const tRow = orientation === "white" ? 7 - b.to.rank : b.to.rank;
              const x1 = fCol + 0.5;
              const y1 = fRow + 0.5;
              const x2 = tCol + 0.5;
              const y2 = tRow + 0.5;
              const len = Math.hypot(x2 - x1, y2 - y1) || 1;
              const ux = (x2 - x1) / len;
              const uy = (y2 - y1) / len;
              const nx = -uy;
              const ny = ux;
              const headLen = 0.4;
              const headHalf = 0.2;
              const baseX = x2 - ux * headLen;
              const baseY = y2 - uy * headLen;
              // Dash length = the drawn segment; seeding dashoffset to it hides
              // the line until the grow animation reels it in to 0.
              const lineLen = Math.hypot(baseX - x1, baseY - y1) || 1;
              return (
                <g key={`${b.from.file},${b.from.rank}-${b.to.file},${b.to.rank}`}>
                  {/* Soft glow underlay, then the core line, then the head. */}
                  <line
                    x1={x1}
                    y1={y1}
                    x2={baseX}
                    y2={baseY}
                    stroke={COLOR_ERROR}
                    strokeOpacity={0.25}
                    strokeWidth={0.22}
                    strokeLinecap="round"
                    strokeDasharray={lineLen}
                    strokeDashoffset={lineLen}
                  />
                  <line
                    x1={x1}
                    y1={y1}
                    x2={baseX}
                    y2={baseY}
                    stroke={COLOR_ERROR}
                    strokeOpacity={0.55}
                    strokeWidth={0.15}
                    strokeLinecap="round"
                    strokeDasharray={lineLen}
                    strokeDashoffset={lineLen}
                  />
                  <polygon
                    points={`${x2},${y2} ${baseX + nx * headHalf},${baseY + ny * headHalf} ${baseX - nx * headHalf},${baseY - ny * headHalf}`}
                    fill={COLOR_ERROR}
                    fillOpacity={0.55}
                  />
                </g>
              );
            })}
          </Box>
        )}
      </Box>
    </Box>
  );
}
