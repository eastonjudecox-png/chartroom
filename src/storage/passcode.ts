export interface PasscodeRecord {
  salt: string;
  hash: string;
  iterations: number;
}

const ITERATIONS = 120_000;

function bytesToHex(bytes: ArrayBuffer): string {
  return [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function hexToBytes(hex: string): Uint8Array {
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  return out;
}

export function isValidPasscode(value: string): boolean {
  return /^\d{4,6}$/.test(value);
}

export async function hashPasscode(passcode: string, existingSalt?: string, iterations = ITERATIONS): Promise<PasscodeRecord> {
  const saltBytes = existingSalt ? hexToBytes(existingSalt) : crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(passcode), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: saltBytes as BufferSource, iterations, hash: 'SHA-256' },
    key,
    256,
  );
  return { salt: bytesToHex(saltBytes.buffer), hash: bytesToHex(bits), iterations };
}

export async function verifyPasscode(passcode: string, record: PasscodeRecord): Promise<boolean> {
  const next = await hashPasscode(passcode, record.salt, record.iterations);
  return timingSafeEqual(next.hash, record.hash);
}

export function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
