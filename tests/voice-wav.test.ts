import { describe, expect, it } from 'vitest';
import { wavOf } from '../src/app/voice/wav';

const bytes = async (blob: Blob) => new DataView(await blob.arrayBuffer());
const ascii = (view: DataView, at: number, len: number) => String.fromCharCode(...Array.from({ length: len }, (_, i) => view.getUint8(at + i)));

describe('wavOf', () => {
  it('writes a 44 byte header that a 16 kHz mono 16-bit PCM reader accepts', async () => {
    const wav = await bytes(wavOf(new Float32Array([0, 0, 0]), 16000));
    expect(ascii(wav, 0, 4)).toBe('RIFF');
    expect(wav.getUint32(4, true)).toBe(36 + 6);
    expect(ascii(wav, 8, 4)).toBe('WAVE');
    expect(ascii(wav, 12, 4)).toBe('fmt ');
    expect(wav.getUint16(20, true)).toBe(1); // PCM
    expect(wav.getUint16(22, true)).toBe(1); // one channel
    expect(wav.getUint32(24, true)).toBe(16000);
    expect(wav.getUint32(28, true)).toBe(32000); // byte rate
    expect(wav.getUint16(34, true)).toBe(16);
    expect(ascii(wav, 36, 4)).toBe('data');
    expect(wav.getUint32(40, true)).toBe(6);
    expect(wav.byteLength).toBe(44 + 6);
  });

  it('keeps the rate it is given in the header', async () => {
    const wav = await bytes(wavOf(new Float32Array(1), 8000));
    expect(wav.getUint32(24, true)).toBe(8000);
    expect(wav.getUint32(28, true)).toBe(16000);
  });

  it('maps samples to 16-bit values, clamping anything past -1..1', async () => {
    const wav = await bytes(wavOf(new Float32Array([1, -1, 0, 2]), 16000));
    expect([0, 1, 2, 3].map((i) => wav.getInt16(44 + 2 * i, true))).toEqual([32767, -32768, 0, 32767]);
  });

  it('labels the blob as audio/wav', () => {
    expect(wavOf(new Float32Array(0), 16000).type).toBe('audio/wav');
  });
});
