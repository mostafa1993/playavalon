'use client';

import { useState } from 'react';
import { Settings2, ChevronDown, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { RoleConfigPanel } from '@/components/RoleConfigPanel';
import { RoleConfigSummary } from '@/components/RoleConfigSummary';
import { MAX_PLAYERS, ROLE_RATIOS } from '@/lib/utils/constants';
import { configForPlayerCount, validateRoleConfig } from '@/lib/domain/role-config';
import type { RoleConfig } from '@/types/role-config';

export interface RoomConfigUpdate {
  expected_players: number;
  role_config: RoleConfig;
  intro_phase_enabled: boolean;
  agent_count: number;
}

interface RoomConfigEditorProps {
  expectedPlayers: number;
  roleConfig: RoleConfig;
  introPhaseEnabled: boolean;
  /** Bots that fill empty seats (rooms.agent_count). */
  agentCount: number;
  /** People (not bots) in the room now. */
  peopleSeated: number;
  /** Bots in the room now: a lower bot count takes the newest away. */
  botsSeated: number;
  isSaving: boolean;
  error: string | null;
  onSave: (update: RoomConfigUpdate) => Promise<void>;
}

/**
 * Manager-only lobby panel for editing the room setup before roles are
 * distributed. Player count can grow up to MAX_PLAYERS and shrink only down to
 * the people and bots staying in the room (floor of 5). Bots fill the empty
 * seats: up to the seats not taken by people. Mirrors the create modal's
 * config UI by reusing RoleConfigPanel.
 */
export function RoomConfigEditor({
  expectedPlayers,
  roleConfig,
  introPhaseEnabled,
  agentCount,
  peopleSeated,
  botsSeated,
  isSaving,
  error,
  onSave,
}: RoomConfigEditorProps) {
  const [expanded, setExpanded] = useState(false);
  const [draftCount, setDraftCount] = useState(expectedPlayers);
  const [draftConfig, setDraftConfig] = useState<RoleConfig>(roleConfig);
  const [draftIntro, setDraftIntro] = useState(introPhaseEnabled);
  const [draftAgents, setDraftAgents] = useState(agentCount);

  // Lowest allowed player count: never below those staying seated, floor of 5.
  const lowerBound = Math.max(peopleSeated + Math.min(botsSeated, draftAgents), 5);
  const maxBots = Math.max(0, draftCount - peopleSeated);
  const playerOptions = Array.from(
    { length: MAX_PLAYERS - lowerBound + 1 },
    (_, i) => lowerBound + i
  );

  const handleCountChange = (count: number) => {
    setDraftCount(count);
    // Match the create modal: if the current config is invalid at the new
    // count, reset it (keeping Merlin in or out) rather than letting the
    // manager save an invalid setup.
    setDraftConfig(configForPlayerCount(draftConfig, count));
    setDraftAgents((n) => Math.min(n, Math.max(0, count - peopleSeated)));
  };

  const validation = validateRoleConfig(draftConfig, draftCount);
  const dirty =
    draftCount !== expectedPlayers ||
    draftIntro !== introPhaseEnabled ||
    draftAgents !== agentCount ||
    JSON.stringify(draftConfig) !== JSON.stringify(roleConfig);

  const handleSave = async () => {
    await onSave({
      expected_players: draftCount,
      role_config: draftConfig,
      intro_phase_enabled: draftIntro,
      agent_count: draftAgents,
    });
  };

  return (
    <div className="card py-3 px-3">
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="w-full flex items-center justify-between gap-2 text-left"
        aria-expanded={expanded}
      >
        <div className="flex items-center gap-2">
          <Settings2 size={16} className="text-avalon-gold" />
          <p className="text-sm font-semibold text-avalon-text">Edit setup</p>
        </div>
        {expanded ? (
          <ChevronDown size={16} className="text-avalon-silver/80" />
        ) : (
          <ChevronRight size={16} className="text-avalon-silver/80" />
        )}
      </button>

      {expanded && (
        <div className="mt-3 space-y-4">
          {/* Player count */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <p className="text-xs font-semibold text-avalon-silver/80">Players</p>
              <p className="text-xs font-bold">
                <span className="text-good-light">Good {ROLE_RATIOS[draftCount]?.good ?? 0}</span>
                {' · '}
                <span className="text-evil-light">Evil {ROLE_RATIOS[draftCount]?.evil ?? 0}</span>
              </p>
            </div>
            <div className="grid grid-cols-6 gap-2">
              {playerOptions.map((num) => (
                <button
                  key={num}
                  type="button"
                  onClick={() => handleCountChange(num)}
                  className={`
                    py-2 rounded-md font-display text-base font-bold transition-all
                    ${draftCount === num
                      ? 'bg-avalon-gold text-avalon-midnight'
                      : 'bg-avalon-midnight border border-avalon-silver/30 text-avalon-silver hover:border-avalon-gold/50'
                    }
                  `}
                >
                  {num}
                </button>
              ))}
            </div>
            {lowerBound > 5 && (
              <p className="mt-1 text-[11px] text-avalon-silver/70">
                Can&apos;t go below {lowerBound} — that many are staying in the room. Have
                someone leave, or lower the bots, to reduce further.
              </p>
            )}
          </div>

          {/* Special roles */}
          <RoleConfigPanel
            expectedPlayers={draftCount}
            config={draftConfig}
            onChange={setDraftConfig}
          />

          <RoleConfigSummary config={draftConfig} expectedPlayers={draftCount} />

          {/* Intro round */}
          <label className="flex items-start gap-3 cursor-pointer pt-1">
            <input
              type="checkbox"
              checked={draftIntro}
              onChange={(e) => setDraftIntro(e.target.checked)}
              className="mt-1 w-4 h-4 accent-avalon-gold cursor-pointer"
            />
            <div>
              <div className="text-sm font-semibold text-avalon-text">Intro round</div>
              <div className="text-xs text-avalon-silver/80 mt-0.5">
                One-time discussion round at game start before the first proposal.
              </div>
            </div>
          </label>

          {/* Bots */}
          <div className="flex items-center justify-between gap-3 pt-1">
            <div>
              <div className="text-sm font-semibold text-avalon-text">🤖 Bots (auto-fill empty seats)</div>
              <div className="text-xs text-avalon-silver/80 mt-0.5">
                {maxBots > 0
                  ? `0 = people only. Up to ${maxBots}: the seats people haven't taken.`
                  : 'Every seat is taken by people. Add players to make room for bots.'}
                {botsSeated > draftAgents && ` Saving sends ${botsSeated - draftAgents} bot(s) away.`}
              </div>
            </div>
            <input
              type="number"
              min={0}
              max={maxBots}
              value={draftAgents}
              disabled={maxBots === 0 && draftAgents === 0}
              aria-label="Bots"
              onChange={(e) => {
                const v = parseInt(e.target.value, 10);
                setDraftAgents(Number.isNaN(v) ? 0 : Math.min(maxBots, Math.max(0, v)));
              }}
              className="w-16 px-3 py-2 text-center text-lg font-display font-bold bg-avalon-midnight border border-avalon-silver/30 text-avalon-gold rounded-md focus:border-avalon-gold focus:outline-none disabled:opacity-40 disabled:cursor-not-allowed"
            />
          </div>

          {error && (
            <p className="text-evil-light text-xs">{error}</p>
          )}

          <Button
            variant="primary"
            fullWidth
            onClick={handleSave}
            isLoading={isSaving}
            disabled={!validation.valid || !dirty}
          >
            Save setup
          </Button>
        </div>
      )}
    </div>
  );
}
