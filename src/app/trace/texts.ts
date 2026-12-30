import { stringify } from 'yaml';

const known = new Map<string, Promise<string | undefined>>();

/** The readable YAML of a body that is a JSON object or array, one line per value; undefined for any other text, or a body YAML cannot show. */
export function asYaml(text: string): string | undefined {
  try {
    const value: unknown = JSON.parse(text);
    if (typeof value !== 'object' || value === null) return undefined;
    return stringify(value, { lineWidth: 0 });
  } catch {
    return undefined;
  }
}

/**
 * The body stored under a content hash, asked of the server once and then remembered. A body the
 * retention has dropped resolves undefined; a refused or failed request rejects and is not remembered.
 */
export function textOf(hash: string): Promise<string | undefined> {
  let text = known.get(hash);
  if (!text) {
    text = fetchText(hash).catch((error: unknown) => {
      known.delete(hash);
      throw error;
    });
    known.set(hash, text);
  }
  return text;
}

const LANES = 6;

/** The bodies of the hashes the server still has, asked for at most six at a time; the gone ones are left out. */
export async function textsOf(hashes: string[]): Promise<Record<string, string>> {
  const found: Record<string, string> = {};
  let next = 0;
  const lane = async () => {
    while (next < hashes.length) {
      const hash = hashes[next++];
      const body = await textOf(hash);
      if (body !== undefined) found[hash] = body;
    }
  };
  await Promise.all(Array.from({ length: Math.min(LANES, hashes.length) }, lane));
  return found;
}

async function fetchText(hash: string): Promise<string | undefined> {
  const res = await fetch(`/api/traces/text?${new URLSearchParams({ hash })}`);
  if (res.status === 404) return undefined;
  if (!res.ok) throw new Error(`the text request was refused (${res.status})`);
  return res.text();
}
