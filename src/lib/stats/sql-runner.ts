/**
 * Runs one of the stats chat's queries over its tables (chat-tables.ts) in a
 * worker thread (sql-worker.mjs) with a time limit: a query the model writes
 * can be slow, and the app's own thread serves every game.
 *
 * One read statement only (SELECT or WITH). The database is a fresh copy in
 * memory for each query, so even a statement that got through could only
 * change that copy.
 */

import { Worker } from 'node:worker_threads';
import path from 'node:path';
import type { ChatTable } from './chat-tables';

export const QUERY_TIMEOUT_MS = 5_000;
export const MAX_ROWS = 200;

export interface QueryResult {
  columns: string[];
  rows: unknown[][];
  /** All the rows the query gave; `rows` holds the first MAX_ROWS. */
  total: number;
}

/** The worker's file: in the repository, and copied into the image beside the server (next.config.mjs). */
const WORKER = path.join(process.cwd(), 'src', 'lib', 'stats', 'sql-worker.mjs');

/** Why a statement is refused, or null to run it. */
export function refusal(sql: string): string | null {
  const s = sql.trim().replace(/;\s*$/, '');
  if (!s) return 'empty query';
  if (s.length > 4000) return 'query too long (4000 characters at most)';
  if (s.includes(';')) return 'one statement only';
  if (!/^(select|with)\b/i.test(s)) return 'only SELECT (or WITH ... SELECT) queries';
  return null;
}

export function runQuery(tables: ChatTable[], sql: string, timeoutMs = QUERY_TIMEOUT_MS): Promise<QueryResult> {
  const refused = refusal(sql);
  if (refused) return Promise.reject(new Error(refused));
  const statement = sql.trim().replace(/;\s*$/, '');
  return new Promise((resolve, reject) => {
    const worker = new Worker(WORKER, {
      workerData: { tables, sql: statement, maxRows: MAX_ROWS },
      resourceLimits: { maxOldGenerationSizeMb: 256 },
    });
    const timer = setTimeout(() => {
      void worker.terminate();
      reject(new Error(`the query took longer than ${timeoutMs / 1000} s; make it simpler`));
    }, timeoutMs);
    worker.once('message', (m: { ok: boolean; error?: string } & QueryResult) => {
      clearTimeout(timer);
      void worker.terminate();
      if (m.ok) resolve({ columns: m.columns, rows: m.rows, total: m.total });
      else reject(new Error(m.error ?? 'query failed'));
    });
    worker.once('error', (err) => {
      clearTimeout(timer);
      reject(err);
    });
  });
}
