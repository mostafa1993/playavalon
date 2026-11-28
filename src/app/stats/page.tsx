'use client';

/**
 * The stats dashboard: every finished game, for everyone (GET /api/stats),
 * filtered by period, game night and setup, with the AI reviewer to ask.
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, BarChart3, RefreshCw } from 'lucide-react';
import {
  awards,
  botsVsPeople,
  countOutcomes,
  filterGames,
  gameNights,
  headline,
  outcomesBy,
  playerRows,
  gamesPlayed,
  roleWinRates,
  setups,
  type Period,
} from '@/lib/stats/aggregate';
import type { StatsPayload } from '@/lib/stats/types';
import { OUTCOME_STYLE, Segmented, StatTile, pct } from '@/components/stats/parts';
import { Awards, BotsVsPeople, HowGamesEnd, Players, RoleWins } from '@/components/stats/sections';
import { AskReviewer } from '@/components/stats/AskReviewer';
import { Skeleton } from '@/components/ui/Skeleton';

type PeriodKind = 'all' | 'month' | 'night';

const nightLabel = (night: string) =>
  new Date(`${night}T12:00:00`).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });

export default function StatsPage() {
  const [data, setData] = useState<StatsPayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [kind, setKind] = useState<PeriodKind>('all');
  const [night, setNight] = useState<string>('');
  const [setup, setSetup] = useState<string>('');

  const load = useCallback(async () => {
    setError(null);
    try {
      const res = await fetch('/api/stats');
      const body = await res.json();
      if (!res.ok) throw new Error(body?.error?.message ?? 'Could not load the stats');
      setData(body.data as StatsPayload);
    } catch (err) {
      setError((err as Error).message);
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  const all = useMemo(() => data?.games ?? [], [data]);
  const nights = useMemo(() => gameNights(all), [all]);
  const setupList = useMemo(() => setups(all), [all]);
  const chosenNight = night || nights[0]?.night || '';
  const period: Period = kind === 'month' ? { kind: 'days', days: 30 } : kind === 'night' && chosenNight ? { kind: 'night', night: chosenNight } : { kind: 'all' };

  const view = useMemo(() => {
    const games = filterGames(all, { period, setup: setup || null }, Date.now());
    const names = data?.names ?? {};
    return {
      games,
      head: headline(games),
      overall: countOutcomes(games),
      bySetup: outcomesBy(games, (g) => [g.setup]),
      bySize: outcomesBy(games, (g) => [String(g.playerCount)], 'key'),
      byOption: outcomesBy(games, (g) => (g.options.length ? g.options : ['No extra options'])),
      players: playerRows(games, names),
      awards: awards(games, names, gamesPlayed(all)),
      roles: roleWinRates(games),
      sides: botsVsPeople(games),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [all, data, kind, chosenNight, setup]);

  const filtered = kind !== 'all' || setup !== '';

  return (
    <div className="min-h-screen bg-avalon-midnight pb-28">
      <header className="sticky top-0 z-30 border-b border-avalon-dark-border/30 bg-avalon-midnight/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3">
          <Link href="/" className="flex items-center gap-1.5 text-sm text-avalon-text-muted hover:text-avalon-gold">
            <ArrowLeft size={16} aria-hidden /> Home
          </Link>
          <h1 className="flex items-center gap-2 font-display text-lg font-bold tracking-wide text-avalon-gold">
            <BarChart3 size={20} aria-hidden /> AVALON STATS
          </h1>
          <span className="w-14" aria-hidden />
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-6 px-4 pt-6">
        {/* Filters */}
        <div className="flex flex-col gap-3 rounded-2xl border border-avalon-dark-border/40 bg-avalon-navy/50 p-3 sm:flex-row sm:flex-wrap sm:items-center">
          <Segmented
            label="Period"
            value={kind}
            onChange={setKind}
            options={[
              { value: 'all', label: 'All time' },
              { value: 'month', label: 'Last 30 days' },
              { value: 'night', label: 'Game night' },
            ]}
          />
          {kind === 'night' && (
            <select
              value={chosenNight}
              onChange={(e) => setNight(e.target.value)}
              aria-label="Game night"
              className="rounded-xl border border-avalon-dark-border/60 bg-avalon-midnight px-3 py-2 text-sm text-avalon-text focus:border-avalon-gold/70 focus:outline-none"
            >
              {nights.map((n) => (
                <option key={n.night} value={n.night}>
                  {nightLabel(n.night)} · {n.games} {n.games === 1 ? 'game' : 'games'}
                </option>
              ))}
            </select>
          )}
          <select
            value={setup}
            onChange={(e) => setSetup(e.target.value)}
            aria-label="Setup"
            className="min-w-0 rounded-xl border border-avalon-dark-border/60 bg-avalon-midnight px-3 py-2 text-sm text-avalon-text focus:border-avalon-gold/70 focus:outline-none sm:max-w-sm"
          >
            <option value="">Every setup</option>
            {setupList.map((s) => (
              <option key={s.setup} value={s.setup}>
                {s.setup} ({s.games})
              </option>
            ))}
          </select>
          {filtered && (
            <button
              type="button"
              onClick={() => {
                setKind('all');
                setSetup('');
              }}
              className="text-sm text-avalon-text-muted underline-offset-2 hover:text-avalon-gold hover:underline sm:ml-auto"
            >
              Clear filters
            </button>
          )}
        </div>

        {error ? (
          <div className="rounded-2xl border border-rose-500/30 bg-rose-950/20 p-6 text-center">
            <p className="text-rose-200">{error}</p>
            <button type="button" onClick={() => void load()} className="mt-3 inline-flex items-center gap-2 text-sm text-avalon-gold hover:underline">
              <RefreshCw size={14} /> Try again
            </button>
          </div>
        ) : !data ? (
          <Loading />
        ) : view.games.length === 0 ? (
          <div className="rounded-2xl border border-avalon-dark-border/40 bg-avalon-navy/50 p-10 text-center">
            <p className="text-avalon-text-secondary">No finished games {filtered ? 'match these filters' : 'yet'}.</p>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
              <StatTile label="Games played" value={String(view.head.games)} hint={`over ${view.head.nights} game ${view.head.nights === 1 ? 'night' : 'nights'}`} accent="#F59E0B" />
              <StatTile label="Good wins" value={pct(view.overall.good, view.overall.total)} hint={`${view.overall.good} of ${view.overall.total} games`} accent={OUTCOME_STYLE.good.color} />
              <StatTile label="Evil by quests" value={String(view.head.evilByQuests)} hint={`${pct(view.head.evilByQuests, view.overall.total)} of games`} accent={OUTCOME_STYLE.evil_quests.color} />
              <StatTile
                label="Evil found Merlin"
                value={String(view.head.evilByMerlin)}
                hint={`assassin hit ${view.head.assassinHits} of ${view.head.assassinations}`}
                accent={OUTCOME_STYLE.evil_merlin.color}
              />
              <StatTile
                label="People"
                value={String(view.head.players)}
                hint={view.head.avgTable ? `${view.head.avgTable.toFixed(1)} at a table on average` : undefined}
                accent="#94a3b8"
                className="col-span-2 lg:col-span-1"
              />
            </div>
            <HowGamesEnd overall={view.overall} bySetup={view.bySetup} bySize={view.bySize} byOption={view.byOption} />
            <Awards awards={view.awards} />
            <Players rows={view.players} />
            <div className="grid gap-6 lg:grid-cols-2">
              <RoleWins rows={view.roles} />
              <BotsVsPeople people={view.sides.people} bots={view.sides.bots} />
            </div>
            <p className="text-center text-xs text-avalon-text-muted">
              Finished games with at least one person at the table, and no AI player but the smart ones · updated {new Date(data.generatedAt).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })}
            </p>
          </>
        )}
      </main>
      <AskReviewer />
    </div>
  );
}

function Loading() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading the stats">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        {Array.from({ length: 5 }, (_, i) => (
          <Skeleton key={i} height={96} className="rounded-2xl" />
        ))}
      </div>
      <Skeleton height={280} className="rounded-2xl" />
      <Skeleton height={320} className="rounded-2xl" />
    </div>
  );
}
