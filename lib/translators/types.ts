import type { TranslatorProviderId } from '@/types/subtitle';

export interface TranslatorProgressCallback {
  (completed: number, total: number, message?: string): void;
}

export interface TranslatorModelProgressCallback {
  (progress: number, file?: string, loaded?: number, total?: number): void;
}

export interface TranslationExecutionContext {
  sourceLang: string;
  targetLang: string;
  libreTranslateUrl?: string;
  onProgress?: TranslatorProgressCallback;
  onModelProgress?: TranslatorModelProgressCallback;
  signal?: AbortSignal;
}

export interface SubtitleTranslatorProvider {
  id: TranslatorProviderId;
  name: string;
  shortLabel: string;
  description: string;
  modeLabel: string; // e.g., "Offline · Trình duyệt" or "Online · Giới hạn"
  isOffline: boolean;
  isAvailable: () => Promise<boolean>;
  translateBatch: (
    texts: string[],
    ctx: TranslationExecutionContext
  ) => Promise<string[]>;
}
