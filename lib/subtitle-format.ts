import type { SubtitleCue, SubtitleDisplayMode } from '@/types/subtitle';

function pad2(n: number): string {
  return String(Math.floor(n)).padStart(2, '0');
}

function pad3(n: number): string {
  return String(Math.floor(n)).padStart(3, '0');
}

export function formatTimeDisplay(seconds: number): string {
  const safe = Math.max(0, seconds);
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = Math.floor(safe % 60);
  if (h > 0) {
    return `${pad2(h)}:${pad2(m)}:${pad2(s)}`;
  }
  return `${pad2(m)}:${pad2(s)}`;
}

export function formatSrtTime(seconds: number): string {
  const safe = Math.max(0, seconds);
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = Math.floor(safe % 60);
  const ms = Math.round((safe - Math.floor(safe)) * 1000);
  if (ms === 1000) {
    return formatSrtTime(Math.floor(safe) + 1);
  }
  return `${pad2(h)}:${pad2(m)}:${pad2(s)},${pad3(ms)}`;
}

export function formatVttTime(seconds: number): string {
  const safe = Math.max(0, seconds);
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = Math.floor(safe % 60);
  const ms = Math.round((safe - Math.floor(safe)) * 1000);
  if (ms === 1000) {
    return formatVttTime(Math.floor(safe) + 1);
  }
  return `${pad2(h)}:${pad2(m)}:${pad2(s)}.${pad3(ms)}`;
}

function resolveCueLines(
  cue: SubtitleCue,
  mode: SubtitleDisplayMode
): string {
  const orig = cue.text.trim();
  const trans = cue.translatedText?.trim() ?? '';

  if (mode === 'original') return orig;
  if (mode === 'translated') return trans || orig;
  // bilingual
  if (trans && trans !== orig) {
    return `${trans}\n${orig}`;
  }
  return orig;
}

export function exportToSRT(
  cues: SubtitleCue[],
  mode: SubtitleDisplayMode
): string {
  return cues
    .map((cue, idx) => {
      const start = formatSrtTime(cue.start);
      const end = formatSrtTime(Math.max(cue.end, cue.start + 0.1));
      const body = resolveCueLines(cue, mode);
      return `${idx + 1}\n${start} --> ${end}\n${body}`;
    })
    .join('\n\n')
    .concat('\n');
}

export function exportToVTT(
  cues: SubtitleCue[],
  mode: SubtitleDisplayMode
): string {
  const blocks = cues
    .map((cue) => {
      const start = formatVttTime(cue.start);
      const end = formatVttTime(Math.max(cue.end, cue.start + 0.1));
      const body = resolveCueLines(cue, mode);
      return `${start} --> ${end}\n${body}`;
    })
    .join('\n\n');

  return `WEBVTT\n\n${blocks}\n`;
}

export function triggerFileDownload(
  content: string,
  filename: string,
  mimeType: string
): void {
  const blob = new Blob([content], { type: `${mimeType};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const i = Math.min(
    units.length - 1,
    Math.floor(Math.log(bytes) / Math.log(1024))
  );
  const val = bytes / Math.pow(1024, i);
  return `${val.toFixed(i >= 2 ? 1 : 0)} ${units[i]}`;
}
