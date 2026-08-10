// Daily puzzle API. The solution is never sent up front: the server reveals each
// opponent reply only after a correct move (see PuzzleDailyService).
import { api } from "./client";
import type { XpAward } from "./xp";

export type PuzzleStatus = "NOT_STARTED" | "IN_PROGRESS" | "SOLVED" | "FAILED";

export interface DailyPuzzle {
  puzzleDate: string; // ISO date, e.g. "2026-07-28"
  initialFen: string;
  opponentFirstMove: string; // the setup move (auto-played), UCI
  solverColor: "white" | "black";
  rating: number;
  featuredTheme: string | null;
  status: PuzzleStatus;
  movesPlayed: string[]; // confirmed moves after the setup move; full line once solved/failed
  wrongMoves: number;
  hintsUsed: number;
  solveMs: number | null;
}

export interface PuzzleMoveResult {
  result: "correct" | "wrong" | "solved" | "failed";
  solved: boolean;
  opponentReply: string | null; // present on "correct" — animate this reply
  wrongMoves: number;
  solveMs: number | null; // present on "solved"
  cleanSolve: boolean | null; // present on "solved"
  xpAward: XpAward | null; // XP earned; present only on a fresh "solved"
}

export interface PuzzleHint {
  fromSquare: string; // e.g. "e2" — which piece to move
  toSquare: string | null; // e.g. "e4" — where it moves; null until level 2
  level: number; // 1 (piece) or 2 (destination)
  hintsUsed: number;
}

export interface DailyStreak {
  currentStreak: number;
  todaySolved: boolean;
}

// A date (YYYY-MM-DD) targets a past puzzle via /daily/{date}; omitting it hits
// /daily (today). Past days are playable but never affect the streak (the server
// counts only on-the-day solves).
export const fetchDailyPuzzle = (date?: string) =>
  api.get<DailyPuzzle>(date ? `/api/puzzles/daily/${date}` : "/api/puzzles/daily");

export const fetchDailyStreak = () => api.get<DailyStreak>("/api/puzzles/daily/streak");

export interface DailyHistoryEntry {
  date: string; // "YYYY-MM-DD"
  status: PuzzleStatus; // IN_PROGRESS | SOLVED | FAILED (never NOT_STARTED — only rows that exist)
  cleanSolve: boolean;
  solveMs: number | null;
}

/** The caller's daily results in an inclusive date range (for the calendar). */
export const fetchDailyHistory = (from: string, to: string) =>
  api.get<DailyHistoryEntry[]>(`/api/puzzles/daily/history?from=${from}&to=${to}`);

export const submitPuzzleMove = (move: string, date?: string) =>
  api.post<PuzzleMoveResult>(date ? `/api/puzzles/daily/${date}/move` : "/api/puzzles/daily/move", { move });

export const requestPuzzleHint = (date?: string) =>
  api.post<PuzzleHint>(date ? `/api/puzzles/daily/${date}/hint` : "/api/puzzles/daily/hint");
