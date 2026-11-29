/**
 * Unit tests for POST /api/rooms/[code]/config, with the database calls
 * stubbed: the manager changes the bot count in the lobby; fewer bots send the
 * newest ones away, and bots only ever fill seats people haven't taken.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { Room } from '@/types/database';
import type { RoomMember } from '@/lib/domain/room-members';

const db = vi.hoisted(() => ({
  getCurrentUser: vi.fn(),
  findRoomByCode: vi.fn(),
  getRoomMembers: vi.fn(),
  update: vi.fn(),
  removed: vi.fn(),
}));

vi.mock('@/lib/supabase/server', () => ({
  getCurrentUser: db.getCurrentUser,
  createServiceClient: () => ({
    from: (table: string) =>
      table === 'rooms'
        ? {
            update: (values: unknown) => {
              db.update(values);
              const chain = { eq: () => chain, select: async () => ({ data: [{ id: 'room-1' }], error: null }) };
              return chain;
            },
          }
        : {
            delete: () => {
              const chain = {
                eq: () => chain,
                in: async (_column: string, ids: string[]) => {
                  db.removed(ids);
                  return { error: null };
                },
              };
              return chain;
            },
          },
  }),
}));

vi.mock('@/lib/supabase/rooms', () => ({
  findRoomByCode: db.findRoomByCode,
  getRoomMembers: db.getRoomMembers,
}));

import { POST } from '@/app/api/rooms/[code]/config/route';

const CODE = 'ABCDEF';
const room = (expected_players: number, agent_count: number) =>
  ({
    id: 'room-1',
    code: CODE,
    status: 'waiting',
    manager_id: 'm',
    expected_players,
    role_config: { merlin: true },
    intro_phase_enabled: false,
    agent_count,
  }) as unknown as Room;
const person = (id: string): RoomMember => ({ player_id: id, joined_at: '2026-11-29T10:00:00Z', is_bot: false });
const bot = (id: string, minute: number): RoomMember => ({
  player_id: id,
  joined_at: `2026-11-29T10:${String(minute).padStart(2, '0')}:00Z`,
  is_bot: true,
});

async function save(body: Record<string, unknown>) {
  const response = await POST(
    new Request(`http://test/api/rooms/${CODE}/config`, { method: 'POST', body: JSON.stringify(body) }),
    { params: Promise.resolve({ code: CODE }) }
  );
  return { status: response.status, body: await response.json() };
}

describe('POST /api/rooms/[code]/config: the bot count', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    db.getCurrentUser.mockResolvedValue({ id: 'm' });
  });

  it('raises the count; the supervisor seats the new bots', async () => {
    db.findRoomByCode.mockResolvedValue(room(5, 1));
    db.getRoomMembers.mockResolvedValue([person('m'), person('h'), bot('b1', 1)]);
    const res = await save({ agent_count: 3 });
    expect(res.status).toBe(200);
    expect(res.body.data.agent_count).toBe(3);
    expect(db.update).toHaveBeenCalledWith(expect.objectContaining({ agent_count: 3 }));
    expect(db.removed).not.toHaveBeenCalled();
  });

  it('lowers the count by sending the newest bots away', async () => {
    db.findRoomByCode.mockResolvedValue(room(5, 3));
    db.getRoomMembers.mockResolvedValue([person('m'), bot('b1', 1), bot('b3', 3), bot('b2', 2)]);
    const res = await save({ agent_count: 1 });
    expect(res.status).toBe(200);
    expect(db.removed).toHaveBeenCalledWith(['b3', 'b2']);
  });

  it('lowers players and bots in one save', async () => {
    db.findRoomByCode.mockResolvedValue(room(7, 5));
    db.getRoomMembers.mockResolvedValue([person('m'), person('h'), ...[1, 2, 3, 4, 5].map((n) => bot(`b${n}`, n))]);
    expect((await save({ expected_players: 5 })).status).toBe(400);
    const res = await save({ expected_players: 5, agent_count: 3 });
    expect(res.status).toBe(200);
    expect(db.removed).toHaveBeenCalledWith(['b5', 'b4']);
  });

  it('keeps a seat for a person, and fits bots in the seats people left', async () => {
    db.findRoomByCode.mockResolvedValue(room(5, 0));
    db.getRoomMembers.mockResolvedValue([person('m')]);
    expect((await save({ agent_count: 5 })).status).toBe(400);
    expect((await save({ agent_count: 4 })).status).toBe(200);

    db.getRoomMembers.mockResolvedValue([person('m'), person('a'), person('b')]);
    const tooMany = await save({ agent_count: 3 });
    expect(tooMany.status).toBe(400);
    expect(tooMany.body.error.message).toContain('Only 2 seat(s) are free for bots');
  });

  it('refuses a count that is not a whole number of 0 or more', async () => {
    db.findRoomByCode.mockResolvedValue(room(5, 0));
    db.getRoomMembers.mockResolvedValue([person('m')]);
    expect((await save({ agent_count: -1 })).status).toBe(400);
    expect((await save({ agent_count: 1.5 })).status).toBe(400);
    expect(db.update).not.toHaveBeenCalled();
  });
});
