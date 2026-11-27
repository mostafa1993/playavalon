// One stats-chat query (sql-runner.ts): the tables in a fresh in-memory SQLite,
// the query run, the first rows sent back. A worker thread, so a slow query
// is stopped without holding up the app.
import { parentPort, workerData } from 'node:worker_threads';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const initSqlJs = require('sql.js');

const { tables, sql, maxRows } = workerData;
try {
  const SQL = await initSqlJs();
  const db = new SQL.Database();
  for (const t of tables) {
    db.run(`CREATE TABLE ${t.name} (${t.columns.map((c) => `"${c}"`).join(', ')})`);
    const insert = db.prepare(`INSERT INTO ${t.name} VALUES (${t.columns.map(() => '?').join(', ')})`);
    db.run('BEGIN');
    for (const row of t.rows) insert.run(row);
    db.run('COMMIT');
    insert.free();
  }
  const stmt = db.prepare(sql);
  const columns = stmt.getColumnNames();
  const rows = [];
  let total = 0;
  while (stmt.step()) {
    total += 1;
    if (rows.length < maxRows) rows.push(stmt.get());
  }
  stmt.free();
  db.close();
  parentPort.postMessage({ ok: true, columns, rows, total });
} catch (err) {
  parentPort.postMessage({ ok: false, error: String(err && err.message ? err.message : err) });
}
