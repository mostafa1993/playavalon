import {
  LOYAL_EDICTS_IN_DECK,
  LOYAL_EDICTS_TO_WIN,
  SMALL_TABLE,
  TRAITOR_EDICTS_IN_DECK,
  TRAITOR_EDICTS_TO_WIN,
  UNREST_LIMIT,
  USURPER_CROWN_THRESHOLD,
  USURPER_MAX_PLAYERS,
  USURPER_MIN_PLAYERS,
  VETO_THRESHOLD,
  roleCounts,
  traitorTrack,
} from '@/lib/usurper/setup';
import { NAMES, W, a, cap, label } from '@/lib/usurper/names';
import { GAME_STORY, POWER_TEXT } from '@/lib/usurper/text';
import type { Power } from '@/lib/usurper/types';
import { Credit } from './Credit';

const TABLE_SIZES = Array.from(
  { length: USURPER_MAX_PLAYERS - USURPER_MIN_PLAYERS + 1 },
  (_, i) => USURPER_MIN_PLAYERS + i
);

/** One column of the powers table per track: 5-6, 7-8 and 9-10 players */
const TRACK_COLUMNS = [
  { label: '5–6 players', track: traitorTrack(5) },
  { label: '7–8 players', track: traitorTrack(7) },
  { label: '9–10 players', track: traitorTrack(9) },
];

const POWERS: Power[] = ['inquiry', 'appointment', 'foresight', 'execution'];

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-2">
      <h3 className="font-display text-lg font-bold text-avalon-gold">{title}</h3>
      <div className="space-y-2 text-sm leading-relaxed text-avalon-text-secondary">{children}</div>
    </section>
  );
}

const cell = 'border border-avalon-dark-border/60 px-2 py-1.5';

/**
 * The rules of Usurper, for the rules page and the in-game help. The names in
 * them come from names.yml.
 */
export function UsurperRules() {
  const { inquiry, appointment } = NAMES.powers;

  return (
    <div className="space-y-6">
      <Section title="The game in short">
        <p>
          {GAME_STORY} Most of the players are{' '}
          <strong className="text-good-light">{W.loyalists}</strong>. A few are{' '}
          <strong className="text-evil-light">{W.traitors}</strong>, and one of the {W.traitors} is the{' '}
          <strong className="text-evil-light">{W.usurper}</strong>.
        </p>
        <p>
          Each round the {W.table} elects {a(W.regent)} and {a(W.steward)}, and the two of them pass
          one {W.edict} from a deck of {LOYAL_EDICTS_IN_DECK} {W.loyalEdicts} and{' '}
          {TRAITOR_EDICTS_IN_DECK} {W.traitorEdicts}. Nobody else sees what they drew, so everyone
          has to work out who can be trusted.
        </p>
      </Section>

      <Section title="How to win">
        <p>
          <strong className="text-good-light">{W.loyalists}</strong> win when {LOYAL_EDICTS_TO_WIN}{' '}
          {W.loyalEdicts} are passed, or when the {W.usurper} is {W.executed}.
        </p>
        <p>
          <strong className="text-evil-light">{W.traitors}</strong> win when {TRAITOR_EDICTS_TO_WIN}{' '}
          {W.traitorEdicts} are passed, or when the {W.usurper} is elected {W.steward} at any time
          after the {USURPER_CROWN_THRESHOLD}rd {W.traitorEdict}. Getting the {W.usurper} elected is
          the {W.traitors}’ main road to victory, so the {W.usurper} should look as much like{' '}
          {a(W.loyalist)} as possible.
        </p>
      </Section>

      <Section title="Roles">
        <table className="w-full border-collapse text-center text-sm">
          <thead>
            <tr className="text-avalon-text-muted">
              <th className={cell}>Players</th>
              <th className={cell}>{W.loyalists}</th>
              <th className={cell}>{W.traitors}</th>
              <th className={cell}>{W.usurper}</th>
            </tr>
          </thead>
          <tbody>
            {TABLE_SIZES.map((count) => {
              const roles = roleCounts(count);
              return (
                <tr key={count}>
                  <td className={cell}>{count}</td>
                  <td className={`${cell} text-good-light`}>{roles.loyalists}</td>
                  <td className={`${cell} text-evil-light`}>{roles.traitors}</td>
                  <td className={`${cell} text-evil-light`}>1</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <p>
          {W.loyalists} know only their own role. {W.traitors} know each other and the {W.usurper}.
          With 5 or 6 players the {W.usurper} also knows the {W.traitor}; from 7 players the{' '}
          {W.usurper} knows nobody.
        </p>
      </Section>

      <Section title="A round">
        <p>
          <strong className="text-avalon-text">
            1. The {W.regent} names {a(W.steward)}.
          </strong>{' '}
          The office of {W.regent} moves one seat clockwise each round. The {W.regent} picks any
          other living player, except the {W.regent} and {W.steward} of the last elected government,
          and may talk the choice over with the table first. With {SMALL_TABLE} or fewer players
          alive, only the last {W.steward} is barred. This bars only the {W.steward}’s seat: anyone
          may be {W.regent}, even the last {W.steward}.
        </p>
        <p>
          <strong className="text-avalon-text">2. Everyone votes.</strong> Every living player, the{' '}
          {W.regent} and the nominee included, votes {W.aye} or {W.nay}, and the votes are shown all
          at once. More than half voting {W.aye} elects the pair; a tie fails. Once{' '}
          {USURPER_CROWN_THRESHOLD} {W.traitorEdicts} are on the board, electing the {W.usurper} as{' '}
          {W.steward} ends the game. Any other {W.steward} elected from then on is known not to be
          the {W.usurper}.
        </p>
        <p>
          <strong className="text-avalon-text">3. They pass {a(W.edict)}.</strong> The {W.regent}{' '}
          draws 3 {W.edicts}, throws one away face down and hands 2 to the {W.steward}, who throws
          one away and passes the other. The two may not talk or signal during this, and each must
          choose on purpose, never at random. Thrown-away {W.edicts} are never shown: the table has
          only the word of the two, and afterwards both may say anything about what they held, true
          or not.
        </p>
        <p>
          When fewer than 3 {W.edicts} are left in the deck after this, they are shuffled together
          with the thrown-away {W.edicts} into a new deck.
        </p>
        <p>
          <strong className="text-avalon-text">4. The {W.regent} may get a power.</strong> Some{' '}
          {W.traitorEdicts} give the {W.regent} who passed them a power, which must be used before
          the next round. The {W.regent} may talk it over with the table, but the choice is theirs
          alone. A power is used once, and doesn’t carry over to a later round.
        </p>
      </Section>

      <Section title={label(W.unrest)}>
        <p>
          Every government that fails adds one to {W.unrest}. On the {UNREST_LIMIT}rd failure in a
          row the top {W.edict} of the deck is passed by itself: it gives no power, {W.unrest}{' '}
          returns to zero and nobody is barred from being {W.steward} in the next round. If fewer
          than 3 {W.edicts} are then left in the deck, the thrown-away {W.edicts} are shuffled back
          in. {cap(W.unrest)} also returns to zero whenever a government passes {a(W.edict)}.
        </p>
      </Section>

      <Section title="Powers">
        <ul className="space-y-1.5">
          {POWERS.map((power) => (
            <li key={power}>
              <strong className="text-avalon-text">{POWER_TEXT[power].name}.</strong> {POWER_TEXT[power].rule}
            </li>
          ))}
        </ul>
        <table className="w-full border-collapse text-center text-sm">
          <thead>
            <tr className="text-avalon-text-muted">
              <th className={cell}>{W.traitorEdict}</th>
              {TRACK_COLUMNS.map((column) => (
                <th key={column.label} className={cell}>
                  {column.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {Array.from({ length: TRAITOR_EDICTS_TO_WIN }).map((_, slot) => (
              <tr key={slot}>
                <td className={cell}>{slot + 1}</td>
                {TRACK_COLUMNS.map((column) => {
                  const power = column.track[slot];
                  const last = slot === TRAITOR_EDICTS_TO_WIN - 1;
                  return (
                    <td key={column.label} className={cell}>
                      {last ? (
                        <span className="text-evil-light">{W.traitors} win</span>
                      ) : power ? (
                        POWER_TEXT[power].name
                      ) : (
                        <span className="text-avalon-text-muted">—</span>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </Section>

      <Section title={cap(W.veto)}>
        <p>
          Once {VETO_THRESHOLD} {W.traitorEdicts} are on the board, the {W.steward} may ask for{' '}
          {a(W.veto)} on both {W.edicts} instead of passing one. If the {W.regent} agrees, both are
          thrown away and the government counts as failed, so {W.unrest} grows by one. If the{' '}
          {W.regent} refuses, the {W.steward} must pass one of the two.
        </p>
      </Section>

      <Section title="Lying">
        <p>
          Anyone may lie about anything hidden: their role, the {W.edicts} they held, what{' '}
          {a(W.inquiry)} showed. The game itself announces the two things that can’t be hidden: the{' '}
          {W.usurper} being {W.executed}, and the {W.usurper} being elected {W.steward} late in the
          game.
        </p>
      </Section>

      <Section title="Tips">
        <ul className="list-disc space-y-1.5 pl-5">
          <li>
            Everyone should claim to be {a(W.loyalist)}. The {W.loyalists} hold most of the votes
            and can shut out anyone who admits to being {a(W.traitor)}. {W.loyalists} usually do
            best by telling the truth: they are solving a puzzle together.
          </li>
          <li>
            The {W.usurper} should play like {a(W.loyalist)}: pass {W.loyalEdicts}, vote for
            governments that look trustworthy, and stay out of fights. The trust that builds is
            what gets the {W.usurper} elected {W.steward} late in the game.
          </li>
          <li>
            {W.loyalists} gain from slowing down and talking over what is known. {W.traitors} gain
            from rushed votes and confusion.
          </li>
          <li>
            Ask players to explain what they did, and ask a candidate beforehand whom they would{' '}
            {inquiry.act}, {appointment.act} or {W.execute}.
          </li>
          <li>
            When {a(W.traitorEdict)} passes, only three things can be to blame: the {W.regent}, the{' '}
            {W.steward} or the deck.
          </li>
        </ul>
      </Section>

      <Credit className="border-t border-avalon-dark-border/60 pt-3" />
    </div>
  );
}
