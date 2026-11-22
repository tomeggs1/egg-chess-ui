import { useQuery } from "@tanstack/react-query";
import { fetchAdminActiveGames, fetchAdminFeedback, fetchAdminPlayers } from "../api/admin";

export const adminKeys = {
  players: ["admin", "players"] as const,
  activeGames: ["admin", "activeGames"] as const,
  feedback: ["admin", "feedback"] as const,
};

export function useAdminPlayers() {
  return useQuery({ queryKey: adminKeys.players, queryFn: () => fetchAdminPlayers() });
}

export function useAdminActiveGames() {
  return useQuery({ queryKey: adminKeys.activeGames, queryFn: () => fetchAdminActiveGames() });
}

export function useAdminFeedback() {
  return useQuery({ queryKey: adminKeys.feedback, queryFn: () => fetchAdminFeedback() });
}
