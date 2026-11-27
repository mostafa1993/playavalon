/**
 * API Route: POST /api/stats/chat
 * A question to the AI reviewer about all the finished games (lib/stats/chat.ts).
 * Signed-in players only, a daily number of questions each.
 *
 * Body: { question, history: [{ question, answer }] } — the asker's last turns.
 * Answer: newline-delimited JSON, as it goes: { type: 'query', sql, rows | error }
 * for each lookup, then { type: 'answer', text } or { type: 'error', message }.
 */

import { NextResponse } from 'next/server';
import { createServiceClient, getCurrentUser } from '@/lib/supabase/server';
import { errors } from '@/lib/utils/errors';
import { modelConfigured } from '@/lib/review-chat/model';
import { loadStats } from '@/lib/stats/load';
import { buildChatTables } from '@/lib/stats/chat-tables';
import { summaryText } from '@/lib/stats/chat-summary';
import { answer, MAX_QUESTION_CHARS, type ChatEvent, type ChatTurn } from '@/lib/stats/chat';
import { takeQuestion } from '@/lib/stats/chat-quota';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return errors.unauthorized('Sign in to ask the reviewer');
  if (!modelConfigured()) {
    return NextResponse.json({ error: { code: 'CHAT_UNAVAILABLE', message: 'The reviewer is not available here' } }, { status: 503 });
  }

  const body = (await request.json().catch(() => null)) as { question?: unknown; history?: unknown } | null;
  const question = typeof body?.question === 'string' ? body.question.trim() : '';
  if (!question || question.length > MAX_QUESTION_CHARS) {
    return NextResponse.json(
      { error: { code: 'BAD_QUESTION', message: `A question is 1 to ${MAX_QUESTION_CHARS} characters` } },
      { status: 400 }
    );
  }
  const history = Array.isArray(body?.history) ? (body.history as ChatTurn[]) : [];

  const quota = takeQuestion(user.id);
  if (!quota.ok) {
    return NextResponse.json(
      { error: { code: 'DAILY_LIMIT', message: `You have asked ${quota.limit} questions today; ask again tomorrow` } },
      { status: 429 }
    );
  }

  const { raw, stats } = await loadStats(createServiceClient());
  const tables = buildChatTables(raw);
  const summary = summaryText(stats);
  const today = new Date().toISOString().slice(0, 10);

  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (e: ChatEvent | { type: 'error'; message: string }) => controller.enqueue(encoder.encode(`${JSON.stringify(e)}\n`));
      try {
        const text = await answer({ question, history, tables, summary, today, onEvent: send });
        send({ type: 'answer', text });
      } catch (err) {
        console.error('[stats-chat] answer failed:', err);
        send({ type: 'error', message: 'The reviewer could not answer this time. Try again in a moment.' });
      } finally {
        controller.close();
      }
    },
  });
  return new Response(stream, {
    headers: { 'Content-Type': 'application/x-ndjson; charset=utf-8', 'Cache-Control': 'no-store', 'X-Accel-Buffering': 'no' },
  });
}
