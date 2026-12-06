'use client';

import { useState } from 'react';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { RoleConfigPanel } from '@/components/RoleConfigPanel';
import { RoleConfigSummary } from '@/components/RoleConfigSummary';
import { MIN_PLAYERS, MAX_PLAYERS, ROLE_RATIOS } from '@/lib/utils/constants';
import {
  configForPlayerCount,
  getDefaultConfig,
  isDefaultConfig,
  validateRoleConfig,
} from '@/lib/domain/role-config';
import { W } from '@/lib/usurper/names';
import { GAME_NAME, GAME_TAGLINE, describeRoles } from '@/lib/usurper/text';
import type { GameType } from '@/types/database';
import type { RoleConfig } from '@/types/role-config';
import type { CreateRoomPayload } from '@/types/room';

interface CreateRoomModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreateRoom: (payload: CreateRoomPayload) => Promise<void>;
  isLoading?: boolean;
}

const GAMES: Array<{ type: GameType; name: string; tagline: string }> = [
  { type: 'avalon', name: 'Avalon', tagline: 'A game of hidden loyalties' },
  { type: 'usurper', name: GAME_NAME, tagline: GAME_TAGLINE },
];

/**
 * T027: Modal for creating a new game room
 * Updated for Phase 2: Includes role configuration panel
 */
export function CreateRoomModal({
  isOpen,
  onClose,
  onCreateRoom,
  isLoading = false,
}: CreateRoomModalProps) {
  const [gameType, setGameType] = useState<GameType>('avalon');
  const [expectedPlayers, setExpectedPlayers] = useState(5);
  const [roleConfig, setRoleConfig] = useState<RoleConfig>(getDefaultConfig);
  const [introPhaseEnabled, setIntroPhaseEnabled] = useState(false);
  const [agentCount, setAgentCount] = useState(0);
  const [showAdvanced, setShowAdvanced] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (gameType === 'usurper') {
      await onCreateRoom({
        game_type: 'usurper',
        expected_players: expectedPlayers,
        agent_count: agentCount,
      });
      return;
    }
    await onCreateRoom({
      game_type: 'avalon',
      expected_players: expectedPlayers,
      role_config: roleConfig,
      intro_phase_enabled: introPhaseEnabled,
      agent_count: agentCount,
    });
  };

  // T029b: Reset invalid options when player count changes, keeping Merlin in or out
  const handlePlayerCountChange = (count: number) => {
    setExpectedPlayers(count);
    setRoleConfig(configForPlayerCount(roleConfig, count));
    // Feature 024: agent_count must be < expected_players (at least 1 human seat)
    if (agentCount >= count) {
      setAgentCount(Math.max(0, count - 1));
    }
  };

  // Max bots = expected_players - 1 (always need at least one human as manager)
  const maxBots = Math.max(0, expectedPlayers - 1);

  const playerOptions = Array.from(
    { length: MAX_PLAYERS - MIN_PLAYERS + 1 },
    (_, i) => MIN_PLAYERS + i
  );

  const validation = validateRoleConfig(roleConfig, expectedPlayers);

  // Feature 024: bot fill-in, the same in both games
  const botsField = (
    <div className="mt-4 pt-4 border-t border-avalon-silver/10">
      <label className="block cursor-pointer">
        <div className="flex items-center justify-between gap-3">
          <div>
            <div className="font-display text-avalon-parchment text-base font-bold">
              🤖 Bots (auto-fill empty seats)
            </div>
            <div className="text-sm text-avalon-silver/80 mt-1">
              Number of agent players that will automatically join this room.
              {maxBots > 0
                ? ` 0 = humans only. Max ${maxBots} (need at least 1 human).`
                : ' Increase the player count to enable bots.'}
            </div>
          </div>
          <input
            type="number"
            min={0}
            max={maxBots}
            value={agentCount}
            disabled={maxBots === 0}
            onChange={(e) => {
              const v = parseInt(e.target.value, 10);
              if (Number.isNaN(v)) setAgentCount(0);
              else setAgentCount(Math.min(maxBots, Math.max(0, v)));
            }}
            className="w-16 px-3 py-2 text-center text-lg font-display font-bold bg-avalon-midnight border border-avalon-silver/30 text-avalon-gold rounded-md focus:border-avalon-gold focus:outline-none disabled:opacity-40 disabled:cursor-not-allowed"
          />
        </div>
      </label>
    </div>
  );

  const footerButtons = (
    <>
      <Button
        type="button"
        variant="secondary"
        onClick={onClose}
        disabled={isLoading}
      >
        Cancel
      </Button>
      <Button
        type="submit"
        form="create-room-form"
        variant="primary"
        isLoading={isLoading}
        disabled={gameType === 'avalon' && !validation.valid}
      >
        Create Room
      </Button>
    </>
  );

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Create a New Room"
      size="lg"
      scrollable
      footer={footerButtons}
    >
      <form id="create-room-form" onSubmit={handleSubmit} className="space-y-6">
        <div>
          <label className="block text-lg font-bold text-avalon-parchment mb-2">
            Game
          </label>
          <div className="grid grid-cols-2 gap-3">
            {GAMES.map((game) => (
              <button
                key={game.type}
                type="button"
                onClick={() => setGameType(game.type)}
                aria-pressed={gameType === game.type}
                className={`
                  rounded-lg px-4 py-3 text-left transition-all
                  ${gameType === game.type
                    ? 'bg-avalon-gold/15 border-2 border-avalon-gold'
                    : 'bg-avalon-midnight border-2 border-avalon-silver/30 hover:border-avalon-gold/50'
                  }
                `}
              >
                <div className={`font-display text-lg font-bold ${gameType === game.type ? 'text-avalon-gold' : 'text-avalon-silver'}`}>
                  {game.name}
                </div>
                <div className="text-sm text-avalon-silver/80">{game.tagline}</div>
              </button>
            ))}
          </div>
        </div>

        <div>
          <label className="block text-lg font-bold text-avalon-parchment mb-2">
            Number of Players
          </label>
          <p className="text-base font-medium text-avalon-silver/80 mb-4">
            {gameType === 'usurper'
              ? `Select how many will sit on the ${W.table} (5-10 players)`
              : 'Select how many knights will join this quest (5-10 players)'}
          </p>

          <div className="grid grid-cols-3 gap-3">
            {playerOptions.map((num) => (
              <button
                key={num}
                type="button"
                onClick={() => handlePlayerCountChange(num)}
                className={`
                  py-3 px-4 rounded-lg font-display text-xl font-bold transition-all
                  ${expectedPlayers === num
                    ? 'bg-avalon-gold text-avalon-midnight ring-2 ring-avalon-gold ring-offset-2 ring-offset-avalon-navy'
                    : 'bg-avalon-midnight border border-avalon-silver/30 text-avalon-silver hover:border-avalon-gold/50'
                  }
                `}
              >
                {num}
              </button>
            ))}
          </div>
        </div>

        {gameType === 'usurper' ? (
          <div className="p-4 bg-avalon-midnight/50 rounded-lg border border-avalon-silver/20">
            <h4 className="font-display text-avalon-gold text-base font-bold mb-2">Team Composition</h4>
            <p className="text-base font-bold text-avalon-parchment">{describeRoles(expectedPlayers)}</p>
            <p className="text-sm text-avalon-silver/80 mt-2">
              The roles follow from the number of players, and are dealt when you start the game.
            </p>
            {botsField}
          </div>
        ) : (
          <>
          {/* Team Composition Summary */}
          <div className="p-4 bg-avalon-midnight/50 rounded-lg border border-avalon-silver/20">
            <div className="flex justify-between items-center mb-3">
              <h4 className="font-display text-avalon-gold text-base font-bold">Team Composition</h4>
              <button
                type="button"
                onClick={() => setShowAdvanced(!showAdvanced)}
                className="text-sm font-semibold text-avalon-silver hover:text-avalon-gold transition-colors"
              >
                {showAdvanced ? '▼ Hide Advanced' : '▶ Advanced Options'}
              </button>
            </div>
            <div className="flex justify-between text-base font-bold">
              <span className="text-good-light">
                Good: {ROLE_RATIOS[expectedPlayers]?.good ?? 0}
              </span>
              <span className="text-evil-light">
                Evil: {ROLE_RATIOS[expectedPlayers]?.evil ?? 0}
              </span>
            </div>

            {/* Compact role summary when advanced is hidden - smooth transition */}
            <div className={`
              transition-all duration-200 overflow-hidden
              ${!showAdvanced && !isDefaultConfig(roleConfig) ? 'max-h-20 opacity-100 mt-2 pt-2 border-t border-avalon-silver/10' : 'max-h-0 opacity-0'}
            `}>
              <RoleConfigSummary
                config={roleConfig}
                expectedPlayers={expectedPlayers}
                compact
              />
            </div>
          </div>

          {/* Advanced Role Configuration - smooth transition to prevent layout jump */}
          <div
            className={`
              transition-all duration-300 ease-in-out overflow-hidden
              ${showAdvanced ? 'max-h-[2000px] opacity-100' : 'max-h-0 opacity-0'}
            `}
          >
            <div className="border border-avalon-silver/20 rounded-lg p-4 bg-avalon-midnight/30">
              <h4 className="font-display text-avalon-parchment text-lg font-bold mb-4">
                Configure Special Roles
              </h4>
              <RoleConfigPanel
                expectedPlayers={expectedPlayers}
                config={roleConfig}
                onChange={setRoleConfig}
              />

              {/* Full summary */}
              <RoleConfigSummary
                config={roleConfig}
                expectedPlayers={expectedPlayers}
                className="mt-4"
              />

              {/* Feature 023: Intro round toggle */}
              <div className="mt-4 pt-4 border-t border-avalon-silver/10">
                <label className="flex items-start gap-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={introPhaseEnabled}
                    onChange={(e) => setIntroPhaseEnabled(e.target.checked)}
                    className="mt-1 w-4 h-4 accent-avalon-gold cursor-pointer"
                  />
                  <div>
                    <div className="font-display text-avalon-parchment text-base font-bold">
                      Intro round
                    </div>
                    <div className="text-sm text-avalon-silver/80 mt-1">
                      Run a one-time discussion round at game start before the
                      first proposal. The first leader speaks, then everyone in
                      order, then the leader closes — no team is proposed during
                      this round. After the manager ends it, the same leader
                      proposes Quest 1 normally.
                    </div>
                  </div>
                </label>
              </div>

              {botsField}
            </div>
          </div>
          </>
        )}
      </form>
    </Modal>
  );
}
