'use client';

import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { ROLE_TEXT, TEAM_NAME, describeKnowledge } from '@/lib/usurper/text';
import type { UsurperView } from '@/lib/usurper/types';

interface RoleModalProps {
  view: UsurperView;
  isOpen: boolean;
  onClose: () => void;
}

/**
 * The player's secret role, and who it lets them know.
 */
export function RoleModal({ view, isOpen, onClose }: RoleModalProps) {
  const role = ROLE_TEXT[view.me.role];
  const loyal = role.team === 'loyalists';
  const known = view.players.filter((p) => p.id !== view.me.id && p.role);

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Your role"
      size="sm"
      footer={
        <Button variant="primary" size="sm" onClick={onClose}>
          Got it
        </Button>
      }
    >
      <div className="space-y-4 text-center">
        <div
          className={`rounded-xl border-2 px-4 py-5 ${
            loyal ? 'border-good bg-good/15' : 'border-evil bg-evil/15'
          }`}
        >
          <p className="text-xs font-semibold uppercase tracking-widest text-avalon-text-muted">
            Team {TEAM_NAME[role.team]}
          </p>
          <p className={`mt-1 font-display text-3xl font-bold ${loyal ? 'text-good-light' : 'text-evil-light'}`}>
            {role.name}
          </p>
        </div>

        <p className="text-sm text-avalon-text-secondary">{role.goal}</p>

        <div className="rounded-lg bg-avalon-midnight/60 p-3 text-left">
          <p className="text-sm text-avalon-text-secondary">
            {describeKnowledge(view.me.role, view.player_count)}
          </p>
          {known.length > 0 && (
            <ul className="mt-2 space-y-1">
              {known.map((player) => (
                <li key={player.id} className="flex items-center justify-between text-sm">
                  <span className="font-semibold text-avalon-text">{player.display_name}</span>
                  <span className="font-bold text-evil-light">
                    {player.role ? ROLE_TEXT[player.role].name : ''}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <p className="text-xs text-avalon-text-muted">Keep this to yourself. Anyone may claim anything.</p>
      </div>
    </Modal>
  );
}
