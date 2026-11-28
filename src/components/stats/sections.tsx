'use client';

import { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, Bot, Crown, Medal, Swords, Trophy, Users } from 'lucide-react';
import {
  HALL_MIN_GAMES,
  ROLE_NAMES,
  ROLE_ORDER,
  type Award,
  type OutcomeCounts,
  type PlayerRow,
  type SideRecord,
} from '@/lib/stats/aggregate';
import { Card, Initials, Legend, Meter, OUTCOME_KEYS, OUTCOME_STYLE, OutcomeBar, Segmented, TEAM_COLOR, pct } from './parts';

// ─── How games end ──────────────────────────────────────────────────────────

export function HowGamesEnd({
  overall,
  bySetup,
  bySize,
  byOption,
}: {
  overall: OutcomeCounts;
  bySetup: Array<{ key: string; counts: OutcomeCounts }>;
  bySize: Array<{ key: string; counts: OutcomeCounts }>;
  byOption: Array<{ key: string; counts: OutcomeCounts }>;
}) {
  const [view, setView] = useState<'setup' | 'size' | 'option'>('setup');
  const rows = view === 'setup' ? bySetup : view === 'size' ? bySize : byOption;
  return (
    <Card title="How games end" subtitle="Who won, and how evil got there" icon={<Swords size={18} />}>
      <OutcomeBar counts={overall} tall label="All games" />
      <div className="mt-3">
        <Legend items={OUTCOME_KEYS.map((k) => ({ color: OUTCOME_STYLE[k].color, label: OUTCOME_STYLE[k].label }))} />
      </div>
      <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
        <h3 className="text-sm font-medium text-avalon-text-secondary">Broken down by</h3>
        <Segmented
          label="Break down by"
          value={view}
          onChange={setView}
          options={[
            { value: 'setup', label: 'Setup' },
            { value: 'size', label: 'Players' },
            { value: 'option', label: 'Options' },
          ]}
        />
      </div>
      {rows.length === 0 ? (
        <p className="mt-4 text-sm text-avalon-text-muted">No games here.</p>
      ) : (
        <ul className="mt-4 space-y-4">
          {rows.map((r) => (
            <li key={r.key}>
              <div className="mb-1.5 flex flex-col gap-0.5 text-sm sm:flex-row sm:items-baseline sm:justify-between sm:gap-3">
                <span className="min-w-0 break-words text-avalon-text">
                  {view === 'size' ? `${r.key} players` : r.key}
                </span>
                <span className="shrink-0 text-xs tabular-nums text-avalon-text-muted sm:text-sm">
                  good {pct(r.counts.good, r.counts.total)} · {r.counts.total} {r.counts.total === 1 ? 'game' : 'games'}
                </span>
              </div>
              <OutcomeBar counts={r.counts} label={r.key} />
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

// ─── Awards ─────────────────────────────────────────────────────────────────

const MEDALS = ['🥇', '🥈', '🥉'];

export function Awards({ awards }: { awards: Award[] }) {
  return (
    <Card title="Hall of fame" subtitle={`Players with ${HALL_MIN_GAMES}+ games, and a minimum for each award so one lucky game doesn't count`} icon={<Trophy size={18} />}>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {awards.map((a) => (
          <article key={a.id} className="flex flex-col rounded-xl border border-avalon-dark-border/40 bg-avalon-midnight/50 p-4">
            <h3 className="flex items-center gap-2 font-semibold text-avalon-gold">
              <Crown size={16} aria-hidden /> {a.title}
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-avalon-text-muted">{a.blurb}</p>
            {a.leaders.length === 0 ? (
              <p className="mt-auto pt-4 text-xs italic text-avalon-text-muted">Nobody yet: {a.rule}.</p>
            ) : (
              <ol className="mt-3 space-y-2">
                {a.leaders.map((l) => (
                  <li key={l.id} className="flex items-center gap-2">
                    <span className="w-5 text-center" aria-label={`place ${l.rank}`}>
                      {MEDALS[l.rank - 1]}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className={`block truncate text-sm ${l.rank === 1 ? 'font-semibold text-avalon-text' : 'text-avalon-text-secondary'}`}>
                        {l.name}
                        {l.isBot && <Bot size={12} className="ml-1 inline text-violet-300" aria-label="AI player" />}
                      </span>
                      <span className="block text-[11px] text-avalon-text-muted">{l.detail}</span>
                    </span>
                    <span className="text-sm font-semibold tabular-nums text-avalon-text">{Math.round(l.value * 100)}%</span>
                  </li>
                ))}
              </ol>
            )}
          </article>
        ))}
      </div>
    </Card>
  );
}

// ─── Players ────────────────────────────────────────────────────────────────

type SortKey = 'name' | 'games' | 'win' | 'good' | 'evil';

/** Rows shown before "Show all". */
const FIRST_ROWS = 12;

const rate = (w: number, g: number) => (g ? w / g : -1);

export function Players({ rows }: { rows: PlayerRow[] }) {
  const [tab, setTab] = useState<'records' | 'roles'>('records');
  const [showBots, setShowBots] = useState(true);
  const [sort, setSort] = useState<{ key: SortKey; desc: boolean }>({ key: 'games', desc: true });
  const [all, setAll] = useState(false);
  const visible = useMemo(() => {
    const list = rows.filter((r) => showBots || !r.isBot);
    const val = (r: PlayerRow): number | string =>
      sort.key === 'name' ? r.name.toLowerCase() : sort.key === 'games' ? r.games : sort.key === 'win' ? rate(r.wins, r.games) : sort.key === 'good' ? rate(r.goodWins, r.goodGames) : rate(r.evilWins, r.evilGames);
    return [...list].sort((a, b) => {
      const x = val(a), y = val(b);
      const c = x < y ? -1 : x > y ? 1 : b.games - a.games;
      return sort.desc ? -c : c;
    });
  }, [rows, showBots, sort]);
  const shown = all ? visible : visible.slice(0, FIRST_ROWS);
  const more = visible.length - shown.length;
  const toggle =
    visible.length > FIRST_ROWS ? (
      <div className="mt-3 text-center">
        <button
          type="button"
          onClick={() => setAll((a) => !a)}
          className="rounded-lg border border-avalon-dark-border/60 px-4 py-1.5 text-sm text-avalon-text-secondary transition hover:border-avalon-gold/60 hover:text-avalon-text"
        >
          {all ? 'Show fewer' : `Show all ${visible.length} players (${more} more)`}
        </button>
      </div>
    ) : null;

  const header = (key: SortKey, label: string, align = 'text-right') => (
    <th scope="col" className={`px-3 py-2 font-medium ${align}`} aria-sort={sort.key === key ? (sort.desc ? 'descending' : 'ascending') : 'none'}>
      <button
        type="button"
        className="inline-flex items-center gap-1 hover:text-avalon-text"
        onClick={() => setSort((s) => ({ key, desc: s.key === key ? !s.desc : key !== 'name' }))}
      >
        {label}
        {sort.key === key && (sort.desc ? <ArrowDown size={12} /> : <ArrowUp size={12} />)}
      </button>
    </th>
  );

  return (
    <Card
      title="Players"
      subtitle={tab === 'records' ? 'Wins on each side · tap a column to sort' : 'How often each player got each role'}
      icon={<Users size={18} />}
      action={
        <div className="flex flex-wrap items-center gap-3">
          <label className="flex cursor-pointer items-center gap-2 text-sm text-avalon-text-muted">
            <input type="checkbox" checked={showBots} onChange={(e) => setShowBots(e.target.checked)} className="accent-amber-500" />
            Show AI players
          </label>
          <Segmented label="Players view" value={tab} onChange={setTab} options={[{ value: 'records', label: 'Records' }, { value: 'roles', label: 'Roles' }]} />
        </div>
      }
    >
      {visible.length === 0 ? (
        <p className="text-sm text-avalon-text-muted">No players here.</p>
      ) : tab === 'records' ? (
        <div className="-mx-4 overflow-x-auto sm:mx-0">
          <table className="w-full min-w-[640px] text-sm">
            <thead className="text-xs text-avalon-text-muted">
              <tr className="border-b border-avalon-dark-border/40">
                {header('name', 'Player', 'text-left')}
                {header('games', 'Games')}
                {header('win', 'Win rate')}
                {header('good', 'As good')}
                {header('evil', 'As evil')}
                <th scope="col" className="px-3 py-2 text-left font-medium">
                  Good / evil games
                </th>
              </tr>
            </thead>
            <tbody>
              {shown.map((r) => (
                <tr key={r.id} className="border-b border-avalon-dark-border/20 last:border-0 hover:bg-avalon-dark-lighter/20">
                  <td className="px-3 py-2.5">
                    <span className="flex items-center gap-2.5">
                      <Initials name={r.name} isBot={r.isBot} />
                      <span className="truncate font-medium text-avalon-text">{r.name}</span>
                    </span>
                  </td>
                  <td className="px-3 py-2.5 text-right tabular-nums text-avalon-text-secondary">{r.games}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums font-semibold text-avalon-text">{pct(r.wins, r.games)}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums text-avalon-text-secondary">
                    {pct(r.goodWins, r.goodGames)} <span className="text-xs text-avalon-text-muted">({r.goodWins}/{r.goodGames})</span>
                  </td>
                  <td className="px-3 py-2.5 text-right tabular-nums text-avalon-text-secondary">
                    {pct(r.evilWins, r.evilGames)} <span className="text-xs text-avalon-text-muted">({r.evilWins}/{r.evilGames})</span>
                  </td>
                  <td className="w-40 px-3 py-2.5">
                    <div className="flex h-2.5 w-full gap-[2px]" role="img" aria-label={`${r.goodGames} games good, ${r.evilGames} evil`} title={`${r.goodGames} good · ${r.evilGames} evil`}>
                      {r.goodGames > 0 && <span className="h-full rounded-full" style={{ width: `${(100 * r.goodGames) / r.games}%`, background: TEAM_COLOR.good }} />}
                      {r.evilGames > 0 && <span className="h-full rounded-full" style={{ width: `${(100 * r.evilGames) / r.games}%`, background: TEAM_COLOR.evil }} />}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {toggle}
          <div className="mt-3 px-4 sm:px-0">
            <Legend items={[{ color: TEAM_COLOR.good, label: 'Games as good' }, { color: TEAM_COLOR.evil, label: 'Games as evil' }]} />
          </div>
        </div>
      ) : (
        <>
          <RolesGrid rows={shown} />
          {toggle}
        </>
      )}
    </Card>
  );
}

function RolesGrid({ rows }: { rows: PlayerRow[] }) {
  const roles = ROLE_ORDER.filter((role) => rows.some((r) => r.roles[role]));
  const max = Math.max(1, ...rows.flatMap((r) => roles.map((role) => r.roles[role] ?? 0)));
  const evil = (role: string) => !['merlin', 'percival', 'servant'].includes(role);
  return (
    <div className="-mx-4 overflow-x-auto sm:mx-0">
      <table className="w-full min-w-[640px] border-separate border-spacing-[2px] text-sm">
        <thead className="text-xs text-avalon-text-muted">
          <tr>
            <th scope="col" className="px-2 py-2 text-left font-medium">
              Player
            </th>
            {roles.map((role) => (
              <th key={role} scope="col" className="px-1 py-2 text-center font-medium">
                <span className="mx-auto mb-1 block h-1 w-6 rounded-full" style={{ background: evil(role) ? TEAM_COLOR.evil : TEAM_COLOR.good }} aria-hidden />
                {ROLE_NAMES[role] ?? role}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id}>
              <th scope="row" className="whitespace-nowrap px-2 py-1.5 text-left font-medium text-avalon-text">
                {r.name}
                {r.isBot && <Bot size={12} className="ml-1 inline text-violet-300" aria-label="AI player" />}
              </th>
              {roles.map((role) => {
                const n = r.roles[role] ?? 0;
                const base = evil(role) ? '234, 88, 12' : '14, 165, 233';
                return (
                  <td
                    key={role}
                    className="h-9 min-w-12 rounded-md text-center tabular-nums"
                    style={{ background: n ? `rgba(${base}, ${0.15 + 0.7 * (n / max)})` : 'rgba(51, 65, 85, 0.25)', color: n ? (n / max > 0.55 ? '#ffffff' : '#e2e8f0') : '#64748b' }}
                    title={`${r.name}: ${ROLE_NAMES[role] ?? role} in ${n} ${n === 1 ? 'game' : 'games'}`}
                  >
                    {n || '·'}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <div className="mt-3 px-4 sm:px-0">
        <Legend items={[{ color: TEAM_COLOR.good, label: 'Good roles' }, { color: TEAM_COLOR.evil, label: 'Evil roles' }]} />
      </div>
    </div>
  );
}

// ─── Roles ──────────────────────────────────────────────────────────────────

export function RoleWins({ rows }: { rows: Array<{ role: string; team: 'good' | 'evil'; games: number; wins: number }> }) {
  return (
    <Card title="Win rate by role" subtitle="How often each role's side won" icon={<Medal size={18} />}>
      {rows.length === 0 ? (
        <p className="text-sm text-avalon-text-muted">No games here.</p>
      ) : (
        <>
          <ul className="space-y-3">
            {rows.map((r) => (
              <li key={r.role} className="grid grid-cols-[7.5rem_1fr_auto] items-center gap-3 text-sm">
                <span className="truncate text-avalon-text-secondary">{ROLE_NAMES[r.role] ?? r.role}</span>
                <div className="h-3 rounded-r-[4px] bg-avalon-dark-lighter/40" title={`${r.wins} wins in ${r.games} games`}>
                  <div className="h-full rounded-r-[4px]" style={{ width: `${Math.max(1, (100 * r.wins) / r.games)}%`, background: TEAM_COLOR[r.team] }} />
                </div>
                <span className="w-24 text-right tabular-nums text-avalon-text">
                  {pct(r.wins, r.games)} <span className="text-xs text-avalon-text-muted">of {r.games}</span>
                </span>
              </li>
            ))}
          </ul>
          <div className="mt-4">
            <Legend items={[{ color: TEAM_COLOR.good, label: 'Good role' }, { color: TEAM_COLOR.evil, label: 'Evil role' }]} />
          </div>
        </>
      )}
    </Card>
  );
}

// ─── Bots vs people ─────────────────────────────────────────────────────────

export function BotsVsPeople({ people, bots }: { people: SideRecord; bots: SideRecord }) {
  const side = (title: string, r: SideRecord, icon: React.ReactNode) => (
    <div className="rounded-xl border border-avalon-dark-border/40 bg-avalon-midnight/50 p-4">
      <h3 className="flex items-center gap-2 text-sm font-semibold text-avalon-text">
        {icon} {title}
      </h3>
      {r.seats === 0 ? (
        <p className="mt-3 text-sm text-avalon-text-muted">No games here.</p>
      ) : (
        <dl className="mt-3 space-y-3 text-sm">
          {[
            { label: 'Overall', w: r.wins, g: r.seats, color: '#F59E0B' },
            { label: 'As good', w: r.goodWins, g: r.goodSeats, color: TEAM_COLOR.good },
            { label: 'As evil', w: r.evilWins, g: r.evilSeats, color: TEAM_COLOR.evil },
          ].map((x) => (
            <div key={x.label}>
              <div className="mb-1 flex justify-between">
                <dt className="text-avalon-text-muted">{x.label}</dt>
                <dd className="tabular-nums text-avalon-text">
                  {pct(x.w, x.g)} <span className="text-xs text-avalon-text-muted">({x.w}/{x.g})</span>
                </dd>
              </div>
              <Meter value={x.g ? x.w / x.g : null} color={x.color} />
            </div>
          ))}
        </dl>
      )}
    </div>
  );
  return (
    <Card title="AI players vs people" subtitle="Win rates per seat played" icon={<Bot size={18} />}>
      <div className="grid gap-3 sm:grid-cols-2">
        {side('People', people, <Users size={16} className="text-avalon-gold" />)}
        {side('AI players', bots, <Bot size={16} className="text-violet-300" />)}
      </div>
    </Card>
  );
}
