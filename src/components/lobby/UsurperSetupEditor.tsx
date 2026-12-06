'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { W } from '@/lib/usurper/names';
import { roleCounts } from '@/lib/usurper/setup';
import { BotCountField, PlayerCountField, SetupCard, lowestPlayerCount } from './SetupFields';

export interface UsurperSetupUpdate {
  expected_players: number;
  agent_count: number;
}

interface UsurperSetupEditorProps {
  expectedPlayers: number;
  /** Bots that fill empty seats (rooms.agent_count). */
  agentCount: number;
  /** People (not bots) in the room now. */
  peopleSeated: number;
  /** Bots in the room now: a lower bot count takes the newest away. */
  botsSeated: number;
  isSaving: boolean;
  error: string | null;
  onSave: (update: UsurperSetupUpdate) => Promise<void>;
}

/**
 * Manager-only lobby panel for a Usurper room's setup before the game starts.
 * The roles follow from the number of players, so the players and the bots
 * are all there is to set.
 */
export function UsurperSetupEditor({
  expectedPlayers,
  agentCount,
  peopleSeated,
  botsSeated,
  isSaving,
  error,
  onSave,
}: UsurperSetupEditorProps) {
  const [draftCount, setDraftCount] = useState(expectedPlayers);
  const [draftAgents, setDraftAgents] = useState(agentCount);

  const maxBots = Math.max(0, draftCount - peopleSeated);
  const { loyalists, traitors } = roleCounts(draftCount);
  const dirty = draftCount !== expectedPlayers || draftAgents !== agentCount;

  const handleCountChange = (count: number) => {
    setDraftCount(count);
    setDraftAgents((n) => Math.min(n, Math.max(0, count - peopleSeated)));
  };

  return (
    <SetupCard>
      <PlayerCountField
        value={draftCount}
        lowerBound={lowestPlayerCount(peopleSeated, botsSeated, draftAgents)}
        teams={
          <>
            <span className="text-good-light">{W.loyalists} {loyalists}</span>
            {' · '}
            <span className="text-evil-light">{W.traitors} {traitors} + the {W.usurper}</span>
          </>
        }
        onChange={handleCountChange}
      />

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
        onClick={() => onSave({ expected_players: draftCount, agent_count: draftAgents })}
        isLoading={isSaving}
        disabled={!dirty}
      >
        Save setup
      </Button>
    </SetupCard>
  );
}
