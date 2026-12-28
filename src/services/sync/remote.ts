/** Talks to the sync service (server/service.ts). */
export interface Change {
  name: string;
  seq: number;
  data: string;
}
export interface Page {
  changes: Change[];
  cursor: string;
  more: boolean;
}

export type RemoteProblem =
  /** No signal, or the service is down. It is tried again. */
  | 'unreachable'
  /** The service does not know this code: sync was turned off on another device. */
  | 'unknown-code'
  /** Another set of devices uses the service. */
  | 'in-use';

export class RemoteError extends Error {
  override name = 'RemoteError';
  readonly problem: RemoteProblem;
  constructor(problem: RemoteProblem, detail = '') {
    super(`${problem} ${detail}`.trim());
    this.problem = problem;
  }
}

const TIMEOUT_MS = 20_000;

export function remoteAt(url: string, token: string, request: typeof fetch = fetch) {
  async function ask<T>(method: string, path: string, body?: unknown): Promise<T> {
    let response: Response;
    try {
      response = await request(`${url}/v1/${path}`, {
        method,
        headers: {
          authorization: `Bearer ${token}`,
          ...(body ? { 'content-type': 'application/json' } : {}),
        },
        ...(body ? { body: JSON.stringify(body) } : {}),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (response.ok) return (await response.json()) as T;
    } catch (e) {
      throw new RemoteError('unreachable', String(e));
    }
    if (response.status === 401) throw new RemoteError('unknown-code');
    if (response.status === 409) throw new RemoteError('in-use');
    if (response.status >= 500) throw new RemoteError('unreachable', String(response.status));
    throw new Error(`The sync service answered ${response.status}`);
  }
  return {
    claim: () => ask<object>('PUT', 'space'),
    changesAfter: (cursor: string) =>
      ask<Page>('GET', `changes?after=${encodeURIComponent(cursor)}`),
    send: (changes: Change[]) =>
      ask<{ taken: { name: string; seq: number }[] }>('POST', 'changes', { changes }),
    remove: () => ask<object>('DELETE', 'space'),
  };
}
export type Remote = ReturnType<typeof remoteAt>;
