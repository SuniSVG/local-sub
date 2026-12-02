import type { TranslatorProviderId } from '@/types/subtitle';
import type { SubtitleTranslatorProvider } from './types';
import {
  transformersOpusTranslator,
  transformersNllbTranslator,
} from './transformers-translator';
import { chromeBuiltinTranslator } from './chrome-translator';
import { myMemoryTranslator } from './mymemory-translator';
import { libreTranslateProvider } from './libretranslate-translator';

export const noOpTranslator: SubtitleTranslatorProvider = {
  id: 'none',
  name: 'Không dịch (Chỉ giữ phụ đề gốc)',
  shortLabel: 'Không dịch',
  description:
    'Chỉ chạy nhận dạng giọng nói Whisper và xuất phụ đề theo ngôn ngữ gốc.',
  modeLabel: 'Chỉ nhận dạng STT',
  isOffline: true,
  async isAvailable() {
    return true;
  },
  async translateBatch(texts) {
    return [...texts];
  },
};

export const TRANSLATOR_PROVIDERS: SubtitleTranslatorProvider[] = [
  transformersOpusTranslator,
  transformersNllbTranslator,
  chromeBuiltinTranslator,
  myMemoryTranslator,
  libreTranslateProvider,
  noOpTranslator,
];

export function getTranslatorProvider(
  id: TranslatorProviderId
): SubtitleTranslatorProvider {
  return (
    TRANSLATOR_PROVIDERS.find((p) => p.id === id) ?? transformersOpusTranslator
  );
}
