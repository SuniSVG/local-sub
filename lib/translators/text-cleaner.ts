/**
 * Utilities for preparing STT cues for translation and removing
 * autoregressive repetition loops / OpenSubtitles symbol hallucinations
 * (such as "♪ Mãi mãi mãi mãi...") from MT outputs.
 */

const MUSIC_SYMBOL_RE = /[♪♫🎵🎶★☆]+/g;

function normalizeToken(token: string): string {
  return token
    .toLowerCase()
    .replace(/^[\p{P}\p{S}]+|[\p{P}\p{S}]+$/gu, '');
}

/**
 * Collapses consecutive repeated 1-word, 2-word, 3-word, or 4-word phrases
 * when repeated 3+ times in a row (keeps natural double emphasis like "no, no").
 */
export function collapseConsecutiveRepetitions(text: string): string {
  let result = text.replace(/\s+/g, ' ').trim();
  if (!result) return '';

  // Also collapse immediate hyphen/comma separated loops like "mãi, mãi, mãi, mãi"
  for (let ngram = 1; ngram <= 4; ngram++) {
    const words = result.split(' ').filter(Boolean);
    if (words.length < ngram * 3) continue;

    const out: string[] = [];
    let i = 0;
    while (i < words.length) {
      if (i + ngram <= words.length) {
        const pattern = words
          .slice(i, i + ngram)
          .map(normalizeToken)
          .join(' ');

        if (pattern.length > 0) {
          let repeats = 1;
          while (i + (repeats + 1) * ngram <= words.length) {
            const candidate = words
              .slice(i + repeats * ngram, i + (repeats + 1) * ngram)
              .map(normalizeToken)
              .join(' ');
            if (candidate === pattern) {
              repeats += 1;
            } else {
              break;
            }
          }

          if (repeats >= 3) {
            // Keep just 1 clean occurrence when decoder stuck in >=3x loop
            out.push(...words.slice(i, i + ngram));
            i += repeats * ngram;
            continue;
          }
        }
      }
      out.push(words[i]);
      i += 1;
    }
    result = out.join(' ');
  }

  return result.trim();
}

/**
 * Checks whether translated text is still severely repetitive or exploded in length.
 */
export function hasPathologicalRepetition(
  translated: string,
  sourceText?: string
): boolean {
  const words = translated
    .split(/\s+/)
    .map(normalizeToken)
    .filter(Boolean);

  if (words.length >= 8) {
    const counts = new Map<string, number>();
    for (const w of words) {
      counts.set(w, (counts.get(w) ?? 0) + 1);
    }
    const maxFreq = Math.max(...counts.values());
    if (maxFreq / words.length >= 0.52) {
      return true;
    }
  }

  if (sourceText) {
    const srcWords = sourceText.trim().split(/\s+/).filter(Boolean).length;
    if (srcWords > 0 && words.length > Math.max(18, srcWords * 3.4)) {
      return true;
    }
  }

  return false;
}

/**
 * Cleans STT text before passing it to an MT model so stray musical symbols
 * or stuttered repetitions do not trigger subtitle-corpus hallucinations.
 */
export function prepareTextForTranslation(text: string): string {
  const withoutMusic = text
    .replace(MUSIC_SYMBOL_RE, ' ')
    .replace(/\[(?:music|âm nhạc|nhạc nền|applause|laughter|silence)\]/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  return collapseConsecutiveRepetitions(withoutMusic);
}

/**
 * Splits a long unpunctuated or multi-clause subtitle cue into short,
 * clean clauses so small MT models (OPUS-MT / NLLB) never hit padding loops.
 */
export function splitIntoTranslationClauses(
  text: string,
  maxClauseChars = 58
): string[] {
  const cleaned = prepareTextForTranslation(text);
  if (!cleaned) return [];
  if (cleaned.length <= maxClauseChars) return [cleaned];

  // Step 1: Split on sentence punctuation and commas/semicolons
  const roughParts = cleaned
    .split(/(?<=[.!?;,。！？，；])\s+/)
    .map((p) => p.trim())
    .filter(Boolean);

  const clauses: string[] = [];

  for (const part of roughParts) {
    if (part.length <= maxClauseChars) {
      clauses.push(part);
      continue;
    }

    // Step 2: Split run-on lyrics/speech before capitalized clause starters
    const boundarySplit = part
      .split(
        /\s+(?=(?:Baby|Yeah|Oh|And|But|So|Because|When|While|Then|Now|Wait|Look|Hey|You|We|They|She|He|I'm|I've|I'll|You're|Don't|Won't|Can't)\b)/
      )
      .map((s) => s.trim())
      .filter(Boolean);

    let buffer = '';
    for (const seg of boundarySplit) {
      if (!buffer) {
        buffer = seg;
      } else if (buffer.length + 1 + seg.length <= maxClauseChars) {
        buffer += ' ' + seg;
      } else {
        clauses.push(buffer);
        buffer = seg;
      }
    }
    if (buffer) {
      // Final safety wrap by word count if still huge
      if (buffer.length <= maxClauseChars * 1.35) {
        clauses.push(buffer);
      } else {
        const words = buffer.split(/\s+/);
        let chunk = '';
        for (const w of words) {
          if (!chunk) {
            chunk = w;
          } else if (chunk.length + 1 + w.length <= maxClauseChars) {
            chunk += ' ' + w;
          } else {
            clauses.push(chunk);
            chunk = w;
          }
        }
        if (chunk) clauses.push(chunk);
      }
    }
  }

  return clauses.length > 0 ? clauses : [cleaned];
}

/**
 * Post-processes translated subtitle text to remove hallucinated musical notes,
 * repeated n-gram loops, and spacing artifacts.
 */
export function sanitizeTranslatedText(
  translated: string,
  sourceText?: string
): string {
  let out = translated
    .replace(MUSIC_SYMBOL_RE, ' ')
    .replace(/\[(?:âm nhạc|nhạc|music|vỗ tay|tiếng cười)\]/gi, ' ')
    .replace(/\s+([,.;:!?])/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();

  out = collapseConsecutiveRepetitions(out);

  // If still excessively long due to non-adjacent loops, deduplicate repeating phrases separated by punctuation
  if (hasPathologicalRepetition(out, sourceText)) {
    const parts = out
      .split(/(?<=[.!?;,])\s+/)
      .map((p) => p.trim())
      .filter(Boolean);
    const seen = new Set<string>();
    const deduped: string[] = [];
    for (const p of parts) {
      const key = p.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        deduped.push(p);
      }
    }
    out = deduped.join(' ').trim();
  }

  return out;
}
