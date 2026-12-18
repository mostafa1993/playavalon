/**
 * What the Assassin's consultation with the evil team gave, as text for the
 * strike prompt (decide-assassin.yml): the poll's answers, or whom it talked
 * with (the talk itself is in the game so far).
 */

import type { GameObservation } from '../types/Observation.js';

export function renderConsultation(game: GameObservation): string {
  const consult = game.assassin_phase?.consult ?? null;
  const name = (id: string) => game.players.find((p) => p.id === id)?.display_name ?? 'an unknown player';
  if (!consult) return 'You did not consult your evil teammates.';
  if (consult.poll) {
    const answers = consult.poll.results ?? [];
    if (answers.length === 0) return 'You polled your evil teammates: nobody answered in time.';
    return [
      'You polled your evil teammates. Whoever answered is evil, so none of them is Merlin. Their answers:',
      ...answers.map((a) => `  ${name(a.voter_id)} suggests ${name(a.suspect_id)}`),
    ].join('\n');
  }
  const partner = consult.talk?.partner_id;
  return partner
    ? `You talked with your evil teammate ${name(partner)} (so ${name(partner)} is not Merlin): the talk is at the end of the game so far.`
    : 'You chose to talk with a teammate, but picked nobody in time.';
}
