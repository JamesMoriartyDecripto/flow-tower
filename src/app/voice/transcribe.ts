import { usePrefs } from '../settings';

/** Proves a request comes from this page: src/server/voice.ts refuses POSTs without it. */
const VOICE_HEADER = 'x-flow-tower-voice';

/** What the server returns for one clip. Throws with the server's message when the upload fails. */
export interface Transcript { text: string; ms?: number; cost?: number; language?: string }

const base64 = (blob: Blob) => new Promise<string>((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(String(reader.result).split(',')[1] ?? '');
  reader.onerror = () => reject(reader.error);
  reader.readAsDataURL(blob);
});

/** Uploads one clip to /api/voice. The language is the one set in Settings, or none: Whisper detects it from the clip. */
export async function transcribe(audio: Blob, format: string, signal?: AbortSignal): Promise<Transcript> {
  const language = usePrefs.getState().voiceLanguage;
  const r = await fetch('/api/voice', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', [VOICE_HEADER]: '1' },
    signal,
    // A hint helps short commands.
    body: JSON.stringify({ audio: await base64(audio), format, ...(language !== 'auto' && { language }) }),
  });
  const out = (await r.json()) as { text?: string; error?: string; ms?: number; cost?: number; language?: string };
  if (!r.ok) throw new Error(out.error ?? `HTTP ${r.status}`);
  return { text: out.text?.trim() ?? '', ms: out.ms, cost: out.cost, language: out.language };
}
