export const VIENEU_SAMPLE_RATE = 48000;

/**
 * Encodes a mono Float32Array PCM buffer into a standard 16-bit PCM WAV Uint8Array.
 */
export function encodeMonoWav(
  pcm: Float32Array,
  sampleRate = VIENEU_SAMPLE_RATE
): Uint8Array {
  const numSamples = pcm.length;
  const buffer = new ArrayBuffer(44 + numSamples * 2);
  const view = new DataView(buffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + numSamples * 2, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true); // byte rate
  view.setUint16(32, 2, true); // block align
  view.setUint16(34, 16, true); // bits per sample
  writeStr(36, 'data');
  view.setUint32(40, numSamples * 2, true);

  let offset = 44;
  for (let i = 0; i < numSamples; i++) {
    const clamped = Math.max(-1, Math.min(1, pcm[i]));
    const int16 = clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff;
    view.setInt16(offset, int16, true);
    offset += 2;
  }

  return new Uint8Array(buffer);
}

/**
 * Trims leading/trailing near-silence from synthesized TTS audio for cleaner cue pacing.
 */
export function trimSilence(
  pcm: Float32Array,
  threshold = 0.008,
  padSamples = 1200
): Float32Array {
  let start = 0;
  while (start < pcm.length && Math.abs(pcm[start]) < threshold) start++;
  let end = pcm.length - 1;
  while (end > start && Math.abs(pcm[end]) < threshold) end--;
  if (end <= start) return pcm;
  const s = Math.max(0, start - padSamples);
  const e = Math.min(pcm.length, end + padSamples);
  return pcm.subarray(s, e);
}

/**
 * Simple linear resampler to fit an audio cue inside an allocated duration window
 * when TTS speech slightly exceeds the gap before the next subtitle cue.
 */
function timeFitPcm(pcm: Float32Array, maxSamples: number): Float32Array {
  if (pcm.length <= maxSamples || maxSamples <= 0) return pcm;
  const speedRatio = pcm.length / maxSamples;
  // Cap speedup to 1.38x to keep voice natural; if still slightly longer, let it fit cleanly
  const clampedTarget =
    speedRatio > 1.38 ? Math.floor(pcm.length / 1.38) : maxSamples;
  const out = new Float32Array(clampedTarget);
  const ratio = (pcm.length - 1) / Math.max(1, clampedTarget - 1);
  for (let i = 0; i < clampedTarget; i++) {
    const pos = i * ratio;
    const idx = Math.floor(pos);
    const frac = pos - idx;
    const s0 = pcm[idx] ?? 0;
    const s1 = pcm[Math.min(pcm.length - 1, idx + 1)] ?? s0;
    out[i] = s0 + (s1 - s0) * frac;
  }
  return out;
}

export interface SynthesizedCueSegment {
  start: number;
  end: number;
  pcm: Float32Array;
}

/**
 * Places all synthesized VieNeu-TTS cue clips onto a continuous 48kHz timeline
 * matching video duration, ready for FFmpeg dubbing mux.
 */
export function buildTimelineDubbingWav(
  segments: SynthesizedCueSegment[],
  totalDurationSec: number
): Uint8Array {
  const maxCueEnd = segments.reduce((m, s) => Math.max(m, s.end), 0);
  const finalDur = Math.max(totalDurationSec, maxCueEnd + 0.5, 1);
  const totalSamples = Math.ceil(finalDur * VIENEU_SAMPLE_RATE);
  const timeline = new Float32Array(totalSamples);

  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i];
    if (!seg.pcm || seg.pcm.length === 0) continue;

    const nextStart =
      i + 1 < segments.length ? segments[i + 1].start : finalDur;
    const availableSec = Math.max(0.5, nextStart - seg.start - 0.06);
    const maxSamples = Math.floor(availableSec * VIENEU_SAMPLE_RATE);

    const trimmed = trimSilence(seg.pcm);
    const fitted = timeFitPcm(trimmed, maxSamples);

    const startIdx = Math.max(0, Math.floor(seg.start * VIENEU_SAMPLE_RATE));
    const fadeLen = Math.min(240, Math.floor(fitted.length / 4));

    for (let j = 0; j < fitted.length; j++) {
      const dst = startIdx + j;
      if (dst >= timeline.length) break;
      let gain = 1;
      if (j < fadeLen) gain = j / fadeLen;
      else if (j > fitted.length - fadeLen) {
        gain = (fitted.length - j) / fadeLen;
      }
      timeline[dst] = Math.max(
        -1,
        Math.min(1, timeline[dst] + fitted[j] * gain)
      );
    }
  }

  return encodeMonoWav(timeline, VIENEU_SAMPLE_RATE);
}
