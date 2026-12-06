/**
 * Room-related types for application use
 * Updated for Phase 2: Special Roles & Configurations
 */

import type { GameType, Room, RoomStatus } from './database';
import type { RoleConfig } from './role-config';

// Re-export for convenience
export type { RoleConfig } from './role-config';

/**
 * Room with computed properties for display
 */
export type RoomWithDetails = Room & {
  manager_display_name: string;
  current_players: number;
  is_full: boolean;
};

/**
 * Room list item for active rooms page
 * Feature 015: Added status and current_game_id for watch functionality
 */
export interface RoomListItem {
  id: string;
  code: string;
  game_type: GameType;
  manager_display_name: string;
  expected_players: number;
  current_players: number;
  is_full: boolean;
  created_at: string;
  last_activity_at?: string;
  // Feature 015: Watcher mode support
  status: RoomStatus;
  current_game_id: string | null;
}

/**
 * Room details with players for lobby view (extended for Phase 2)
 */
export interface RoomDetails {
  room: Room;
  players: RoomPlayerInfo[];
  current_player: {
    id: string;
    display_name: string;
    is_manager: boolean;
  };
  confirmations?: {
    total: number;
    confirmed: number;
    /**
     * Per-player confirmation status. `in_room: false` means the player has a
     * stale player_roles row but is no longer in room_players (left after
     * distribution) — used to surface the leaver-stuck-at-N/M case in the UI.
     */
    details: Array<{
      player_id: string;
      display_name: string;
      is_confirmed: boolean;
      in_room: boolean;
    }>;
  };
  // Phase 2 additions
  roles_in_play?: string[];
  lady_of_lake_holder?: {
    id: string;
    display_name: string;
  } | null;
  // Feature 022: AI Game Reviewer (manager toggle; no per-player consent)
  ai_review?: {
    enabled: boolean;
    mode: 'blind' | 'god';
  };
  // Play again: the finished game this room was opened from. Sent only to
  // people who played it; null for everyone else and for any other room.
  previous_game?: {
    id: string;
    /** It has an AI report */
    reviewed: boolean;
  } | null;
}

/**
 * Player info within a room
 * Updated for Phase 6: Connection status computed from last_activity_at
 */
export interface RoomPlayerInfo {
  id: string;
  display_name: string;
  is_manager: boolean;
  is_connected: boolean;
  joined_at: string;
  // Phase 6: Connection status details
  last_activity_at?: string;
  seconds_since_activity?: number;
  // Feature 024: true if this seat is held by an agent (bot)
  is_bot?: boolean;
}

/**
 * Room creation payload (extended for Phase 2)
 */
export interface CreateRoomPayload {
  game_type: GameType;
  expected_players: number;
  // Avalon only: role configuration (states whether Merlin is in the game)
  role_config?: RoleConfig;
  // Feature 023: opt into a one-time intro round at game start
  intro_phase_enabled?: boolean;
  // Feature 024, both games: number of bot players to auto-fill with the agent engine.
  // Default 0 = no bots. Must be < expected_players (need at least 1 human).
  agent_count?: number;
}

/**
 * Room creation response (extended for Phase 2)
 */
export interface CreateRoomResponse {
  id: string;
  code: string;
  manager_id: string;
  expected_players: number;
  status: RoomStatus;
  created_at: string;
  game_type: GameType;
  // Avalon's setup; null and empty for a room of another game
  role_config: RoleConfig | null;
  lady_of_lake_enabled: boolean;
  roles_in_play: string[];
}

/**
 * Join room response
 */
export interface JoinRoomResponse {
  room_id: string;
  user_id: string;
  joined_at: string;
  is_rejoin: boolean;
}

/**
 * Leave room response
 */
export interface LeaveRoomResponse {
  left: true;
  room_code: string;
}
