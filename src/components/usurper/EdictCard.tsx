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
  // The colours of the board's two rows of circles
  loyal: {
    idle: 'border-emerald-500/60 bg-emerald-500/15 text-emerald-400',
    selected: 'border-emerald-400 bg-emerald-600/50 text-white ring-2 ring-emerald-400 ring-offset-2 ring-offset-avalon-navy',
  },
  traitor: {
    idle: 'border-red-500/60 bg-red-500/15 text-red-400',
    selected: 'border-red-400 bg-red-600/50 text-white ring-2 ring-red-400 ring-offset-2 ring-offset-avalon-navy',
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
