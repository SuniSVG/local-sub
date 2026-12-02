import type {
  BrowserCapabilities,
  ComputeDevice,
  SttAccuracyMode,
  WhisperModelId,
} from '@/types/subtitle';
import type { RawWhisperChunk } from '@/lib/hallucination-filter';

export interface WorkerTranscribeCallbacks {
  onModelProgress?: (
    progress: number,
    file?: string,
    loadedBytes?: number,
    totalBytes?: number
  ) => void;
  onModelReady?: (fromCache?: boolean) => void;
  onWindowProgress?: (
    progress: number,
    currentWindow: number,
    totalWindows: number,
    deviceUsed: 'webgpu' | 'wasm',
    partialChunks?: RawWhisperChunk[]
  ) => void;
}

export interface WorkerTranslateCallbacks {
  onModelProgress?: (
    progress: number,
    file?: string,
    loadedBytes?: number,
    totalBytes?: number
  ) => void;
  onModelReady?: (fromCache?: boolean) => void;
  onBatchProgress?: (
    progress: number,
    completedCues: number,
    totalCues: number
  ) => void;
}

class AiWorkerManager {
  private worker: Worker | null = null;
  private counter = 0;

  private ensureWorker(): Worker {
    if (!this.worker) {
      this.worker = new Worker(
        new URL('../workers/ai.worker.ts', import.meta.url),
        { type: 'module' }
      );
    }
    return this.worker;
  }

  public abort() {
    if (this.worker) {
      this.worker.postMessage({ type: 'abort' });
    }
  }

  public transcribe(
    params: {
      pcm: Float32Array;
      duration: number;
      modelId: WhisperModelId;
      whisperLanguage: string;
      devicePreference: ComputeDevice;
      accuracyMode: SttAccuracyMode;
    },
    callbacks: WorkerTranscribeCallbacks
  ): Promise<{ chunks: RawWhisperChunk[]; deviceUsed: 'webgpu' | 'wasm' }> {
    const worker = this.ensureWorker();
    const requestId = `stt-${++this.counter}-${Date.now()}`;

    return new Promise((resolve, reject) => {
      const handler = (event: MessageEvent) => {
        const msg = event.data;
        if (!msg || msg.requestId !== requestId) return;

        if (msg.type === 'model-progress') {
          callbacks.onModelProgress?.(
            msg.progress ?? 0,
            msg.file,
            msg.loadedBytes,
            msg.totalBytes
          );
        } else if (msg.type === 'model-ready') {
          callbacks.onModelReady?.(msg.fromCache);
        } else if (msg.type === 'stt-progress') {
          callbacks.onWindowProgress?.(
            msg.progress ?? 0,
            msg.currentWindow ?? 1,
            msg.totalWindows ?? 1,
            msg.deviceUsed ?? 'wasm',
            msg.partialChunks
          );
        } else if (msg.type === 'stt-complete') {
          worker.removeEventListener('message', handler);
          worker.removeEventListener('error', errHandler);
          resolve({
            chunks: msg.chunks ?? [],
            deviceUsed: msg.deviceUsed ?? 'wasm',
          });
        } else if (msg.type === 'aborted') {
          worker.removeEventListener('message', handler);
          worker.removeEventListener('error', errHandler);
          reject(new Error('Đã dừng tác vụ nhận dạng giọng nói.'));
        } else if (msg.type === 'error') {
          worker.removeEventListener('message', handler);
          worker.removeEventListener('error', errHandler);
          reject(new Error(msg.message || 'Lỗi trong Web Worker.'));
        }
      };

      const errHandler = (err: ErrorEvent) => {
        worker.removeEventListener('message', handler);
        worker.removeEventListener('error', errHandler);
        reject(new Error(err.message || 'Web Worker gặp sự cố.'));
      };

      worker.addEventListener('message', handler);
      worker.addEventListener('error', errHandler);

      worker.postMessage({
        type: 'transcribe',
        requestId,
        payload: params,
      });
    });
  }

  public translate(
    params: {
      texts: string[];
      modelMode: 'opus' | 'nllb';
      srcNllb: string;
      tgtNllb: string;
      opusModels: string[];
    },
    callbacks: WorkerTranslateCallbacks
  ): Promise<string[]> {
    const worker = this.ensureWorker();
    const requestId = `tr-${++this.counter}-${Date.now()}`;

    return new Promise((resolve, reject) => {
      const handler = (event: MessageEvent) => {
        const msg = event.data;
        if (!msg || msg.requestId !== requestId) return;

        if (msg.type === 'model-progress') {
          callbacks.onModelProgress?.(
            msg.progress ?? 0,
            msg.file,
            msg.loadedBytes,
            msg.totalBytes
          );
        } else if (msg.type === 'model-ready') {
          callbacks.onModelReady?.(msg.fromCache);
        } else if (msg.type === 'translation-progress') {
          callbacks.onBatchProgress?.(
            msg.progress ?? 0,
            msg.completedCues ?? 0,
            msg.totalCues ?? params.texts.length
          );
        } else if (msg.type === 'translation-complete') {
          worker.removeEventListener('message', handler);
          worker.removeEventListener('error', errHandler);
          resolve(msg.translations ?? []);
        } else if (msg.type === 'aborted') {
          worker.removeEventListener('message', handler);
          worker.removeEventListener('error', errHandler);
          reject(new Error('Đã dừng tác vụ dịch phụ đề.'));
        } else if (msg.type === 'error') {
          worker.removeEventListener('message', handler);
          worker.removeEventListener('error', errHandler);
          reject(new Error(msg.message || 'Lỗi khi dịch trong Web Worker.'));
        }
      };

      const errHandler = (err: ErrorEvent) => {
        worker.removeEventListener('message', handler);
        worker.removeEventListener('error', errHandler);
        reject(new Error(err.message || 'Web Worker gặp sự cố.'));
      };

      worker.addEventListener('message', handler);
      worker.addEventListener('error', errHandler);

      worker.postMessage({
        type: 'translate',
        requestId,
        payload: params,
      });
    });
  }
}

export const aiWorkerClient = new AiWorkerManager();

export async function detectBrowserCapabilities(): Promise<BrowserCapabilities> {
  let hasWebGPU = false;
  let hasShaderF16 = false;
  let webGPUAdapterName: string | undefined;
  let maxBufferMB: number | undefined;

  if (typeof navigator !== 'undefined' && 'gpu' in navigator) {
    try {
      const gpu = (
        navigator as Navigator & {
          gpu?: {
            requestAdapter: () => Promise<{
              info?: { description?: string; vendor?: string; architecture?: string };
              features?: { has?: (feat: string) => boolean };
              limits?: { maxBufferSize?: number };
            } | null>;
          };
        }
      ).gpu;
      const adapter = await gpu?.requestAdapter();
      if (adapter) {
        hasWebGPU = true;
        hasShaderF16 = Boolean(adapter.features?.has?.('shader-f16'));
        webGPUAdapterName =
          adapter.info?.description ||
          adapter.info?.vendor ||
          adapter.info?.architecture ||
          'WebGPU GPU';
        if (typeof adapter.limits?.maxBufferSize === 'number') {
          maxBufferMB = Math.round(
            adapter.limits.maxBufferSize / (1024 * 1024)
          );
        }
      }
    } catch {
      hasWebGPU = false;
    }
  }

  let deviceMemoryGB: number | undefined;
  if (typeof navigator !== 'undefined') {
    const dm = (navigator as Navigator & { deviceMemory?: number }).deviceMemory;
    if (typeof dm === 'number' && Number.isFinite(dm)) {
      deviceMemoryGB = dm;
    }
  }

  let hasChromeTranslator = false;
  if (typeof window !== 'undefined') {
    const win = window as unknown as {
      Translator?: { create?: unknown };
      translation?: { createTranslator?: unknown };
    };
    hasChromeTranslator = Boolean(
      win.Translator?.create || win.translation?.createTranslator
    );
  }

  // Browser deviceMemory caps at 8 for privacy; combine with WebGPU maxBufferSize & GPU class
  const adapterLower = (webGPUAdapterName ?? '').toLowerCase();
  const looksLikeHighVramGpu =
    /rtx|radeon rx|apple m|m1|m2|m3|m4|arc|geforce|quadro/.test(adapterLower) ||
    (maxBufferMB ?? 0) >= 2048;

  let recommendedTier: BrowserCapabilities['recommendedTier'] = 'cpu';
  if (hasWebGPU) {
    if ((deviceMemoryGB ?? 8) >= 8 && looksLikeHighVramGpu) {
      recommendedTier = 'high';
    } else {
      recommendedTier = 'medium';
    }
  }

  const recommendedWhisper: BrowserCapabilities['recommendedWhisper'] =
    recommendedTier === 'high'
      ? 'Xenova/whisper-small'
      : 'Xenova/whisper-base';

  const recommendedDeepModel: BrowserCapabilities['recommendedDeepModel'] =
    recommendedTier === 'high'
      ? 'Qwen3-4B-q4f16_1-MLC'
      : 'Qwen3-1.7B-q4f16_1-MLC';

  return {
    hasWebGPU,
    hasShaderF16,
    webGPUAdapterName,
    deviceMemoryGB,
    maxBufferMB,
    hasChromeTranslator,
    chromeTranslatorChecked: true,
    recommendedTier,
    recommendedWhisper,
    recommendedTranslator: 'transformers-nllb',
    recommendedEnableDeepTranslate: hasWebGPU,
    recommendedDeepModel,
  };
}
