import { api } from "./client";
import type { GameSummary } from "./games";

// Mirrors AdminPlayerResponse on the service.
export interface AdminPlayer {
  id: number;
  username: string;
  email: string | null;
  firstName: string | null;
  lastName: string | null;
  country: string | null;
  bot: boolean;
  admin: boolean;
  createdAt: string;
  lastSeenAt: string | null;
}

// Mirrors AdminFeedbackResponse on the service.
export type FeedbackType = "BUG" | "SUGGESTION" | "COMPLIMENT";

export interface AdminFeedback {
  id: number;
  username: string;
  type: FeedbackType;
  message: string;
  page: string | null;
  userAgent: string | null;
  gameId: number | null;
  createdAt: string;
}

export function fetchAdminPlayers(limit = 50): Promise<AdminPlayer[]> {
  return api.get<AdminPlayer[]>(`/api/admin/players?limit=${limit}`);
}

export function fetchAdminActiveGames(): Promise<GameSummary[]> {
  return api.get<GameSummary[]>("/api/admin/games/active");
}

export function fetchAdminFeedback(limit = 50): Promise<AdminFeedback[]> {
  return api.get<AdminFeedback[]>(`/api/admin/feedback?limit=${limit}`);
}
