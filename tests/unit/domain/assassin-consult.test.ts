import { describe, expect, it } from 'vitest';
import {
  POLL_SECONDS,
  TALK_SECONDS,
  canChooseConsult,
  checkChooseConsult,
  checkPickPartner,
  checkPollVote,
  consultCast,
  consultClosed,
  consultRecord,
  consultRemainingMs,
  consultView,
  countdownColor,
  isTableHelper,
  microphoneOpen,
  pollCandidateIds,
  speaksAs,
  type ConsultCast,
  type ConsultRecord,
} from '@/lib/domain/assassin-consult';

// Seven players: the Assassin, Morgana and Oberon are evil; Oberon is hidden from the Assassin.
const SEATS = ['merlin', 'assassin', 'percival', 'morgana', 'servant1', 'oberon', 'servant2'];
const ROLES = [
  { player_id: 'merlin', role: 'good', special_role: 'merlin' },
  { player_id: 'assassin', role: 'evil', special_role: 'assassin' },
  { player_id: 'percival', role: 'good', special_role: 'percival' },
  { player_id: 'morgana', role: 'evil', special_role: 'morgana' },
  { player_id: 'servant1', role: 'good', special_role: 'servant' },
  { player_id: 'oberon', role: 'evil', special_role: 'oberon_standard' },
  { player_id: 'servant2', role: 'good', special_role: 'servant' },
];
const cast = consultCast(ROLES, SEATS) as ConsultCast;
const T0 = 1_000_000;
const nameOf = (id: string) => id.toUpperCase();

const none: ConsultRecord = { mode: null, startedAt: null, partnerId: null, votes: [] };
const poll = (votes: ConsultRecord['votes'] = []): ConsultRecord => ({ mode: 'poll', startedAt: T0, partnerId: null, votes });
const talk = (partnerId: string | null = null): ConsultRecord => ({ mode: 'talk', startedAt: T0, partnerId, votes: [] });

describe('who is consulted', () => {
  it('every other evil player, the hidden Oberon too, in seating order', () => {
    expect(cast).toEqual({ assassinId: 'assassin', teammateIds: ['morgana', 'oberon'], playerIds: SEATS });
  });

  it('nobody in a game with no Assassin', () => {
    expect(consultCast(ROLES.filter((r) => r.special_role !== 'assassin'), SEATS)).toBeNull();
  });

  it('reads the consultation from the game row', () => {
    expect(
      consultRecord(
        { assassin_consult_mode: 'talk', assassin_consult_started_at: '2026-12-18T10:00:00.000Z', assassin_consult_partner_id: 'morgana' },
        []
      )
    ).toEqual({ mode: 'talk', startedAt: Date.parse('2026-12-18T10:00:00.000Z'), partnerId: 'morgana', votes: [] });
    expect(
      consultRecord({ assassin_consult_mode: null, assassin_consult_started_at: null, assassin_consult_partner_id: null }, [])
    ).toEqual(none);
  });
});

describe('choosing how to consult', () => {
  it('the Assassin chooses, a poll or a talk, once', () => {
    expect(canChooseConsult(none, cast, 'assassin')).toBe(true);
    expect(checkChooseConsult(none, cast, 'assassin', 'poll')).toBeNull();
    expect(checkChooseConsult(none, cast, 'assassin', 'talk')).toBeNull();
    expect(checkChooseConsult(none, cast, 'assassin', 'both')?.code).toBe('INVALID_REQUEST');
    expect(canChooseConsult(poll(), cast, 'assassin')).toBe(false);
    expect(checkChooseConsult(poll(), cast, 'assassin', 'talk')?.code).toBe('CONSULT_ALREADY_CHOSEN');
    expect(checkChooseConsult(talk(), cast, 'assassin', 'poll')?.code).toBe('CONSULT_ALREADY_CHOSEN');
  });

  it('nobody else chooses', () => {
    expect(canChooseConsult(none, cast, 'morgana')).toBe(false);
    expect(checkChooseConsult(none, cast, 'morgana', 'poll')?.code).toBe('NOT_ASSASSIN');
    expect(checkChooseConsult(none, cast, 'merlin', 'talk')?.code).toBe('NOT_ASSASSIN');
  });

  it('an Assassin with no evil teammate has nobody to consult', () => {
    const alone = { ...cast, teammateIds: [] };
    expect(canChooseConsult(none, alone, 'assassin')).toBe(false);
    expect(checkChooseConsult(none, alone, 'assassin', 'poll')?.code).toBe('INVALID_REQUEST');
  });
});

describe('the poll', () => {
  it('runs for 30 seconds, and closes sooner once every teammate has answered', () => {
    expect(POLL_SECONDS).toBe(30);
    expect(consultRemainingMs(poll(), T0 + 10_000)).toBe(20_000);
    expect(consultClosed(poll(), cast, T0 + 29_999)).toBe(false);
    expect(consultClosed(poll(), cast, T0 + 30_000)).toBe(true);
    const one = poll([{ voter_id: 'morgana', suspect_id: 'merlin' }]);
    expect(consultClosed(one, cast, T0 + 5_000)).toBe(false);
    const all = poll([
      { voter_id: 'morgana', suspect_id: 'merlin' },
      { voter_id: 'oberon', suspect_id: 'percival' },
    ]);
    expect(consultClosed(all, cast, T0 + 5_000)).toBe(true);
  });

  it('a teammate names any player but themselves and the Assassin', () => {
    expect(pollCandidateIds(cast, 'morgana')).toEqual(['merlin', 'percival', 'servant1', 'oberon', 'servant2']);
    expect(checkPollVote(poll(), cast, 'morgana', 'merlin', T0 + 1_000)).toBeNull();
    expect(checkPollVote(poll(), cast, 'oberon', 'morgana', T0 + 1_000)).toBeNull();
    expect(checkPollVote(poll(), cast, 'morgana', 'morgana', T0 + 1_000)?.code).toBe('INVALID_TARGET');
    expect(checkPollVote(poll(), cast, 'morgana', 'assassin', T0 + 1_000)?.code).toBe('INVALID_TARGET');
    expect(checkPollVote(poll(), cast, 'morgana', 'nobody', T0 + 1_000)?.code).toBe('INVALID_TARGET');
    expect(checkPollVote(poll(), cast, 'morgana', undefined, T0 + 1_000)?.code).toBe('INVALID_TARGET');
  });

  it('only evil teammates answer: once, while it is open', () => {
    expect(checkPollVote(poll(), cast, 'merlin', 'percival', T0 + 1_000)?.code).toBe('NOT_A_TEAMMATE');
    expect(checkPollVote(poll(), cast, 'assassin', 'merlin', T0 + 1_000)?.code).toBe('NOT_A_TEAMMATE');
    const answered = poll([{ voter_id: 'morgana', suspect_id: 'merlin' }]);
    expect(checkPollVote(answered, cast, 'morgana', 'percival', T0 + 2_000)?.code).toBe('ALREADY_ANSWERED');
    expect(checkPollVote(poll(), cast, 'morgana', 'merlin', T0 + 30_000)?.code).toBe('CONSULT_CLOSED');
    expect(checkPollVote(none, cast, 'morgana', 'merlin', T0)?.code).toBe('CONSULT_NOT_OPEN');
    expect(checkPollVote(talk(), cast, 'morgana', 'merlin', T0)?.code).toBe('CONSULT_NOT_OPEN');
  });

  it("an answer from someone who isn't a teammate doesn't count", () => {
    const stray = poll([
      { voter_id: 'merlin', suspect_id: 'percival' },
      { voter_id: 'morgana', suspect_id: 'merlin' },
    ]);
    expect(consultClosed(stray, cast, T0 + 1_000)).toBe(false);
    expect(consultView(stray, cast, 'assassin', T0 + 1_000, nameOf)?.poll?.votes_in).toBe(1);
  });
});

describe('the talk', () => {
  it('runs for 50 seconds from the choice, picking included', () => {
    expect(TALK_SECONDS).toBe(50);
    expect(consultRemainingMs(talk(), T0 + 20_000)).toBe(30_000);
    expect(consultClosed(talk('morgana'), cast, T0 + 49_999)).toBe(false);
    expect(consultClosed(talk('morgana'), cast, T0 + 50_000)).toBe(true);
    expect(consultClosed(talk(), cast, T0 + 50_000)).toBe(true);
  });

  it('the Assassin picks one evil teammate, seen or hidden: once, in time', () => {
    expect(checkPickPartner(talk(), cast, 'assassin', 'morgana', T0 + 5_000)).toBeNull();
    expect(checkPickPartner(talk(), cast, 'assassin', 'oberon', T0 + 5_000)).toBeNull();
    expect(checkPickPartner(talk(), cast, 'assassin', 'merlin', T0 + 5_000)?.code).toBe('INVALID_TARGET');
    expect(checkPickPartner(talk(), cast, 'assassin', 'assassin', T0 + 5_000)?.code).toBe('INVALID_TARGET');
    expect(checkPickPartner(talk(), cast, 'assassin', undefined, T0 + 5_000)?.code).toBe('INVALID_TARGET');
    expect(checkPickPartner(talk('morgana'), cast, 'assassin', 'oberon', T0 + 6_000)?.code).toBe('CONSULT_ALREADY_CHOSEN');
    expect(checkPickPartner(talk(), cast, 'assassin', 'morgana', T0 + 50_000)?.code).toBe('CONSULT_CLOSED');
  });

  it('nobody else picks, and not without a talk', () => {
    expect(checkPickPartner(talk(), cast, 'morgana', 'oberon', T0 + 5_000)?.code).toBe('NOT_ASSASSIN');
    expect(checkPickPartner(none, cast, 'assassin', 'morgana', T0)?.code).toBe('CONSULT_NOT_OPEN');
    expect(checkPickPartner(poll(), cast, 'assassin', 'morgana', T0)?.code).toBe('CONSULT_NOT_OPEN');
  });
});

describe('whose microphone is open in the assassin phase', () => {
  it("the Assassin's, always", () => {
    expect(speaksAs(none, cast, 'assassin', T0, false)).toBe('assassin');
    expect(speaksAs(poll(), cast, 'assassin', T0 + 99_000, false)).toBe('assassin');
    expect(speaksAs(talk('morgana'), cast, 'assassin', T0 + 99_000, false)).toBe('assassin');
  });

  it("the picked teammate's, while the talk runs", () => {
    expect(speaksAs(talk('morgana'), cast, 'morgana', T0 + 10_000, false)).toBe('partner');
    expect(speaksAs(talk('morgana'), cast, 'morgana', T0 + 50_000, false)).toBeNull();
    expect(speaksAs(talk('morgana'), cast, 'oberon', T0 + 10_000, false)).toBeNull();
    expect(speaksAs(talk(), cast, 'morgana', T0 + 10_000, false)).toBeNull();
  });

  it("nobody else's: not a good player's, not a teammate's during a poll", () => {
    expect(speaksAs(none, cast, 'merlin', T0, false)).toBeNull();
    expect(speaksAs(none, cast, 'morgana', T0, false)).toBeNull();
    expect(speaksAs(poll(), cast, 'morgana', T0 + 5_000, false)).toBeNull();
  });

  it("a table helper's, whatever their role", () => {
    expect(speaksAs(none, cast, 'merlin', T0, true)).toBe('helper');
    expect(speaksAs(talk('morgana'), cast, 'servant1', T0 + 99_000, true)).toBe('helper');
    expect(speaksAs(talk('morgana'), cast, 'morgana', T0 + 10_000, true)).toBe('partner');
    expect(speaksAs(none, cast, 'assassin', T0, true)).toBe('assassin');
  });

  it("a browser closes the picked teammate's the moment its own countdown ends", () => {
    expect(microphoneOpen('partner', true)).toBe(true);
    expect(microphoneOpen('partner', false)).toBe(false);
    expect(microphoneOpen('assassin', false)).toBe(true);
    expect(microphoneOpen('helper', false)).toBe(true);
    expect(microphoneOpen(null, true)).toBe(false);
  });

  it('the countdown turns yellow at 40% left and red at 20%', () => {
    expect(countdownColor(1)).toBe('green');
    expect(countdownColor(0.41)).toBe('green');
    expect(countdownColor(0.4)).toBe('yellow');
    expect(countdownColor(0.21)).toBe('yellow');
    expect(countdownColor(0.2)).toBe('red');
    expect(countdownColor(0)).toBe('red');
  });

  it('a table helper is named in the setting, case and spaces ignored', () => {
    expect(isTableHelper('mostafa', 'mostafa')).toBe(true);
    expect(isTableHelper('Mostafa', ' ali , MOSTAFA ')).toBe(true);
    expect(isTableHelper('mostafa2', 'mostafa')).toBe(false);
    expect(isTableHelper('mostafa', undefined)).toBe(false);
    expect(isTableHelper('mostafa', '')).toBe(false);
    expect(isTableHelper(null, 'mostafa')).toBe(false);
    expect(isTableHelper('', ' , ')).toBe(false);
  });
});

describe('what each player sees of the consultation', () => {
  it('nothing until a way is chosen', () => {
    expect(consultView(none, cast, 'assassin', T0, nameOf)).toBeNull();
  });

  it('an open poll: everyone the count; a teammate their own part; nobody the answers', () => {
    const open = poll([{ voter_id: 'morgana', suspect_id: 'merlin' }]);
    const now = T0 + 10_000;
    const forAssassin = consultView(open, cast, 'assassin', now, nameOf)!;
    expect(forAssassin).toMatchObject({ mode: 'poll', duration_ms: 30_000, remaining_ms: 20_000, closed: false, talk: null });
    expect(forAssassin.poll).toEqual({
      voters_total: 2,
      votes_in: 1,
      can_vote: false,
      my_vote_id: null,
      candidate_ids: [],
      results: null,
    });
    const forOberon = consultView(open, cast, 'oberon', now, nameOf)!.poll!;
    expect(forOberon).toMatchObject({ can_vote: true, my_vote_id: null, results: null });
    expect(forOberon.candidate_ids).toEqual(['merlin', 'percival', 'morgana', 'servant1', 'servant2']);
    const forMorgana = consultView(open, cast, 'morgana', now, nameOf)!.poll!;
    expect(forMorgana).toMatchObject({ can_vote: false, my_vote_id: 'merlin', results: null });
    const forMerlin = consultView(open, cast, 'merlin', now, nameOf)!.poll!;
    expect(forMerlin).toEqual({ voters_total: 2, votes_in: 1, can_vote: false, my_vote_id: null, candidate_ids: [], results: null });
  });

  it('a closed poll: the Assassin alone sees who suggested whom, by name', () => {
    const closed = poll([
      { voter_id: 'oberon', suspect_id: 'percival' },
      { voter_id: 'morgana', suspect_id: 'merlin' },
    ]);
    const now = T0 + 12_000;
    const forAssassin = consultView(closed, cast, 'assassin', now, nameOf)!;
    expect(forAssassin).toMatchObject({ closed: true, remaining_ms: 0 });
    expect(forAssassin.poll!.results).toEqual([
      { voter_id: 'morgana', voter_display_name: 'MORGANA', suspect_id: 'merlin', suspect_display_name: 'MERLIN' },
      { voter_id: 'oberon', voter_display_name: 'OBERON', suspect_id: 'percival', suspect_display_name: 'PERCIVAL' },
    ]);
    for (const viewer of ['morgana', 'oberon', 'merlin', 'servant1']) {
      const view = consultView(closed, cast, viewer, now, nameOf)!.poll!;
      expect(view.results).toBeNull();
      expect(view.can_vote).toBe(false);
    }
  });

  it('a poll closed by the clock shows the Assassin the answers that came', () => {
    const late = poll([{ voter_id: 'oberon', suspect_id: 'servant1' }]);
    const view = consultView(late, cast, 'assassin', T0 + 31_000, nameOf)!;
    expect(view.closed).toBe(true);
    expect(view.poll!.results).toHaveLength(1);
    expect(consultView(late, cast, 'morgana', T0 + 31_000, nameOf)!.poll!.can_vote).toBe(false);
  });

  it('a talk: the Assassin alone sees the teammates to pick from, names only', () => {
    const now = T0 + 5_000;
    const forAssassin = consultView(talk(), cast, 'assassin', now, nameOf)!;
    expect(forAssassin).toMatchObject({ mode: 'talk', duration_ms: 50_000, remaining_ms: 45_000, closed: false, poll: null });
    expect(forAssassin.talk).toEqual({
      partner_id: null,
      partner_display_name: null,
      can_pick: true,
      teammates: [
        { id: 'morgana', display_name: 'MORGANA' },
        { id: 'oberon', display_name: 'OBERON' },
      ],
    });
    for (const viewer of ['morgana', 'oberon', 'merlin']) {
      expect(consultView(talk(), cast, viewer, now, nameOf)!.talk).toEqual({
        partner_id: null,
        partner_display_name: null,
        can_pick: false,
        teammates: null,
      });
    }
  });

  it('a talk under way: everyone sees who is talked to; the list is gone', () => {
    const now = T0 + 20_000;
    for (const viewer of ['assassin', 'morgana', 'merlin']) {
      expect(consultView(talk('oberon'), cast, viewer, now, nameOf)!.talk).toEqual({
        partner_id: 'oberon',
        partner_display_name: 'OBERON',
        can_pick: false,
        teammates: null,
      });
    }
  });

  it('a talk whose time passed with nobody picked can no longer be picked for', () => {
    const view = consultView(talk(), cast, 'assassin', T0 + 50_000, nameOf)!;
    expect(view).toMatchObject({ closed: true, remaining_ms: 0 });
    expect(view.talk).toMatchObject({ can_pick: false, teammates: null });
  });
});
