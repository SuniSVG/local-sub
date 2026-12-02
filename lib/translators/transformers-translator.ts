import { getLanguageByCode, resolveOpusRoute } from '@/lib/languages';
import { aiWorkerClient } from '@/lib/worker-client';
import type { SubtitleTranslatorProvider } from './types';

export const transformersOpusTranslator: SubtitleTranslatorProvider = {
  id: 'transformers-opus',
  name: 'Transformers.js · OPUS-MT (Nhẹ, Offline)',
  shortLabel: 'OPUS-MT (Offline)',
  description:
    'Dịch trực tiếp trong Web Worker bằng model ONNX theo cặp ngôn ngữ (~60–90MB, tự động bắc cầu qua tiếng Anh nếu cần).',
  modeLabel: 'Offline · Web Worker',
  isOffline: true,
  async isAvailable() {
    return typeof Worker !== 'undefined';
  },
  async translateBatch(texts, ctx) {
    const route = resolveOpusRoute(ctx.sourceLang, ctx.targetLang);
    if (!route) {
      throw new Error(
        `OPUS-MT chưa có model cho cặp ${ctx.sourceLang} → ${ctx.targetLang}. Hãy chọn NLLB-200 (200 ngôn ngữ) hoặc bộ dịch khác.`
      );
    }
    if (route.models.length === 0) return [...texts];

    const srcInfo = getLanguageByCode(ctx.sourceLang);
    const tgtInfo = getLanguageByCode(ctx.targetLang);

    return aiWorkerClient.translate(
      {
        texts,
        modelMode: 'opus',
        srcNllb: srcInfo.nllbCode,
        tgtNllb: tgtInfo.nllbCode,
        opusModels: route.models,
      },
      {
        onModelProgress: (progress, file, loaded, total) => {
          ctx.onModelProgress?.(progress, file, loaded, total);
        },
        onBatchProgress: (_pct, completed, total) => {
          ctx.onProgress?.(
            completed,
            total,
            route.isPivot
              ? 'Đang dịch theo lô qua cầu nối tiếng Anh (OPUS-MT)...'
              : 'Đang dịch theo lô trong trình duyệt (OPUS-MT)...'
          );
        },
      }
    );
  },
};

export const transformersNllbTranslator: SubtitleTranslatorProvider = {
  id: 'transformers-nllb',
  name: 'Transformers.js · NLLB-200 (Đa ngôn ngữ, Offline)',
  shortLabel: 'NLLB-200 (Offline)',
  description:
    'Model đa ngôn ngữ Meta NLLB-200 chạy hoàn toàn trong trình duyệt. Hỗ trợ mọi cặp ngôn ngữ nhưng dung lượng nặng hơn (~600MB).',
  modeLabel: 'Offline · Đa ngôn ngữ',
  isOffline: true,
  async isAvailable() {
    return typeof Worker !== 'undefined';
  },
  async translateBatch(texts, ctx) {
    if (ctx.sourceLang === ctx.targetLang) return [...texts];
    const srcInfo = getLanguageByCode(ctx.sourceLang);
    const tgtInfo = getLanguageByCode(ctx.targetLang);

    return aiWorkerClient.translate(
      {
        texts,
        modelMode: 'nllb',
        srcNllb: srcInfo.nllbCode,
        tgtNllb: tgtInfo.nllbCode,
        opusModels: [],
      },
      {
        onModelProgress: (progress, file, loaded, total) => {
          ctx.onModelProgress?.(progress, file, loaded, total);
        },
        onBatchProgress: (_pct, completed, total) => {
          ctx.onProgress?.(
            completed,
            total,
            'Đang dịch theo lô bằng NLLB-200 trong Web Worker...'
          );
        },
      }
    );
  },
};
