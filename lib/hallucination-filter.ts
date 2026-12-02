import type { SttAccuracyMode, SubtitleCue } from '@/types/subtitle';
import { STT_ACCURACY_MODES } from '@/lib/languages';
import { collapseConsecutiveRepetitions } from '@/lib/translators/text-cleaner';

export interface RawWhisperChunk {
  timestamp: [number, number | null];
  text: string;
}

const KNOWN_HALLUCINATIONS = new Set([
  'thank you',
  'thank you.',
  'thank you!',
  'thank you for watching',
  'thank you for watching.',
  'thank you for watching!',
  'thanks for watching',
  'thanks for watching.',
  'thanks for watching!',
  'please subscribe',
  'subscribe',
  'subtitles by the amara.org community',
  'amara.org',
  "sous-titres réalisés para la communauté d'amara.org",
  'cảm ơn các bạn đã xem',
  'cảm ơn các bạn đã theo dõi',
  'hãy đăng ký kênh',
  'hãy subscribe cho kênh ghiền mì gõ để không bỏ lỡ những video hấp dẫn',
  'đăng ký kênh để ủng hộ mình nhé',
  'các bạn hãy đăng ký kênh để ủng hộ mình nhé',
  'nhớ đăng ký kênh',
  'ご視聴ありがとうございました',
  '視聴ありがとうございました',
  '시청해 주셔서 감사합니다',
  '구독과 좋아요',
  '谢谢观看',
  '感谢观看',
  '请订阅',
  'you',
  'bye',
  'bye.',
  'mbc 뉴스 이덕영입니다',
]);

function normalizeForCompare(text: string): string {
  return text
    .toLowerCase()
    .replace(/[\[\]()（）【】♪♫🎵🎶★☆•….,!?;:'"“”‘’\-_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function stripMusicSymbols(text: string): string {
  return text
    .replace(/[♪♫🎵🎶★☆]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function getWordOverlapSimilarity(a: string, b: string): number {
  const wordsA = normalizeForCompare(a).split(' ').filter(Boolean);
  const wordsB = normalizeForCompare(b).split(' ').filter(Boolean);
  if (wordsA.length === 0 || wordsB.length === 0) return 0;
  const setA = new Set(wordsA);
  const setB = new Set(wordsB);
  let common = 0;
  for (const w of setA) {
    if (setB.has(w)) common++;
  }
  return common / Math.max(setA.size, setB.size);
}

/**
 * If the end of `prevText` overlaps with the start of `currText` (common Whisper
 * 30s/180s stride artifact), trims the duplicated prefix from `currText`.
 */
function trimOverlapPrefix(prevText: string, currText: string): string {
  const prevWords = prevText.split(/\s+/).filter(Boolean);
  const currWords = currText.split(/\s+/).filter(Boolean);
  const maxOverlap = Math.min(8, prevWords.length, currWords.length);

  for (let len = maxOverlap; len >= 2; len--) {
    const tail = prevWords
      .slice(prevWords.length - len)
      .map((w) => normalizeForCompare(w))
      .join(' ');
    const head = currWords
      .slice(0, len)
      .map((w) => normalizeForCompare(w))
      .join(' ');
    if (tail && tail === head) {
      return currWords.slice(len).join(' ').trim();
    }
  }
  return currText;
}

function hasExcessiveRepetition(text: string): boolean {
  const words = normalizeForCompare(text).split(' ').filter(Boolean);
  if (words.length < 4) return false;

  if (words.length >= 5) {
    const counts = new Map<string, number>();
    for (const w of words) {
      counts.set(w, (counts.get(w) ?? 0) + 1);
    }
    const maxCount = Math.max(...counts.values());
    if (maxCount / words.length >= 0.78) {
      return true;
    }
  }

  for (let n = 1; n <= 3; n++) {
    if (words.length < n * 4) continue;
    let consecutive = 1;
    for (let i = n; i <= words.length - n; i += n) {
      const prev = words.slice(i - n, i).join(' ');
      const curr = words.slice(i, i + n).join(' ');
      if (prev === curr) {
        consecutive += 1;
        if (consecutive >= 4) return true;
      } else {
        consecutive = 1;
      }
    }
  }

  return false;
}

function isNoiseOrBracketedOnly(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed) return true;
  if (/^[\[\(（【♪♫\s]*([a-zA-ZÀ-ỹ\s]{1,20})[\]\)）】♪♫\s]*$/.test(trimmed)) {
    const inner = trimmed.replace(/[\[\]\(\)（）【】♪♫\s]/g, '').toLowerCase();
    if (
      [
        'music',
        'âmnhạc',
        'nhạc',
        'nhạcnền',
        'applause',
        'vỗtay',
        'silence',
        'imặng',
        'im_lặng',
        'laughter',
        'tiếngcười',
        'inaudible',
        'blankaudio',
        'blank_audio',
      ].includes(inner)
    ) {
      return true;
    }
  }
  const alnum = trimmed.replace(/[^\p{L}\p{N}]/gu, '');
  return alnum.length === 0;
}

function splitTextForSubtitle(text: string, maxChars: number): string[] {
  const cleaned = text.replace(/\s+/g, ' ').trim();
  if (cleaned.length <= maxChars) return [cleaned];

  // First try splitting at sentence/clause punctuation
  const rawClauseParts = cleaned
    .split(/(?<=[.!?;,。！？，；])\s+/)
    .map((p) => p.trim())
    .filter(Boolean);

  // Sub-split long unpunctuated clauses on capitalized transition starters
  const clauseParts: string[] = [];
  for (const part of rawClauseParts) {
    if (part.length <= maxChars) {
      clauseParts.push(part);
    } else {
      const subParts = part
        .split(
          /\s+(?=(?:Baby|Yeah|Oh|And|But|So|Because|When|While|Then|Now|You|We|They|She|He|I'm|I've|I'll|You're|Don't|Won't|Can't)\b)/
        )
        .map((s) => s.trim())
        .filter(Boolean);
      clauseParts.push(...subParts);
    }
  }

  const chunks: string[] = [];
  let buffer = '';

  const pushWrappedByWords = (segment: string) => {
    const words = segment.split(/\s+/);
    let line = '';
    for (const w of words) {
      if (!line) {
        line = w;
      } else if (line.length + 1 + w.length <= maxChars) {
        line += ' ' + w;
      } else {
        chunks.push(line);
        line = w;
      }
    }
    if (line) chunks.push(line);
  };

  for (const part of clauseParts) {
    if (!buffer) {
      if (part.length <= maxChars) {
        buffer = part;
      } else {
        pushWrappedByWords(part);
      }
    } else if (buffer.length + 1 + part.length <= maxChars) {
      buffer += ' ' + part;
    } else {
      chunks.push(buffer);
      if (part.length <= maxChars) {
        buffer = part;
      } else {
        buffer = '';
        pushWrappedByWords(part);
      }
    }
  }
  if (buffer) chunks.push(buffer);

  return chunks.length > 0 ? chunks : [cleaned];
}

export function resegmentCues(
  cues: SubtitleCue[],
  accuracyMode: SttAccuracyMode
): SubtitleCue[] {
  if (accuracyMode === 'fast') return cues;

  const modeCfg =
    STT_ACCURACY_MODES.find((m) => m.id === accuracyMode) ??
    STT_ACCURACY_MODES[1];
  const maxChars = modeCfg.maxCharsPerCue;

  const splitCues: SubtitleCue[] = [];

  for (const cue of cues) {
    const parts = splitTextForSubtitle(cue.text, maxChars);
    if (parts.length <= 1) {
      splitCues.push(cue);
      continue;
    }

    const totalChars = parts.reduce((acc, p) => acc + Math.max(1, p.length), 0);
    const totalDur = Math.max(0.4, cue.end - cue.start);
    let cursor = cue.start;

    parts.forEach((part, idx) => {
      const ratio = Math.max(1, part.length) / totalChars;
      const segDur =
        idx === parts.length - 1
          ? Math.max(0.35, cue.end - cursor)
          : Math.max(0.45, totalDur * ratio);
      const end =
        idx === parts.length - 1
          ? Math.max(cursor + 0.35, cue.end)
          : Math.min(cue.end, cursor + segDur);

      splitCues.push({
        id: `${cue.id}-p${idx + 1}`,
        index: splitCues.length + 1,
        start: Number(cursor.toFixed(3)),
        end: Number(end.toFixed(3)),
        text: part,
      });
      cursor = end;
    });
  }

  // Merge tiny trailing fragments (< 0.65s and < 14 chars) with preceding cue if within maxChars * 1.25
  const merged: SubtitleCue[] = [];
  for (const c of splitCues) {
    const dur = c.end - c.start;
    const prev = merged[merged.length - 1];
    if (
      prev &&
      dur < 0.65 &&
      c.text.length < 14 &&
      c.start - prev.end < 0.4 &&
      prev.text.length + 1 + c.text.length <= Math.round(maxChars * 1.25)
    ) {
      prev.text = `${prev.text} ${c.text}`.trim();
      prev.end = c.end;
    } else {
      merged.push({ ...c, index: merged.length + 1 });
    }
  }

  return merged;
}

export interface HallucinationFilterResult {
  cues: SubtitleCue[];
  removedCount: number;
}

export function filterAndBuildCues(
  rawChunks: RawWhisperChunk[],
  totalDuration: number,
  accuracyMode: SttAccuracyMode = 'balanced'
): HallucinationFilterResult {
  const cues: SubtitleCue[] = [];
  let removedCount = 0;
  let lastNormalized = '';
  let lastStart = -1;

  for (const chunk of rawChunks) {
    let rawText = collapseConsecutiveRepetitions(
      stripMusicSymbols(chunk.text ?? '')
    );
    let norm = normalizeForCompare(rawText);

    if (
      !rawText ||
      isNoiseOrBracketedOnly(rawText) ||
      KNOWN_HALLUCINATIONS.has(rawText.toLowerCase()) ||
      KNOWN_HALLUCINATIONS.has(norm) ||
      hasExcessiveRepetition(rawText)
    ) {
      removedCount += 1;
      continue;
    }

    let start = typeof chunk.timestamp?.[0] === 'number' ? chunk.timestamp[0] : 0;
    let end =
      typeof chunk.timestamp?.[1] === 'number'
        ? chunk.timestamp[1]
        : Math.min(totalDuration || start + 3, start + 3);

    start = Math.max(0, start);
    end = Math.min(totalDuration > 0 ? totalDuration : end, end);

    if (end <= start) {
      end = start + 0.8;
    }

    if (end - start < 0.18 && norm.length <= 2) {
      removedCount += 1;
      continue;
    }

    if (cues.length > 0) {
      const prev = cues[cues.length - 1];
      const timeGap = start - prev.end;

      // Exact or near-duplicate chunk across window/stride boundary
      if (
        (norm === lastNormalized &&
          (Math.abs(start - lastStart) < 4 || timeGap < 1.5)) ||
        (timeGap < 2.2 && getWordOverlapSimilarity(prev.text, rawText) >= 0.78)
      ) {
        if (rawText.length > prev.text.length && timeGap < 2.2) {
          prev.text = rawText;
        }
        if (start <= prev.end + 1.5) {
          prev.end = Math.max(prev.end, end);
        }
        removedCount += 1;
        continue;
      }

      // Trim duplicated stride prefix words if overlapping closely in time
      if (timeGap < 1.8) {
        const trimmed = trimOverlapPrefix(prev.text, rawText);
        if (!trimmed) {
          prev.end = Math.max(prev.end, end);
          removedCount += 1;
          continue;
        }
        rawText = trimmed;
        norm = normalizeForCompare(rawText);
      }

      if (start < prev.start + 0.05) {
        if (
          prev.text.toLowerCase().includes(rawText.toLowerCase()) ||
          rawText.toLowerCase().includes(prev.text.toLowerCase())
        ) {
          if (rawText.length > prev.text.length) {
            prev.text = rawText;
            prev.end = Math.max(prev.end, end);
          }
          removedCount += 1;
          continue;
        }
        start = Math.max(start, prev.end);
        if (end <= start) end = start + 0.6;
      } else if (start < prev.end) {
        prev.end = Math.max(prev.start + 0.2, start - 0.02);
      }
    }

    const index = cues.length + 1;
    cues.push({
      id: `cue-${index}-${Math.round(start * 1000)}`,
      index,
      start: Number(start.toFixed(3)),
      end: Number(end.toFixed(3)),
      text: rawText,
    });

    lastNormalized = norm;
    lastStart = start;
  }

  const finalCues = resegmentCues(cues, accuracyMode);
  return { cues: finalCues, removedCount };
}
