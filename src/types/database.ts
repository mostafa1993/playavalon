/**
 * Database types for Supabase tables
 * Auto-generated from data-model.md schema
 * Updated for Phase 2: Special Roles & Configurations
 * Updated for Phase 6: Player Recovery & Reconnection
 */

import type { RoleConfig } from './role-config';

export interface Database {
  public: {
    Tables: {
      players: {
        Row: {
          id: string;                  // Equals auth.users.id
          username: string;            // Unique, lowercase
          display_name: string;        // Cosmetic, shown in UI
          last_activity_at: string;    // Heartbeat timestamp for disconnect detection
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;                  // Must match auth.users.id
          username: string;
          display_name: string;
          last_activity_at?: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          username?: string;
          display_name?: string;
          last_activity_at?: string;
          created_at?: string;
          updated_at?: string;
        };
      };
      rooms: {
        Row: {
          id: string;
          code: string;
          manager_id: string;
          expected_players: number;
          status: RoomStatus;
          created_at: string;
          last_activity_at: string;
          // The game the room is for
          game_type: GameType;
          // Avalon's setup; null in a room for another game
          role_config: RoleConfig | null;
          lady_of_lake_enabled: boolean;
          lady_of_lake_holder_id: string | null;
          // Feature 022
          ai_review_enabled: boolean;
          ai_review_mode: 'blind' | 'god';
          // Feature 023: one-time intro round at game start
          intro_phase_enabled: boolean;
          // Feature 024: number of bot players that should auto-fill seats
          agent_count: number;
        };
        Insert: {
          id?: string;
          code: string;
          manager_id: string;
          expected_players: number;
          status?: RoomStatus;
          created_at?: string;
          last_activity_at?: string;
          game_type: GameType;
          role_config: RoleConfig | null;
          lady_of_lake_enabled?: boolean;
          lady_of_lake_holder_id?: string | null;
          // Feature 022
          ai_review_enabled?: boolean;
          ai_review_mode?: 'blind' | 'god';
          // Feature 023
          intro_phase_enabled?: boolean;
          // Feature 024
          agent_count?: number;
        };
        Update: {
          id?: string;
          code?: string;
          manager_id?: string;
          expected_players?: number;
          status?: RoomStatus;
          created_at?: string;
          last_activity_at?: string;
          role_config?: RoleConfig | null;
          lady_of_lake_enabled?: boolean;
          lady_of_lake_holder_id?: string | null;
          // Feature 022
          ai_review_enabled?: boolean;
          ai_review_mode?: 'blind' | 'god';
          // Feature 023
          intro_phase_enabled?: boolean;
          // Feature 024
          agent_count?: number;
        };
      };
      game_reviews: {
        Row: {
          game_id: string;
          status: GameReviewStatus;
          summary_fa_path: string | null;
          summary_en_path: string | null;
          error_message: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          game_id: string;
          status: GameReviewStatus;
          summary_fa_path?: string | null;
          summary_en_path?: string | null;
          error_message?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          game_id?: string;
          status?: GameReviewStatus;
          summary_fa_path?: string | null;
          summary_en_path?: string | null;
          error_message?: string | null;
          created_at?: string;
          updated_at?: string;
        };
      };
      room_players: {
        Row: {
          id: string;
          room_id: string;
          player_id: string;
          joined_at: string;
          is_connected: boolean;
          disconnected_at: string | null;
          // Feature 024: true if this row is a bot (agent process)
          is_bot: boolean;
        };
        Insert: {
          id?: string;
          room_id: string;
          player_id: string;
          joined_at?: string;
          is_connected?: boolean;
          disconnected_at?: string | null;
          // Feature 024
          is_bot?: boolean;
        };
        Update: {
          id?: string;
          room_id?: string;
          player_id?: string;
          joined_at?: string;
          is_connected?: boolean;
          disconnected_at?: string | null;
          // Feature 024
          is_bot?: boolean;
        };
      };
      player_roles: {
        Row: {
          id: string;
          room_id: string;
          player_id: string;
          role: Role;
          special_role: SpecialRole;
          is_confirmed: boolean;
          assigned_at: string;
          // Phase 2 addition
          has_lady_of_lake: boolean;
        };
        Insert: {
          id?: string;
          room_id: string;
          player_id: string;
          role: Role;
          special_role: SpecialRole;
          is_confirmed?: boolean;
          assigned_at?: string;
          // Phase 2 addition
          has_lady_of_lake?: boolean;
        };
        Update: {
          id?: string;
          room_id?: string;
          player_id?: string;
          role?: Role;
          special_role?: SpecialRole;
          is_confirmed?: boolean;
          assigned_at?: string;
          // Phase 2 addition
          has_lady_of_lake?: boolean;
        };
      };
    };
    Functions: {
      get_evil_teammates: {
        Args: { p_room_id: string; p_player_id: string };
        Returns: Array<{ display_name: string }>;
      };
      cleanup_rooms: {
        Args: { empty_after?: string; max_lifetime?: string };
        Returns: Array<{
          rooms_closed: number;
          games_repaired: number;
        }>;
      };
      check_username_available: {
        Args: { p_username: string };
        Returns: boolean;
      };
    };
  };
}

// The games a room can be for
export type GameType = 'avalon' | 'usurper';

// Room status enum
// 'closed' = archived room (inactive but preserved for statistics)
export type RoomStatus = 'waiting' | 'roles_distributed' | 'started' | 'closed';

// Feature 022: AI Game Reviewer
export type GameReviewStatus = 'pending' | 'recording' | 'generating' | 'ready' | 'failed';

// Role enum (base alignment)
export type Role = 'good' | 'evil';

// Special role enum (specific characters)
// Phase 2: Split oberon into oberon_standard and oberon_chaos
// Feature 020: Added lunatic and brute from Big Box expansion
export type SpecialRole =
  | 'merlin'          // Good - knows evil players (except Mordred, Oberon Chaos)
  | 'percival'        // Good - knows Merlin (but Morgana looks the same)
  | 'servant'         // Good - basic loyal servant
  | 'assassin'        // Evil - can assassinate Merlin at end
  | 'morgana'         // Evil - appears as Merlin to Percival
  | 'mordred'         // Evil - hidden from Merlin
  | 'oberon_standard' // Evil - visible to Merlin, hidden from evil team
  | 'oberon_chaos'    // Evil - hidden from everyone including Merlin
  | 'minion'          // Evil - basic minion
  | 'lunatic'         // Evil - MUST fail every quest (Big Box)
  | 'brute';          // Evil - can only fail quests 1-3 (Big Box)

// Convenience types from row types
export type Player = Database['public']['Tables']['players']['Row'];
export type PlayerInsert = Database['public']['Tables']['players']['Insert'];
export type PlayerUpdate = Database['public']['Tables']['players']['Update'];

type RoomRow = Database['public']['Tables']['rooms']['Row'];
type RoomInsertRow = Database['public']['Tables']['rooms']['Insert'];

/** What tells an Avalon room from a Usurper room: only Avalon has a role setup */
type AvalonSetup = { game_type: 'avalon'; role_config: RoleConfig };
type UsurperSetup = { game_type: 'usurper'; role_config: null };

export type AvalonRoom = Omit<RoomRow, 'game_type' | 'role_config'> & AvalonSetup;
export type UsurperRoom = Omit<RoomRow, 'game_type' | 'role_config'> & UsurperSetup;
export type Room = AvalonRoom | UsurperRoom;
export type RoomInsert = Omit<RoomInsertRow, 'game_type' | 'role_config'> & (AvalonSetup | UsurperSetup);
export type RoomUpdate = Database['public']['Tables']['rooms']['Update'];

export type RoomPlayer = Database['public']['Tables']['room_players']['Row'];
export type RoomPlayerInsert = Database['public']['Tables']['room_players']['Insert'];
export type RoomPlayerUpdate = Database['public']['Tables']['room_players']['Update'];

export type PlayerRole = Database['public']['Tables']['player_roles']['Row'];
export type PlayerRoleInsert = Database['public']['Tables']['player_roles']['Insert'];
export type PlayerRoleUpdate = Database['public']['Tables']['player_roles']['Update'];

export type GameReview = Database['public']['Tables']['game_reviews']['Row'];
export type GameReviewInsert = Database['public']['Tables']['game_reviews']['Insert'];
export type GameReviewUpdate = Database['public']['Tables']['game_reviews']['Update'];
