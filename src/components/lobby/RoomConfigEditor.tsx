'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { RoleConfigPanel } from '@/components/RoleConfigPanel';
import { RoleConfigSummary } from '@/components/RoleConfigSummary';
import { ROLE_RATIOS } from '@/lib/utils/constants';
import { configForPlayerCount, validateRoleConfig } from '@/lib/domain/role-config';
import type { RoleConfig } from '@/types/role-config';
import { BotCountField, PlayerCountField, SetupCard, lowestPlayerCount } from './SetupFields';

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
 * Manager-only lobby panel for editing an Avalon room's setup before roles
 * are distributed. Player count can grow up to MAX_PLAYERS and shrink only
 * down to the people and bots staying in the room (floor of 5). Bots fill the
 * empty seats: up to the seats not taken by people. Mirrors the create modal's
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
  const [draftCount, setDraftCount] = useState(expectedPlayers);
  const [draftConfig, setDraftConfig] = useState<RoleConfig>(roleConfig);
  const [draftIntro, setDraftIntro] = useState(introPhaseEnabled);
  const [draftAgents, setDraftAgents] = useState(agentCount);

  const maxBots = Math.max(0, draftCount - peopleSeated);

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
    <SetupCard>
      <PlayerCountField
        value={draftCount}
        lowerBound={lowestPlayerCount(peopleSeated, botsSeated, draftAgents)}
        teams={
          <>
            <span className="text-good-light">Good {ROLE_RATIOS[draftCount]?.good ?? 0}</span>
            {' · '}
            <span className="text-evil-light">Evil {ROLE_RATIOS[draftCount]?.evil ?? 0}</span>
          </>
        }
        onChange={handleCountChange}
      />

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

      <BotCountField
        value={draftAgents}
        max={maxBots}
        botsSeated={botsSeated}
        onChange={setDraftAgents}
      />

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
    </SetupCard>
  );
}
