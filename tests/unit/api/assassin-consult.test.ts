/**
 * Unit tests for the three assassin-consult routes, with the database calls
 * stubbed: who is let through, what is written, and a request that loses the
 * race to another (the write that finds the choice already made).
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { Game } from '@/types/game';
import type { ConsultCast, ConsultRecord } from '@/lib/domain/assassin-consult';

const db = vi.hoisted(() => ({
  getCurrentUser: vi.fn(),
  getGameById: vi.fn(),
  loadConsult: vi.fn(),
  chooseConsultMode: vi.fn(),
  pickConsultPartner: vi.fn(),
  insertPollVote: vi.fn(),
  broadcastPhaseTransition: vi.fn(),
}));

vi.mock('@/lib/supabase/server', () => ({
  getCurrentUser: db.getCurrentUser,
  createServiceClient: () => ({}),
}));

vi.mock('@/lib/supabase/games', () => ({
  getGameById: db.getGameById,
}));

vi.mock('@/lib/supabase/assassin-consult', () => ({
  loadConsult: db.loadConsult,
  chooseConsultMode: db.chooseConsultMode,
  pickConsultPartner: db.pickConsultPartner,
  insertPollVote: db.insertPollVote,
}));

vi.mock('@/lib/broadcast', () => ({
  broadcastPhaseTransition: db.broadcastPhaseTransition,
}));

import { POST as choose } from '@/app/api/games/[gameId]/assassin-consult/route';
import { POST as pick } from '@/app/api/games/[gameId]/assassin-consult/partner/route';
import { POST as vote } from '@/app/api/games/[gameId]/assassin-consult/vote/route';

const SEATS = ['merlin', 'assassin', 'morgana', 'servant', 'oberon'];
const cast: ConsultCast = { assassinId: 'assassin', teammateIds: ['morgana', 'oberon'], playerIds: SEATS };
const none: ConsultRecord = { mode: null, startedAt: null, partnerId: null, votes: [] };

function game(overrides: Partial<Game> = {}): Game {
  return { id: 'game-1', room_id: 'room-1', phase: 'assassin', seating_order: SEATS, current_quest: 4, ...overrides } as Game;
}

type Route = (request: Request, context: { params: Promise<{ gameId: string }> }) => Promise<Response>;

async function call(
  route: Route,
  body: unknown
): Promise<{ status: number; body: { data?: Record<string, unknown>; error?: { code: string } } }> {
  const response = await route(
    new Request('http://test/api/games/game-1/assassin-consult', { method: 'POST', body: JSON.stringify(body) }),
    { params: Promise.resolve({ gameId: 'game-1' }) }
  );
  return { status: response.status, body: await response.json() };
}

function signedInAs(id: string | null, record: ConsultRecord = none) {
  db.getCurrentUser.mockResolvedValue(id ? { id } : null);
  db.loadConsult.mockResolvedValue({ cast, record });
}

beforeEach(() => {
  vi.clearAllMocks();
  db.getGameById.mockResolvedValue(game());
  db.chooseConsultMode.mockResolvedValue(true);
  db.pickConsultPartner.mockResolvedValue(true);
  db.insertPollVote.mockResolvedValue(true);
});

describe('POST /api/games/[gameId]/assassin-consult', () => {
  it('the Assassin opens a poll: written with the server time, and every browser is told', async () => {
    signedInAs('assassin');
    const res = await call(choose, { mode: 'poll' });
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({ mode: 'poll' });
    expect(db.chooseConsultMode).toHaveBeenCalledWith({}, 'game-1', 'poll', expect.stringMatching(/^\d{4}-\d\d-\d\dT/));
    expect(db.broadcastPhaseTransition).toHaveBeenCalledWith('game-1', 'assassin', 'assassin', 'assassin_phase', 4);
  });

  it('refuses whoever is not signed in, not in the game, or not the Assassin', async () => {
    signedInAs(null);
    expect((await call(choose, { mode: 'poll' })).status).toBe(401);
    signedInAs('a-stranger');
    expect((await call(choose, { mode: 'poll' })).body.error?.code).toBe('NOT_IN_GAME');
    signedInAs('morgana');
    const res = await call(choose, { mode: 'talk' });
    expect(res.status).toBe(403);
    expect(res.body.error?.code).toBe('NOT_ASSASSIN');
    expect(db.chooseConsultMode).not.toHaveBeenCalled();
  });

  it('refuses outside the assassin phase, and a way that is neither', async () => {
    signedInAs('assassin');
    db.getGameById.mockResolvedValue(game({ phase: 'quest' }));
    expect((await call(choose, { mode: 'poll' })).body.error?.code).toBe('INVALID_PHASE');
    db.getGameById.mockResolvedValue(game());
    expect((await call(choose, { mode: 'shout' })).body.error?.code).toBe('INVALID_REQUEST');
    expect((await call(choose, {})).body.error?.code).toBe('INVALID_REQUEST');
    db.getGameById.mockResolvedValue(null);
    expect((await call(choose, { mode: 'poll' })).status).toBe(404);
  });

  it('a second choice is refused, also when two arrive at once', async () => {
    signedInAs('assassin', { ...none, mode: 'poll', startedAt: Date.now() });
    expect((await call(choose, { mode: 'talk' })).body.error?.code).toBe('CONSULT_ALREADY_CHOSEN');
    signedInAs('assassin');
    db.chooseConsultMode.mockResolvedValue(false); // the other request wrote first
    const res = await call(choose, { mode: 'talk' });
    expect(res.status).toBe(409);
    expect(res.body.error?.code).toBe('CONSULT_ALREADY_CHOSEN');
    expect(db.broadcastPhaseTransition).not.toHaveBeenCalled();
  });
});

describe('POST /api/games/[gameId]/assassin-consult/partner', () => {
  const talking = (partnerId: string | null = null): ConsultRecord => ({ mode: 'talk', startedAt: Date.now() - 5_000, partnerId, votes: [] });

  it('the Assassin picks an evil teammate, the hidden one too', async () => {
    signedInAs('assassin', talking());
    const res = await call(pick, { player_id: 'oberon' });
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({ partner_id: 'oberon' });
    expect(db.pickConsultPartner).toHaveBeenCalledWith({}, 'game-1', 'oberon', expect.any(String));
    expect(db.broadcastPhaseTransition).toHaveBeenCalled();
  });

  it('refuses a good player, a second pick, a pick after the time, and anyone else picking', async () => {
    signedInAs('assassin', talking());
    expect((await call(pick, { player_id: 'merlin' })).body.error?.code).toBe('INVALID_TARGET');
    signedInAs('assassin', talking('morgana'));
    expect((await call(pick, { player_id: 'oberon' })).body.error?.code).toBe('CONSULT_ALREADY_CHOSEN');
    signedInAs('assassin', { mode: 'talk', startedAt: Date.now() - 51_000, partnerId: null, votes: [] });
    expect((await call(pick, { player_id: 'morgana' })).body.error?.code).toBe('CONSULT_CLOSED');
    signedInAs('morgana', talking());
    expect((await call(pick, { player_id: 'oberon' })).body.error?.code).toBe('NOT_ASSASSIN');
    expect(db.pickConsultPartner).not.toHaveBeenCalled();
  });

  it('two picks at once: one is written', async () => {
    signedInAs('assassin', talking());
    db.pickConsultPartner.mockResolvedValue(false);
    const res = await call(pick, { player_id: 'morgana' });
    expect(res.status).toBe(409);
    expect(res.body.error?.code).toBe('CONSULT_ALREADY_CHOSEN');
  });
});

describe('POST /api/games/[gameId]/assassin-consult/vote', () => {
  const polling = (votes: ConsultRecord['votes'] = []): ConsultRecord => ({ mode: 'poll', startedAt: Date.now() - 5_000, partnerId: null, votes });

  it('an evil teammate answers', async () => {
    signedInAs('oberon', polling());
    const res = await call(vote, { suspect_id: 'merlin' });
    expect(res.status).toBe(200);
    expect(db.insertPollVote).toHaveBeenCalledWith({}, { game_id: 'game-1', voter_id: 'oberon', suspect_id: 'merlin' });
    expect(db.broadcastPhaseTransition).toHaveBeenCalled();
  });

  it('refuses a good player, the Assassin, a second answer and a late one', async () => {
    signedInAs('merlin', polling());
    expect((await call(vote, { suspect_id: 'servant' })).body.error?.code).toBe('NOT_A_TEAMMATE');
    signedInAs('assassin', polling());
    expect((await call(vote, { suspect_id: 'merlin' })).body.error?.code).toBe('NOT_A_TEAMMATE');
    signedInAs('morgana', polling([{ voter_id: 'morgana', suspect_id: 'merlin' }]));
    expect((await call(vote, { suspect_id: 'servant' })).body.error?.code).toBe('ALREADY_ANSWERED');
    signedInAs('morgana', { mode: 'poll', startedAt: Date.now() - 31_000, partnerId: null, votes: [] });
    expect((await call(vote, { suspect_id: 'merlin' })).body.error?.code).toBe('CONSULT_CLOSED');
    expect(db.insertPollVote).not.toHaveBeenCalled();
  });

  it('two answers at once from one teammate: one is stored', async () => {
    signedInAs('morgana', polling());
    db.insertPollVote.mockResolvedValue(false); // the primary key refused it
    const res = await call(vote, { suspect_id: 'merlin' });
    expect(res.status).toBe(409);
    expect(res.body.error?.code).toBe('ALREADY_ANSWERED');
  });
});
