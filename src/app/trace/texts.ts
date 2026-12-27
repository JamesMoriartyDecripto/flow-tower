const known = new Map<string, Promise<string | undefined>>();
const fromFiles = new Map<string, string>();

/** Bodies a job already carries (a job opened from a file): they answer before the server is asked. */
export function setTexts(record: Record<string, string>): void {
  for (const [hash, body] of Object.entries(record)) {
    known.set(hash, Promise.resolve(body));
    fromFiles.set(hash, body);
  }
}

/** The body an opened file carries under a hash; undefined when the file left it out. */
export function fileTextOf(hash: string): string | undefined {
  return fromFiles.get(hash);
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

async function fetchText(hash: string): Promise<string | undefined> {
  const res = await fetch(`/api/traces/text?${new URLSearchParams({ hash })}`);
  if (res.status === 404) return undefined;
  if (!res.ok) throw new Error(`the text request was refused (${res.status})`);
  return res.text();
}
