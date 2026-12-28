/** Turns records into something that only a device with the pairing code can read, and back. */
export interface Lock {
  /** Says which space is ours, and that we may use it. */
  token: string;
  /** What the service calls a record. It says nothing about it, and is the same on every device. */
  nameOf(table: string, id: string): Promise<string>;
  close(name: string, content: unknown): Promise<string>;
  /** Fails when it was made with another code, or for another name. */
  open(name: string, data: string): Promise<unknown>;
  /** The same for the bytes of a file. */
  closeBytes(name: string, content: Uint8Array<ArrayBuffer>): Promise<Uint8Array<ArrayBuffer>>;
  openBytes(name: string, data: ArrayBuffer): Promise<Uint8Array<ArrayBuffer>>;
}

const text = new TextEncoder();
const IV_BYTES = 12;

function toBase64(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}
const fromBase64 = (data: string) => Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
const toUrl = (bytes: Uint8Array) =>
  toBase64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

export async function lockFor(code: string): Promise<Lock> {
  const secret = await crypto.subtle.importKey('raw', text.encode(code), 'HKDF', false, [
    'deriveBits',
    'deriveKey',
  ]);
  const from = (use: string) => ({
    name: 'HKDF',
    hash: 'SHA-256',
    salt: text.encode('allotment-planner sync 1'),
    info: text.encode(use),
  });
  const [token, naming, key] = await Promise.all([
    crypto.subtle.deriveBits(from('token'), secret, 256),
    crypto.subtle.deriveKey(
      from('names'),
      secret,
      { name: 'HMAC', hash: 'SHA-256', length: 256 },
      false,
      ['sign'],
    ),
    crypto.subtle.deriveKey(from('records'), secret, { name: 'AES-GCM', length: 256 }, false, [
      'encrypt',
      'decrypt',
    ]),
  ]);
  const closeBytes: Lock['closeBytes'] = async (name, content) => {
    const iv = crypto.getRandomValues(new Uint8Array(IV_BYTES));
    const how = { name: 'AES-GCM', iv, additionalData: text.encode(name) };
    const sealed = await crypto.subtle.encrypt(how, key, content);
    const data = new Uint8Array(IV_BYTES + sealed.byteLength);
    data.set(iv);
    data.set(new Uint8Array(sealed), IV_BYTES);
    return data;
  };
  const openBytes: Lock['openBytes'] = async (name, data) => {
    const iv = new Uint8Array(data, 0, Math.min(IV_BYTES, data.byteLength));
    const how = { name: 'AES-GCM', iv, additionalData: text.encode(name) };
    return new Uint8Array(await crypto.subtle.decrypt(how, key, data.slice(IV_BYTES)));
  };
  return {
    token: toUrl(new Uint8Array(token)),
    async nameOf(table, id) {
      const signed = await crypto.subtle.sign('HMAC', naming, text.encode(`${table}:${id}`));
      return toUrl(new Uint8Array(signed));
    },
    close: async (name, content) =>
      toBase64(await closeBytes(name, text.encode(JSON.stringify(content)))),
    open: async (name, data) =>
      JSON.parse(new TextDecoder().decode(await openBytes(name, fromBase64(data).buffer))),
    closeBytes,
    openBytes,
  };
}
