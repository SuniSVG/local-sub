import type { SubtitleTranslatorProvider } from './types';
import {
  prepareTextForTranslation,
  sanitizeTranslatedText,
} from './text-cleaner';

const DEFAULT_LIBRE_ENDPOINT = 'https://libretranslate.com/translate';
const DELIMITER = '\n[[[CUE]]]\n';

export const libreTranslateProvider: SubtitleTranslatorProvider = {
  id: 'libretranslate',
  name: 'LibreTranslate (Public / Tự host)',
  shortLabel: 'LibreTranslate',
  description:
    'Kết nối tới máy chủ LibreTranslate mã nguồn mở (có thể nhập URL máy chủ riêng để không bị giới hạn).',
  modeLabel: 'Trực tuyến · Cắm rời URL',
  isOffline: false,
  async isAvailable() {
    return typeof navigator !== 'undefined' ? navigator.onLine : true;
  },
  async translateBatch(texts, ctx) {
    const endpoint =
      ctx.libreTranslateUrl?.trim() || DEFAULT_LIBRE_ENDPOINT;

    const results = [...texts];
    const BATCH_SIZE = 8;

    for (let i = 0; i < texts.length; i += BATCH_SIZE) {
      if (ctx.signal?.aborted) {
        throw new Error('Đã hủy quá trình dịch.');
      }

      const slice = texts.slice(i, i + BATCH_SIZE);
      const nonEmptyPairs = slice
        .map((t, offset) => ({ t: prepareTextForTranslation(t), offset }))
        .filter((item) => item.t.length > 0);

      if (nonEmptyPairs.length > 0) {
        const payloadText = nonEmptyPairs.map((p) => p.t).join(DELIMITER);
        const res = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            q: payloadText,
            source: ctx.sourceLang,
            target: ctx.targetLang,
            format: 'text',
          }),
          signal: ctx.signal,
        });

        if (!res.ok) {
          const errBody = await res.text().catch(() => '');
          throw new Error(
            `LibreTranslate (${res.status}): ${
              errBody || 'Máy chủ công cộng có thể yêu cầu API key hoặc giới hạn tốc độ.'
            }`
          );
        }

        const data = (await res.json()) as { translatedText?: string };
        const translatedJoined = data.translatedText ?? '';
        const parts = translatedJoined.split(/\[\[\[CUE\]\]\]/i);

        if (parts.length === nonEmptyPairs.length) {
          nonEmptyPairs.forEach((item, pIdx) => {
            results[i + item.offset] = sanitizeTranslatedText(
              parts[pIdx].trim(),
              item.t
            );
          });
        } else {
          // Fallback line-by-line within batch to guarantee exact timestamp alignment
          for (const item of nonEmptyPairs) {
            const singleRes = await fetch(endpoint, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                q: item.t,
                source: ctx.sourceLang,
                target: ctx.targetLang,
                format: 'text',
              }),
              signal: ctx.signal,
            });
            if (!singleRes.ok) {
              throw new Error(`LibreTranslate trả về lỗi ${singleRes.status}`);
            }
            const singleData = (await singleRes.json()) as {
              translatedText?: string;
            };
            results[i + item.offset] = sanitizeTranslatedText(
              singleData.translatedText?.trim() ?? item.t,
              item.t
            );
          }
        }
      }

      ctx.onProgress?.(
        Math.min(texts.length, i + slice.length),
        texts.length,
        'Đang dịch theo lô qua LibreTranslate...'
      );
    }

    return results;
  },
};
