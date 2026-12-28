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
  | 'in-use'
  /** It has no such photo. */
  | 'not-there'
  /** No more photos fit in what is free. */
  | 'full';

export class RemoteError extends Error {
  override name = 'RemoteError';
  readonly problem: RemoteProblem;
  constructor(problem: RemoteProblem, detail = '') {
    super(`${problem} ${detail}`.trim());
    this.problem = problem;
  }
}

const TIMEOUT_MS = 20_000;
/** A photo has to get through on a weak signal too. */
const PHOTO_TIMEOUT_MS = 120_000;

export function remoteAt(url: string, token: string, request: typeof fetch = fetch) {
  async function call<T>(
    method: string,
    path: string,
    read: (response: Response) => Promise<T>,
    { body, type, timeout }: { body?: BodyInit; type?: string; timeout: number },
  ): Promise<T> {
    let response: Response;
    try {
      response = await request(`${url}/v1/${path}`, {
        method,
        headers: {
          authorization: `Bearer ${token}`,
          ...(type ? { 'content-type': type } : {}),
        },
        ...(body ? { body } : {}),
        signal: AbortSignal.timeout(timeout),
      });
      if (response.ok) return await read(response);
    } catch (e) {
      throw new RemoteError('unreachable', String(e));
    }
    if (response.status === 401) throw new RemoteError('unknown-code');
    if (response.status === 409) throw new RemoteError('in-use');
    if (response.status === 404) throw new RemoteError('not-there');
    if (response.status === 507) throw new RemoteError('full');
    if (response.status >= 500) throw new RemoteError('unreachable', String(response.status));
    throw new Error(`The sync service answered ${response.status}`);
  }
  const ask = <T>(method: string, path: string, body?: unknown): Promise<T> =>
    call(method, path, async (response) => (await response.json()) as T, {
      timeout: TIMEOUT_MS,
      ...(body ? { body: JSON.stringify(body), type: 'application/json' } : {}),
    });
  return {
    claim: () => ask<object>('PUT', 'space'),
    changesAfter: (cursor: string) =>
      ask<Page>('GET', `changes?after=${encodeURIComponent(cursor)}`),
    send: (changes: Change[]) =>
      ask<{ taken: { name: string; seq: number }[] }>('POST', 'changes', { changes }),
    remove: () => ask<object>('DELETE', 'space'),
    photoNames: async () => (await ask<{ names: string[] }>('GET', 'photos')).names,
    getPhoto: (name: string) =>
      call('GET', `photos/${name}`, (r) => r.arrayBuffer(), { timeout: PHOTO_TIMEOUT_MS }),
    putPhoto: (name: string, data: Uint8Array<ArrayBuffer>) =>
      call('PUT', `photos/${name}`, (r) => r.json(), {
        body: data,
        type: 'application/octet-stream',
        timeout: PHOTO_TIMEOUT_MS,
      }),
    deletePhoto: (name: string) => ask<object>('DELETE', `photos/${name}`),
  };
}
export type Remote = ReturnType<typeof remoteAt>;
