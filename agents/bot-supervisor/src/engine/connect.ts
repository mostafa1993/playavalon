/**
 * What every bot does before it plays, whatever the game: sign in, check the
 * sign-in against the app, take its seat, and keep its heartbeat going.
 */

import type { ResolvedAgentConfig } from '../config/loader.js';
import type { AgentLogger } from '../util/logger.js';
import { SessionManager } from './SessionManager.js';
import { ApiClient, ApiError } from './ApiClient.js';

export interface ConnectOptions {
  config: ResolvedAgentConfig;
  supabaseUrl: string;
  supabaseAnonKey: string;
  logger: AgentLogger;
}

/** Sign in as the bot and open its API client. */
export async function connect(opts: ConnectOptions): Promise<{ session: SessionManager; api: ApiClient }> {
  const cfg = opts.config;

  const session = new SessionManager({
    supabaseUrl: opts.supabaseUrl,
    supabaseAnonKey: opts.supabaseAnonKey,
    email: cfg.email,
    password: cfg.resolved_password,
    logger: opts.logger,
  });
  await session.signIn();

  const api = new ApiClient({
    baseUrl: cfg.runtime.base_url,
    session,
    logger: opts.logger,
    maxRetries5xx: cfg.runtime.max_action_retries,
  });

  // Sanity check: confirm the Bearer auth round-trip actually works against
  // this server. Catches misconfigured base_url and auth-fix regressions
  // immediately rather than 60s into a stuck poll loop.
  const me = await api.whoAmI();
  if (!me || me.id !== session.getUserId()) {
    throw new Error(`whoAmI mismatch — server thinks we're ${me?.id ?? 'nobody'}, session says ${session.getUserId()}`);
  }
  opts.logger.info('auth round-trip ok', { server_user_id: me.id });

  return { session, api };
}

/**
 * Take a seat in the room. POST /api/rooms/[code]/join is idempotent: a bot
 * already in this room gets is_rejoin=true with 200 (and its is_connected flag
 * bumped), so there is no need to look first. Looking first would also fail:
 * GET /api/rooms/[code] answers NOT_ROOM_MEMBER until the bot has joined.
 */
export async function joinRoom(api: ApiClient, roomCode: string, logger: AgentLogger): Promise<void> {
  logger.info(`joining room ${roomCode}`);
  try {
    await api.joinRoom(roomCode);
    logger.info('joined (or already a member)');
  } catch (err) {
    if (err instanceof ApiError && err.code === 'PLAYER_ALREADY_IN_ROOM') {
      // The app says the bot is in a DIFFERENT room. Fatal: it needs cleaning up by hand.
      throw new Error(`agent is already in another room; clean up before retrying. (${err.message})`);
    }
    throw err;
  }
}

/** Ping now and on an interval, so the table doesn't show the bot as disconnected. */
export function startHeartbeat(api: ApiClient, intervalMs: number, logger: AgentLogger): NodeJS.Timeout {
  const tick = () => {
    api.heartbeat().catch((err) => logger.debug('heartbeat failed', { error: (err as Error).message }));
  };
  tick();
  return setInterval(tick, intervalMs);
}
