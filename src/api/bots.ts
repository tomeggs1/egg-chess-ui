import { api } from './client'
import type { GameState } from './games'
import type { ColorPreference } from './challenges'

export type BotLevel = 'BEGINNER' | 'INTERMEDIATE' | 'EXPERT' | 'MASTER' | 'GRANDMASTER'

// Mirrors BotResponse on the service.
export interface BotSummary {
  code: string
  username: string
  description: string | null
  avatarKey: string | null
  /** Difficulty band — the same five names puzzle difficulty uses. */
  level: BotLevel | null
  // The bot's advertised strength. Cosmetic: bot games are unrated, so this
  // never feeds anyone's real rating.
  displayRating: number | null
  /**
   * Your mastery of this bot, 0-3: played, held your own (drew or won with help),
   * beat it clean. 0 when signed out.
   */
  stars: number
}

// Mirrors CreateBotGameRequest on the service.
export interface CreateBotGameRequest {
  botCode: string
  gameDefinitionId?: string
  // 'random' when omitted.
  color?: Lowercase<ColorPreference>
  // Omit for an unlimited clock.
  initialSeconds?: number
  increment?: number
}

// GET /api/bots — the bots available to play.
//
// An empty list means the service has no engine configured, which is a normal
// state rather than an error (running the backend without the engine sidecar).
// Callers should hide the bot option rather than show a failure.
export function fetchBots(): Promise<BotSummary[]> {
  return api.get<BotSummary[]>('/api/bots')
}

// POST /api/bots/games — start a game against a bot.
//
// There's no challenge handshake as there is between humans; a bot has nobody to
// accept, so this returns an already-active game. If the bot has White its first
// move arrives moments later over the game's websocket topic, not in this
// response — it is played asynchronously.
export function createBotGame(request: CreateBotGameRequest): Promise<GameState> {
  return api.post<GameState>('/api/bots/games', request)
}

// POST /api/bots/games/{gameId}/rematch — play the same bot again on the same
// terms (variant, clock, colours). Takes the finished game's id rather than a
// settings body: the server already holds all of it.
export function rematchBotGame(gameId: number | string): Promise<GameState> {
  return api.post<GameState>(`/api/bots/games/${gameId}/rematch`)
}
