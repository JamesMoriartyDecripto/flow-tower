const RATE = 16000;

/**
 * A recorded clip as 16 kHz mono 16-bit WAV. The browser decodes whatever it recorded (WebM from Chrome has no
 * duration, which Groq refuses as "too short"), so the upload is always WAV.
 */
export async function toWav(audio: Blob): Promise<Blob> {
  const decoded = await new OfflineAudioContext(1, 1, RATE).decodeAudioData(await audio.arrayBuffer());
  return wavOf(decoded.getChannelData(0), RATE);
}

/** PCM samples in -1..1 as a mono 16-bit WAV file at `rate` Hz; values outside -1..1 are clamped. */
export function wavOf(samples: Float32Array, rate: number): Blob {
  const data = samples.length * 2;
  const out = new DataView(new ArrayBuffer(44 + data));
  const text = (at: number, s: string) => { for (let i = 0; i < s.length; i++) out.setUint8(at + i, s.charCodeAt(i)); };
  text(0, 'RIFF');
  out.setUint32(4, 36 + data, true);
  text(8, 'WAVE');
  text(12, 'fmt ');
  out.setUint32(16, 16, true); // PCM fmt chunk size
  out.setUint16(20, 1, true); // PCM
  out.setUint16(22, 1, true); // mono
  out.setUint32(24, rate, true);
  out.setUint32(28, rate * 2, true); // byte rate
  out.setUint16(32, 2, true); // block align
  out.setUint16(34, 16, true); // bits per sample
  text(36, 'data');
  out.setUint32(40, data, true);
  samples.forEach((s, i) => {
    const c = Math.min(1, Math.max(-1, s));
    out.setInt16(44 + 2 * i, Math.round(c < 0 ? c * 0x8000 : c * 0x7fff), true);
  });
  return new Blob([out], { type: 'audio/wav' });
}
