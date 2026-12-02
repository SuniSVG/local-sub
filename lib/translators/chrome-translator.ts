import type { SubtitleTranslatorProvider } from './types';
import {
  prepareTextForTranslation,
  sanitizeTranslatedText,
} from './text-cleaner';

interface ChromeTranslatorInstance {
  translate: (text: string) => Promise<string>;
  destroy?: () => void;
}

interface ChromeTranslatorGlobal {
  availability?: (opts: {
    sourceLanguage: string;
    targetLanguage: string;
  }) => Promise<'available' | 'downloadable' | 'downloading' | 'unavailable'>;
  create: (opts: {
    sourceLanguage: string;
    targetLanguage: string;
    monitor?: (m: EventTarget) => void;
  }) => Promise<ChromeTranslatorInstance>;
}

interface LegacyTranslationGlobal {
  canTranslate?: (opts: {
    sourceLanguage: string;
    targetLanguage: string;
  }) => Promise<'readily' | 'after-download' | 'no'>;
  createTranslator?: (opts: {
    sourceLanguage: string;
    targetLanguage: string;
  }) => Promise<ChromeTranslatorInstance>;
}

function getChromeTranslatorApi(): {
  modern?: ChromeTranslatorGlobal;
  legacy?: LegacyTranslationGlobal;
} {
  if (typeof window === 'undefined') return {};
  const win = window as unknown as {
    Translator?: ChromeTranslatorGlobal;
    translation?: LegacyTranslationGlobal;
  };
  return {
    modern: win.Translator,
    legacy: win.translation,
  };
}

export const chromeBuiltinTranslator: SubtitleTranslatorProvider = {
  id: 'chrome-builtin',
  name: 'Chrome Translator API (Tích hợp sẵn)',
  shortLabel: 'Chrome Local AI',
  description:
    'Chạy cục bộ bằng mô hình dịch tích hợp sẵn trong trình duyệt Chrome mới, dịch tự nhiên, miễn phí và không cần tải qua Hugging Face.',
  modeLabel: 'Cục bộ · Chỉ Chrome',
  isOffline: true,
  async isAvailable() {
    const { modern, legacy } = getChromeTranslatorApi();
    return Boolean(modern?.create || legacy?.createTranslator);
  },
  async translateBatch(texts, ctx) {
    const { modern, legacy } = getChromeTranslatorApi();
    let instance: ChromeTranslatorInstance | null = null;

    if (modern?.create) {
      if (modern.availability) {
        const status = await modern.availability({
          sourceLanguage: ctx.sourceLang,
          targetLanguage: ctx.targetLang,
        });
        if (status === 'unavailable') {
          throw new Error(
            `Chrome Translator API chưa hỗ trợ cặp ngôn ngữ ${ctx.sourceLang} → ${ctx.targetLang}.`
          );
        }
      }
      instance = await modern.create({
        sourceLanguage: ctx.sourceLang,
        targetLanguage: ctx.targetLang,
        monitor(monitor) {
          monitor.addEventListener('downloadprogress', (e: Event) => {
            const ev = e as ProgressEvent;
            if (ev.total > 0) {
              ctx.onModelProgress?.(
                Math.round((ev.loaded / ev.total) * 100),
                'Chrome On-Device Language Pack',
                ev.loaded,
                ev.total
              );
            }
          });
        },
      });
    } else if (legacy?.createTranslator) {
      instance = await legacy.createTranslator({
        sourceLanguage: ctx.sourceLang,
        targetLanguage: ctx.targetLang,
      });
    }

    if (!instance) {
      throw new Error(
        'Trình duyệt hiện tại chưa bật Chrome Built-in Translator API.'
      );
    }

    try {
      const results: string[] = [];
      const memo = new Map<string, string>();
      const BATCH_SIZE = 6;
      for (let i = 0; i < texts.length; i += BATCH_SIZE) {
        if (ctx.signal?.aborted) {
          throw new Error('Đã hủy quá trình dịch.');
        }
        const batch = texts.slice(i, i + BATCH_SIZE);
        const translatedChunk = await Promise.all(
          batch.map(async (raw) => {
            const clean = prepareTextForTranslation(raw);
            if (!clean) return '';
            const key = clean.toLowerCase();
            const cached = memo.get(key);
            if (cached !== undefined) return cached;
            const out = sanitizeTranslatedText(
              await instance!.translate(clean),
              clean
            );
            memo.set(key, out);
            return out;
          })
        );
        results.push(...translatedChunk);
        ctx.onProgress?.(
          Math.min(texts.length, i + batch.length),
          texts.length,
          'Đang dịch cục bộ bằng Chrome Translator...'
        );
      }
      return results;
    } finally {
      instance.destroy?.();
    }
  },
};
