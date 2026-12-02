import type { SubtitleTranslatorProvider } from './types';
import {
  prepareTextForTranslation,
  sanitizeTranslatedText,
  splitIntoTranslationClauses,
} from './text-cleaner';

const memoryCache = new Map<string, string>();

async function translateViaMyMemory(
  query: string,
  src: string,
  tgt: string,
  signal?: AbortSignal
): Promise<string> {
  const clean = prepareTextForTranslation(query);
  if (!clean) return '';

  const cacheKey = `${src}|${tgt}|${clean.toLowerCase()}`;
  const hit = memoryCache.get(cacheKey);
  if (hit !== undefined) return hit;

  const fetchOne = async (part: string): Promise<string> => {
    const subKey = `${src}|${tgt}|${part.toLowerCase()}`;
    const subHit = memoryCache.get(subKey);
    if (subHit !== undefined) return subHit;

    const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(
      part
    )}&langpair=${encodeURIComponent(`${src}|${tgt}`)}`;

    const res = await fetch(url, { signal });
    if (!res.ok) {
      throw new Error(`MyMemory trả về mã lỗi HTTP ${res.status}`);
    }
    const data = (await res.json()) as {
      responseStatus?: number;
      responseDetails?: string;
      responseData?: { translatedText?: string };
    };

    if (data.responseStatus && data.responseStatus !== 200) {
      throw new Error(
        data.responseDetails || 'MyMemory đã vượt quá hạn mức miễn phí.'
      );
    }

    const translated = sanitizeTranslatedText(
      data.responseData?.translatedText?.trim() ?? part,
      part
    );
    memoryCache.set(subKey, translated);
    return translated;
  };

  let out = '';
  if (clean.length <= 360) {
    out = await fetchOne(clean);
  } else {
    const clauses = splitIntoTranslationClauses(clean, 240);
    const parts: string[] = [];
    for (const c of clauses) {
      parts.push(await fetchOne(c));
    }
    out = sanitizeTranslatedText(parts.join(' '), clean);
  }

  memoryCache.set(cacheKey, out);
  return out;
}

export const myMemoryTranslator: SubtitleTranslatorProvider = {
  id: 'mymemory',
  name: 'MyMemory Public API (Tự nhiên, Online)',
  shortLabel: 'MyMemory API',
  description:
    'Dịch trực tuyến miễn phí không cần API key, câu chữ tự nhiên hơn cho nhạc & hội thoại; có bộ nhớ đệm chống dịch trùng.',
  modeLabel: 'Trực tuyến · Miễn phí',
  isOffline: false,
  async isAvailable() {
    return typeof navigator !== 'undefined' ? navigator.onLine : true;
  },
  async translateBatch(texts, ctx) {
    const results = new Array<string>(texts.length).fill('');
    const CONCURRENCY = 3;
    let completed = 0;

    for (let i = 0; i < texts.length; i += CONCURRENCY) {
      if (ctx.signal?.aborted) {
        throw new Error('Đã hủy quá trình dịch.');
      }

      const slice = texts.slice(i, i + CONCURRENCY);
      const translatedSlice = await Promise.all(
        slice.map(async (text) => {
          if (!text.trim()) return '';
          return translateViaMyMemory(
            text,
            ctx.sourceLang,
            ctx.targetLang,
            ctx.signal
          );
        })
      );

      for (let j = 0; j < translatedSlice.length; j++) {
        results[i + j] = translatedSlice[j];
      }

      completed = Math.min(texts.length, i + slice.length);
      ctx.onProgress?.(
        completed,
        texts.length,
        `Đang dịch tự nhiên qua MyMemory (${completed}/${texts.length})...`
      );
    }

    return results;
  },
};
