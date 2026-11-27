'use client';

/**
 * "Ask the reviewer": the stats page's chat with the AI reviewer about every
 * finished game (POST /api/stats/chat). The thread lives in the page; each
 * question carries the last ten questions and answers as context.
 */

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Database, Loader2, MessageCircleQuestion, Send, Sparkles, X } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';

interface Lookup {
  sql: string;
  rows?: number;
  error?: string;
}

interface Turn {
  question: string;
  answer?: string;
  error?: string;
  lookups: Lookup[];
  pending: boolean;
}

const HISTORY_TURNS = 10;
const MAX_CHARS = 1000;

const SUGGESTIONS = [
  'Who is our best Merlin?',
  'In which setup does good win the most?',
  'What happened in our last game?',
  'بهترین آدمکش گروه کیه؟',
];

export function AskReviewer() {
  const { user, loading } = useAuth();
  const [open, setOpen] = useState(false);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [draft, setDraft] = useState('');
  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const busy = turns.some((t) => t.pending);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [turns]);
  useEffect(() => {
    if (open) setTimeout(() => inputRef.current?.focus(), 50);
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  const update = (i: number, f: (t: Turn) => Turn) => setTurns((ts) => ts.map((t, j) => (j === i ? f(t) : t)));

  async function ask(question: string) {
    const q = question.trim();
    if (!q || busy) return;
    const history = turns.filter((t) => t.answer).slice(-HISTORY_TURNS).map((t) => ({ question: t.question, answer: t.answer! }));
    const index = turns.length;
    setTurns((ts) => [...ts, { question: q, lookups: [], pending: true }]);
    setDraft('');
    try {
      const res = await fetch('/api/stats/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: q, history }),
      });
      if (!res.ok || !res.body) {
        const body = await res.json().catch(() => null);
        throw new Error(body?.error?.message ?? 'The reviewer could not answer this time.');
      }
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() ?? '';
        for (const line of lines) {
          if (!line.trim()) continue;
          const e = JSON.parse(line) as { type: string; sql?: string; rows?: number; error?: string; text?: string; message?: string };
          if (e.type === 'query') update(index, (t) => ({ ...t, lookups: [...t.lookups, { sql: e.sql ?? '', rows: e.rows, error: e.error }] }));
          else if (e.type === 'answer') update(index, (t) => ({ ...t, answer: e.text, pending: false }));
          else if (e.type === 'error') update(index, (t) => ({ ...t, error: e.message, pending: false }));
        }
      }
      update(index, (t) => (t.pending ? { ...t, pending: false, error: t.answer ? undefined : 'The answer was cut short. Try again.' } : t));
    } catch (err) {
      update(index, (t) => ({ ...t, pending: false, error: (err as Error).message }));
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={`fixed bottom-5 right-5 z-40 flex items-center gap-2 rounded-full bg-avalon-gold px-5 py-3 font-semibold text-avalon-midnight shadow-xl shadow-amber-900/30 transition hover:bg-avalon-gold-light focus:outline-none focus-visible:ring-2 focus-visible:ring-white ${open ? 'pointer-events-none opacity-0' : ''}`}
        aria-haspopup="dialog"
      >
        <Sparkles size={18} aria-hidden /> Ask the reviewer
      </button>

      {open && <div className="fixed inset-0 z-40 bg-black/50 backdrop-blur-[2px] sm:bg-black/30" onClick={() => setOpen(false)} aria-hidden />}
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Ask the reviewer"
        className={`fixed inset-y-0 right-0 z-50 flex w-full flex-col border-l border-avalon-dark-border/50 bg-avalon-midnight shadow-2xl transition-transform duration-300 sm:w-[440px] ${open ? 'translate-x-0' : 'pointer-events-none translate-x-full'}`}
      >
        <header className="flex items-center justify-between border-b border-avalon-dark-border/40 px-4 py-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-avalon-gold/15 text-avalon-gold">
              <MessageCircleQuestion size={18} aria-hidden />
            </span>
            <div>
              <h2 className="font-semibold text-avalon-text">Ask the reviewer</h2>
              <p className="text-xs text-avalon-text-muted">The AI reviewer, with every finished game at hand</p>
            </div>
          </div>
          <button type="button" onClick={() => setOpen(false)} className="rounded-lg p-2 text-avalon-text-muted hover:bg-avalon-navy hover:text-avalon-text" aria-label="Close">
            <X size={18} />
          </button>
        </header>

        <div className="flex-1 space-y-5 overflow-y-auto px-4 py-4">
          {turns.length === 0 && (
            <div className="pt-6 text-center">
              <Sparkles className="mx-auto text-avalon-gold" size={28} aria-hidden />
              <p className="mt-3 text-sm text-avalon-text-secondary">Ask anything about your games: players, roles, setups, a game you played. In Persian or English.</p>
              {user && (
                <div className="mt-5 flex flex-wrap justify-center gap-2">
                  {SUGGESTIONS.map((s) => (
                    <button
                      key={s}
                      type="button"
                      dir="auto"
                      onClick={() => void ask(s)}
                      className="rounded-full border border-avalon-dark-border/60 bg-avalon-navy/60 px-3 py-1.5 text-xs text-avalon-text-secondary transition hover:border-avalon-gold/60 hover:text-avalon-text"
                    >
                      {s}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
          {turns.map((t, i) => (
            <div key={i} className="space-y-2">
              <p dir="auto" className="ml-auto w-fit max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-br-md bg-avalon-gold/90 px-3.5 py-2 text-sm text-avalon-midnight">
                {t.question}
              </p>
              {t.lookups.length > 0 && (
                <details className="max-w-[90%] text-xs text-avalon-text-muted">
                  <summary className="flex cursor-pointer list-none items-center gap-1.5 hover:text-avalon-text-secondary">
                    <Database size={12} aria-hidden /> Looked at the data {t.lookups.length} {t.lookups.length === 1 ? 'time' : 'times'}
                  </summary>
                  <ul className="mt-2 space-y-2">
                    {t.lookups.map((l, j) => (
                      <li key={j}>
                        <pre className="overflow-x-auto rounded-lg bg-avalon-navy/70 p-2 font-mono text-[11px] leading-snug text-avalon-text-secondary">{l.sql}</pre>
                        <span className={l.error ? 'text-rose-300' : ''}>{l.error ? `Error: ${l.error}` : `${l.rows} ${l.rows === 1 ? 'row' : 'rows'}`}</span>
                      </li>
                    ))}
                  </ul>
                </details>
              )}
              {t.pending && (
                <p className="flex items-center gap-2 text-sm text-avalon-text-muted">
                  <Loader2 size={14} className="animate-spin" aria-hidden />
                  {t.lookups.length ? 'Looking through the games…' : 'Thinking…'}
                </p>
              )}
              {t.answer && (
                <div dir="auto" className="w-fit max-w-[92%] whitespace-pre-wrap rounded-2xl rounded-bl-md border border-avalon-dark-border/40 bg-avalon-navy/80 px-3.5 py-2.5 text-sm leading-relaxed text-avalon-text">
                  {t.answer}
                </div>
              )}
              {t.error && (
                <div className="flex items-center gap-3 text-sm text-rose-300">
                  <span>{t.error}</span>
                  {!busy && (
                    <button type="button" className="underline hover:text-rose-200" onClick={() => void ask(t.question)}>
                      Try again
                    </button>
                  )}
                </div>
              )}
            </div>
          ))}
          <div ref={endRef} />
        </div>

        <footer className="border-t border-avalon-dark-border/40 p-3">
          {loading ? null : !user ? (
            <p className="rounded-xl bg-avalon-navy/60 p-3 text-center text-sm text-avalon-text-secondary">
              <Link href="/login?returnTo=/stats" className="font-semibold text-avalon-gold hover:underline">
                Sign in
              </Link>{' '}
              to ask the reviewer.
            </p>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void ask(draft);
              }}
              className="flex items-end gap-2"
            >
              <textarea
                ref={inputRef}
                dir="auto"
                rows={1}
                value={draft}
                maxLength={MAX_CHARS}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    void ask(draft);
                  }
                }}
                placeholder="Ask about your games…"
                aria-label="Your question"
                className="max-h-32 min-h-[44px] flex-1 resize-none rounded-xl border border-avalon-dark-border/60 bg-avalon-navy/60 px-3 py-2.5 text-sm text-avalon-text placeholder:text-avalon-text-muted focus:border-avalon-gold/70 focus:outline-none"
              />
              <button
                type="submit"
                disabled={busy || !draft.trim()}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-avalon-gold text-avalon-midnight transition hover:bg-avalon-gold-light disabled:cursor-not-allowed disabled:opacity-40"
                aria-label="Send"
              >
                {busy ? <Loader2 size={18} className="animate-spin" /> : <Send size={18} />}
              </button>
            </form>
          )}
        </footer>
      </aside>
    </>
  );
}
