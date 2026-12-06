'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { BookOpen } from 'lucide-react';
import { RulebookContent } from '@/components/rulebook/RulebookContent';
import { UsurperRules } from '@/components/usurper/UsurperRules';
import { GAME_NAME } from '@/lib/usurper/text';
import type { GameType } from '@/types/database';

const GAMES: Array<{ type: GameType; name: string }> = [
  { type: 'avalon', name: 'Avalon' },
  { type: 'usurper', name: GAME_NAME },
];

/**
 * Dedicated Rules Page: one rulebook per game
 * Feature 014: Rulebook Page
 * Accessible from home page footer link
 */
export default function RulesPage() {
  const router = useRouter();
  const [game, setGame] = useState<GameType>('avalon');

  return (
    <div className="flex-1 flex flex-col bg-avalon-midnight min-h-screen">
      {/* Header with back button */}
      <header className="sticky top-0 z-10 bg-avalon-midnight/95 backdrop-blur-sm border-b border-avalon-silver/10">
        <div className="max-w-3xl mx-auto px-4 py-3 flex items-center justify-between">
          <button
            onClick={() => router.push('/')}
            className="flex items-center gap-2 text-avalon-text-muted hover:text-avalon-gold transition-colors"
          >
            <span>←</span>
            <span className="text-sm">Back to Home</span>
          </button>
          <div className="flex gap-1 rounded-lg bg-avalon-navy p-1">
            {GAMES.map((g) => (
              <button
                key={g.type}
                onClick={() => setGame(g.type)}
                aria-pressed={game === g.type}
                className={`rounded-md px-3 py-1 text-sm font-display font-bold uppercase tracking-wide transition-colors ${
                  game === g.type
                    ? 'bg-avalon-gold text-avalon-midnight'
                    : 'text-avalon-text-muted hover:text-avalon-gold'
                }`}
              >
                {g.name}
              </button>
            ))}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 p-4 md:p-8">
        <div className="max-w-3xl mx-auto">
          {game === 'avalon' ? (
            <RulebookContent />
          ) : (
            <div className="space-y-6">
              <div className="text-center space-y-2 mb-8">
                <h1 className="text-3xl md:text-4xl font-display font-bold text-avalon-gold">
                  <BookOpen size={32} className="inline mr-2" /> {GAME_NAME}
                </h1>
                <p className="text-avalon-text-muted max-w-lg mx-auto">
                  How the game is played
                </p>
              </div>
              <UsurperRules />
            </div>
          )}
        </div>
      </main>

      {/* Footer */}
      <footer className="border-t border-avalon-silver/10 py-4">
        <p className="text-center text-sm text-avalon-text-muted">
          For 5-10 players • Real-time multiplayer
        </p>
      </footer>
    </div>
  );
}

