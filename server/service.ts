/**
 * The sync service (docs/03-architecture.md §8). It keeps the latest version of each record, which
 * only the owner's devices can read, and gives every change a number. It does not merge: a change
 * to a version that is no longer the latest is refused, and the device sorts it out.
 *
 *   PUT    /v1/space              take the service into use, for the token that comes along
 *   GET    /v1/changes?after=…    what has changed since a cursor, a page at a time
 *   POST   /v1/changes            changes to records, each naming the version that it replaces
 *   DELETE /v1/space              delete everything
 */

/** The part of Cloudflare's D1 that is used, so that it can be another SQLite as well. */
export interface Statement {
  bind(...values: unknown[]): Statement;
  all<T>(): Promise<{ results: T[] }>;
}
export interface Database {
  prepare(sql: string): Statement;
  /** All of them or none. */
  batch<T>(statements: Statement[]): Promise<{ results: T[] }[]>;
}

export interface Env {
  DB: Database;
  /** The pages that may call the service, separated by spaces. */
  ORIGINS: string;
}

export const PAGE = 500;
const LONGEST_BODY = 1_800_000;
const NAME = /^[\w-]{43}$/;
const TOKEN = /^Bearer ([\w-]{43})$/;

interface Change {
  name: string;
  /** Of the version that it replaces. 0 = there is none. */
  seq: number;
  data: string;
}

class Refusal extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function spaceOf(request: Request): Promise<string> {
  const token = TOKEN.exec(request.headers.get('authorization') ?? '')?.[1];
  if (!token) throw new Refusal(401, 'No token');
  // Only its hash is kept, so the database does not let anyone in.
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token));
  return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function open(db: Database, space: string): Promise<void> {
  const { results } = await db.prepare('SELECT id FROM spaces WHERE id = ?').bind(space).all();
  if (results.length === 0) throw new Refusal(401, 'Unknown token');
}

/**
 * The first to come has the service to itself, so that nobody else can fill it up. A space with
 * nothing in it yet makes way, because a device that got no answer comes back with another code.
 */
async function claim(db: Database, space: string) {
  await db.batch([
    db.prepare('DELETE FROM spaces WHERE seq = 0 AND id <> ?').bind(space),
    db
      .prepare('INSERT INTO spaces (id, seq) SELECT ?, 0 WHERE NOT EXISTS (SELECT 1 FROM spaces)')
      .bind(space),
  ]);
  const { results } = await db.prepare('SELECT id FROM spaces WHERE id = ?').bind(space).all();
  if (results.length === 0) throw new Refusal(409, 'In use');
  return {};
}

async function changesAfter(db: Database, space: string, cursor: string) {
  const [, seq = '0', name = ''] = /^(\d+):([\w-]*)$/.exec(cursor) ?? [];
  const { results } = await db
    .prepare(
      `SELECT name, seq, data FROM records
       WHERE space = ?1 AND (seq > ?2 OR (seq = ?2 AND name > ?3))
       ORDER BY seq, name LIMIT ?4`,
    )
    .bind(space, Number(seq), name, PAGE)
    .all<Change>();
  const last = results.at(-1);
  return {
    changes: results,
    cursor: last ? `${last.seq}:${last.name}` : cursor,
    more: results.length === PAGE,
  };
}

function isChange(value: unknown): value is Change {
  const { name, seq, data } = (value ?? {}) as Record<string, unknown>;
  return (
    typeof name === 'string' &&
    NAME.test(name) &&
    Number.isSafeInteger(seq) &&
    (seq as number) >= 0 &&
    typeof data === 'string'
  );
}

async function readChanges(request: Request): Promise<Change[]> {
  const text = await request.text();
  if (text.length > LONGEST_BODY) throw new Refusal(413, 'Too much at once');
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    throw new Refusal(400, 'Not JSON');
  }
  const changes = (body as { changes?: unknown } | null)?.changes;
  if (!Array.isArray(changes) || changes.length > PAGE || !changes.every(isChange)) {
    throw new Refusal(400, 'Not a list of changes');
  }
  return changes.map(({ name, seq, data }) => ({ name, seq, data }));
}

/** Takes the changes that are to the latest version, all under one new number. */
async function take(db: Database, space: string, changes: Change[]) {
  const [, , taken] = await db.batch<{ name: string; seq: number }>([
    db.prepare('UPDATE spaces SET seq = seq + 1 WHERE id = ?').bind(space),
    db
      .prepare(
        `INSERT INTO records (space, name, seq, data)
         SELECT s.id, c.value ->> 'name', s.seq, c.value ->> 'data'
         FROM spaces s
         JOIN json_each(?2) c
         LEFT JOIN records r ON r.space = s.id AND r.name = c.value ->> 'name'
         WHERE s.id = ?1 AND c.value ->> 'seq' = coalesce(r.seq, 0)
         ON CONFLICT (space, name) DO UPDATE SET seq = excluded.seq, data = excluded.data`,
      )
      .bind(space, JSON.stringify(changes)),
    db
      .prepare(
        `SELECT r.name, r.seq FROM records r JOIN spaces s ON s.id = r.space AND s.seq = r.seq
         WHERE r.space = ?`,
      )
      .bind(space),
  ]);
  return { taken: taken?.results ?? [] };
}

async function remove(db: Database, space: string) {
  await db.batch([
    db.prepare('DELETE FROM records WHERE space = ?').bind(space),
    db.prepare('DELETE FROM spaces WHERE id = ?').bind(space),
  ]);
  return {};
}

async function answer(request: Request, db: Database): Promise<object> {
  const { pathname, searchParams } = new URL(request.url);
  const space = await spaceOf(request);
  const what = `${request.method} ${pathname}`;
  if (what === 'PUT /v1/space') return claim(db, space);
  await open(db, space);
  if (what === 'GET /v1/changes') return changesAfter(db, space, searchParams.get('after') ?? '');
  if (what === 'POST /v1/changes') return take(db, space, await readChanges(request));
  if (what === 'DELETE /v1/space') return remove(db, space);
  throw new Refusal(404, 'Not here');
}

export async function handle(request: Request, env: Env): Promise<Response> {
  const origin = request.headers.get('origin') ?? '';
  const headers: Record<string, string> = { vary: 'Origin', 'cache-control': 'no-store' };
  if (env.ORIGINS.split(' ').includes(origin)) headers['access-control-allow-origin'] = origin;
  if (request.method === 'OPTIONS') {
    headers['access-control-allow-methods'] = 'GET, PUT, POST, DELETE';
    headers['access-control-allow-headers'] = 'authorization, content-type';
    headers['access-control-max-age'] = '86400';
    return new Response(null, { status: 204, headers });
  }
  try {
    return Response.json(await answer(request, env.DB), { headers });
  } catch (e) {
    if (e instanceof Refusal) {
      return Response.json({ error: e.message }, { status: e.status, headers });
    }
    console.error(e);
    return Response.json({ error: 'Something went wrong' }, { status: 500, headers });
  }
}
