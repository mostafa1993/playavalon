'use client';

import { Shield, Sword } from 'lucide-react';
import { EDICT_NAME } from '@/lib/usurper/text';
import type { Edict } from '@/lib/usurper/types';

interface EdictCardProps {
  edict: Edict;
  selected?: boolean;
  onClick?: () => void;
  disabled?: boolean;
}

const STYLE: Record<Edict, { idle: string; selected: string }> = {
  loyal: {
    idle: 'border-good/50 bg-good/15 text-good-light',
    selected: 'border-good bg-good/40 text-white ring-2 ring-good ring-offset-2 ring-offset-avalon-navy',
  },
  traitor: {
    idle: 'border-evil/50 bg-evil/15 text-evil-light',
    selected: 'border-evil bg-evil/40 text-white ring-2 ring-evil ring-offset-2 ring-offset-avalon-navy',
  },
};

/** One edict, face up. A button when it can be chosen. */
export function EdictCard({ edict, selected = false, onClick, disabled = false }: EdictCardProps) {
  const Icon = edict === 'loyal' ? Shield : Sword;
  const className = `
    flex w-20 flex-col items-center gap-1.5 rounded-lg border-2 px-2 py-3
    text-xs font-bold uppercase tracking-wide transition-all
    ${selected ? STYLE[edict].selected : STYLE[edict].idle}
    ${onClick && !disabled ? 'cursor-pointer hover:scale-105' : ''}
    ${disabled ? 'opacity-50' : ''}
  `;

  const content = (
    <>
      <Icon size={22} />
      <span>{EDICT_NAME[edict]}</span>
    </>
  );

  if (!onClick) {
    return <div className={className}>{content}</div>;
  }
  return (
    <button type="button" onClick={onClick} disabled={disabled} aria-pressed={selected} className={className}>
      {content}
    </button>
  );
}
