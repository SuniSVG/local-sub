/// <reference lib="webworker" />

import {
  env,
  pipeline,
  type AutomaticSpeechRecognitionPipeline,
  type TranslationPipeline,
  type ProgressInfo,
} from '@huggingface/transformers';
import type {
  ComputeDevice,
  SttAccuracyMode,
  WhisperModelId,
} from '@/types/subtitle';
import type { RawWhisperChunk } from '@/lib/hallucination-filter';
import {
  hasPathologicalRepetition,
  sanitizeTranslatedText,
  splitIntoTranslationClauses,
} from '@/lib/translators/text-cleaner';

env.allowLocalModels = false;
env.useBrowserCache = true;

interface TranscribeRequest {
  type: 'transcribe';
  requestId: string;
  payload: {
    pcm: Float32Array;
    duration: number;
    modelId: WhisperModelId;
    whisperLanguage: string;
    devicePreference: ComputeDevice;
    accuracyMode: SttAccuracyMode;
  };
}

interface TranslateRequest {
  type: 'translate';
  requestId: string;
  payload: {
    texts: string[];
    modelMode: 'opus' | 'nllb';
    srcNllb: string;
    tgtNllb: string;
    opusModels: string[];
  };
}

interface AbortRequest {
  type: 'abort';
}

type WorkerRequest = TranscribeRequest | TranslateRequest | AbortRequest;

let abortRequested = false;

const asrCache = new Map<string, AutomaticSpeechRecognitionPipeline>();
const translationCache = new Map<string, TranslationPipeline>();

async function resolveDevice(
  preference: ComputeDevice
): Promise<'webgpu' | 'wasm'> {
  if (preference === 'wasm') return 'wasm';
  const nav = self.navigator as Navigator & {
    gpu?: { requestAdapter: () => Promise<unknown | null> };
  };
  if (nav?.gpu) {
    try {
      const adapter = await nav.gpu.requestAdapter();
      if (adapter) return 'webgpu';
    } catch {
      // Fallback to WASM if adapter check fails
    }
  }
  if (preference === 'webgpu') {
    throw new Error(
      'Trình duyệt hoặc thiết bị hiện tại không hỗ trợ WebGPU. Hãy chuyển sang chế độ Tự động hoặc CPU (WASM).'
    );
  }
  return 'wasm';
}

function emitModelProgress(
  requestId: string,
  stage: 'stt' | 'translation',
  info: ProgressInfo
) {
  if (info.status === 'progress') {
    self.postMessage({
      type: 'model-progress',
      requestId,
      stage,
      file: info.file,
      progress: Math.round(info.progress ?? 0),
      loadedBytes: info.loaded,
      totalBytes: info.total,
    });
  } else if (info.status === 'initiate' || info.status === 'download') {
    self.postMessage({
      type: 'model-progress',
      requestId,
      stage,
      file: info.file,
      progress: 0,
    });
  } else if (info.status === 'ready') {
    self.postMessage({
      type: 'model-ready',
      requestId,
      stage,
    });
  }
}

async function getAsrPipeline(
  requestId: string,
  modelId: WhisperModelId,
  devicePreference: ComputeDevice
): Promise<{
  pipe: AutomaticSpeechRecognitionPipeline;
  deviceUsed: 'webgpu' | 'wasm';
}> {
  let deviceUsed = await resolveDevice(devicePreference);
  const cacheKey = `${modelId}::${deviceUsed}`;
  const cached = asrCache.get(cacheKey);
  if (cached) {
    self.postMessage({
      type: 'model-ready',
      requestId,
      stage: 'stt',
      fromCache: true,
    });
    return { pipe: cached, deviceUsed };
  }

  const loadWithDevice = async (targetDevice: 'webgpu' | 'wasm') => {
    const dtype =
      targetDevice === 'webgpu'
        ? {
            encoder_model: 'fp32' as const,
            decoder_model_merged: 'q4' as const,
          }
        : ('q8' as const);

    const pipe = (await pipeline('automatic-speech-recognition', modelId, {
      device: targetDevice,
      dtype,
      progress_callback: (info) => emitModelProgress(requestId, 'stt', info),
    })) as AutomaticSpeechRecognitionPipeline;

    return pipe;
  };

  try {
    const pipe = await loadWithDevice(deviceUsed);
    asrCache.set(`${modelId}::${deviceUsed}`, pipe);
    return { pipe, deviceUsed };
  } catch (err) {
    if (devicePreference === 'auto' && deviceUsed === 'webgpu') {
      deviceUsed = 'wasm';
      const fallbackKey = `${modelId}::wasm`;
      const fallbackCached = asrCache.get(fallbackKey);
      if (fallbackCached) {
        return { pipe: fallbackCached, deviceUsed };
      }
      const pipe = await loadWithDevice('wasm');
      asrCache.set(fallbackKey, pipe);
      return { pipe, deviceUsed };
    }
    throw err;
  }
}

async function getTranslationPipeline(
  requestId: string,
  modelId: string
): Promise<TranslationPipeline> {
  const cached = translationCache.get(modelId);
  if (cached) {
    self.postMessage({
      type: 'model-ready',
      requestId,
      stage: 'translation',
      fromCache: true,
    });
    return cached;
  }

  const pipe = (await pipeline('translation', modelId, {
    device: 'wasm',
    dtype: 'q8',
    progress_callback: (info) =>
      emitModelProgress(requestId, 'translation', info),
  })) as TranslationPipeline;

  translationCache.set(modelId, pipe);
  return pipe;
}

async function handleTranscribe(msg: TranscribeRequest) {
  abortRequested = false;
  const { requestId, payload } = msg;
  const {
    pcm,
    duration,
    modelId,
    whisperLanguage,
    devicePreference,
    accuracyMode,
  } = payload;

  try {
    const { pipe, deviceUsed } = await getAsrPipeline(
      requestId,
      modelId,
      devicePreference
    );

    if (abortRequested) {
      self.postMessage({ type: 'aborted', requestId });
      return;
    }

    const SAMPLE_RATE = 16000;
    const totalDuration = duration > 0 ? duration : pcm.length / SAMPLE_RATE;

    const MACRO_WINDOW_S = 180;
    const MACRO_OVERLAP_S = 2;
    const useMacro = totalDuration > 210;

    const windows: Array<{ startSec: number; endSec: number }> = [];
    if (!useMacro) {
      windows.push({ startSec: 0, endSec: totalDuration });
    } else {
      let cursor = 0;
      while (cursor < totalDuration) {
        const end = Math.min(totalDuration, cursor + MACRO_WINDOW_S);
        windows.push({ startSec: cursor, endSec: end });
        if (end >= totalDuration) break;
        cursor = end - MACRO_OVERLAP_S;
      }
    }

    const numBeams =
      accuracyMode === 'studio' ? 4 : accuracyMode === 'balanced' ? 2 : 1;
    const strideS =
      accuracyMode === 'studio' ? 7 : accuracyMode === 'balanced' ? 6 : 5;

    const allChunks: RawWhisperChunk[] = [];

    for (let w = 0; w < windows.length; w++) {
      if (abortRequested) {
        self.postMessage({ type: 'aborted', requestId });
        return;
      }

      const win = windows[w];
      self.postMessage({
        type: 'stt-progress',
        requestId,
        currentWindow: w + 1,
        totalWindows: windows.length,
        progress: Math.round((w / windows.length) * 100),
        deviceUsed,
      });

      const startSample = Math.floor(win.startSec * SAMPLE_RATE);
      const endSample = Math.min(pcm.length, Math.ceil(win.endSec * SAMPLE_RATE));
      const slice = pcm.subarray(startSample, endSample);

      const decodeOptions: Record<string, unknown> = {
        language: whisperLanguage,
        task: 'transcribe',
        chunk_length_s: 30,
        stride_length_s: strideS,
        return_timestamps: true,
        temperature: 0,
        no_repeat_ngram_size: 3,
        repetition_penalty: 1.1,
      };

      if (numBeams > 1) {
        decodeOptions.num_beams = numBeams;
      }

      const result = await pipe(slice, decodeOptions);

      const rawList = Array.isArray(result) ? result : [result];
      const windowChunks: RawWhisperChunk[] = [];

      for (const item of rawList) {
        if (item.chunks && item.chunks.length > 0) {
          for (const c of item.chunks) {
            const t0 =
              typeof c.timestamp?.[0] === 'number'
                ? c.timestamp[0] + win.startSec
                : win.startSec;
            const t1 =
              typeof c.timestamp?.[1] === 'number'
                ? c.timestamp[1] + win.startSec
                : null;
            windowChunks.push({
              timestamp: [t0, t1],
              text: c.text ?? '',
            });
          }
        } else if (item.text?.trim()) {
          windowChunks.push({
            timestamp: [win.startSec, win.endSec],
            text: item.text.trim(),
          });
        }
      }

      allChunks.push(...windowChunks);

      self.postMessage({
        type: 'stt-progress',
        requestId,
        currentWindow: w + 1,
        totalWindows: windows.length,
        progress: Math.round(((w + 1) / windows.length) * 100),
        deviceUsed,
        partialChunks: windowChunks,
      });
    }

    self.postMessage({
      type: 'stt-complete',
      requestId,
      chunks: allChunks,
      deviceUsed,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Lỗi không xác định khi nhận dạng.';
    self.postMessage({
      type: 'error',
      requestId,
      stage: 'stt',
      message,
    });
  }
}

async function translateClauseSafely(
  pipe: TranslationPipeline,
  clause: string,
  extraOptions?: Record<string, unknown>
): Promise<string> {
  const words = clause.split(/\s+/).filter(Boolean).length;
  const maxNewTokens = Math.min(128, Math.max(20, words * 4 + 16));

  const callPipe = pipe as unknown as (
    text: string,
    opts?: Record<string, unknown>
  ) => Promise<
    Array<{ translation_text: string }> | { translation_text: string }
  >;

  const runAttempt = async (opts: Record<string, unknown>): Promise<string> => {
    const res = await callPipe(clause, opts);
    const first = Array.isArray(res) ? res[0] : res;
    return first?.translation_text?.trim() ?? '';
  };

  let raw = await runAttempt({
    ...extraOptions,
    no_repeat_ngram_size: 3,
    repetition_penalty: 1.35,
    num_beams: 2,
    early_stopping: true,
    max_new_tokens: maxNewTokens,
  });

  let cleaned = sanitizeTranslatedText(raw, clause);

  // If the ONNX decoder still entered a repetition loop, retry with stronger penalty
  if (!cleaned || hasPathologicalRepetition(cleaned, clause)) {
    const retryRaw = await runAttempt({
      ...extraOptions,
      no_repeat_ngram_size: 2,
      repetition_penalty: 1.55,
      num_beams: 1,
      max_new_tokens: Math.min(96, Math.max(16, words * 3 + 10)),
    });
    const retryCleaned = sanitizeTranslatedText(retryRaw, clause);
    if (retryCleaned) {
      cleaned = retryCleaned;
    }
  }

  return cleaned || clause;
}

async function translateCueWithClauses(
  pipes: Array<{
    pipe: TranslationPipeline;
    options?: Record<string, unknown>;
    cachePrefix: string;
  }>,
  rawCueText: string,
  memo: Map<string, string>
): Promise<string> {
  const clauses = splitIntoTranslationClauses(rawCueText, 58);
  if (clauses.length === 0) return '';

  const translatedClauses: string[] = [];
  for (const clause of clauses) {
    let current = clause;
    for (const step of pipes) {
      const memoKey = `${step.cachePrefix}::${current.toLowerCase()}`;
      const hit = memo.get(memoKey);
      if (hit !== undefined) {
        current = hit;
      } else {
        const out = await translateClauseSafely(step.pipe, current, step.options);
        memo.set(memoKey, out);
        current = out;
      }
    }
    translatedClauses.push(current);
  }

  return sanitizeTranslatedText(translatedClauses.join(' '), rawCueText);
}

async function handleTranslate(msg: TranslateRequest) {
  abortRequested = false;
  const { requestId, payload } = msg;
  const { texts, modelMode, srcNllb, tgtNllb, opusModels } = payload;

  try {
    const translated: string[] = new Array(texts.length).fill('');
    const memo = new Map<string, string>();
    const pipes: Array<{
      pipe: TranslationPipeline;
      options?: Record<string, unknown>;
      cachePrefix: string;
    }> = [];

    if (modelMode === 'nllb') {
      const pipe = await getTranslationPipeline(
        requestId,
        'Xenova/nllb-200-distilled-600M'
      );
      pipes.push({
        pipe,
        options: { src_lang: srcNllb, tgt_lang: tgtNllb },
        cachePrefix: `nllb:${srcNllb}->${tgtNllb}`,
      });
    } else {
      if (!opusModels || opusModels.length === 0) {
        throw new Error('Không tìm thấy model Opus-MT cho cặp ngôn ngữ này.');
      }

      const leg1Pipe = await getTranslationPipeline(requestId, opusModels[0]);
      pipes.push({ pipe: leg1Pipe, cachePrefix: opusModels[0] });

      if (opusModels.length > 1) {
        const leg2Pipe = await getTranslationPipeline(requestId, opusModels[1]);
        pipes.push({ pipe: leg2Pipe, cachePrefix: opusModels[1] });
      }
    }

    for (let i = 0; i < texts.length; i++) {
      if (abortRequested) {
        self.postMessage({ type: 'aborted', requestId });
        return;
      }

      const cueText = texts[i] ?? '';
      translated[i] = cueText.trim()
        ? await translateCueWithClauses(pipes, cueText, memo)
        : '';

      if (i % 2 === 1 || i === texts.length - 1) {
        self.postMessage({
          type: 'translation-progress',
          requestId,
          completedCues: i + 1,
          totalCues: texts.length,
          progress: Math.round(((i + 1) / Math.max(1, texts.length)) * 100),
        });
        await new Promise((r) => setTimeout(r, 0));
      }
    }

    self.postMessage({
      type: 'translation-complete',
      requestId,
      translations: translated,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Lỗi khi dịch phụ đề trong Worker.';
    self.postMessage({
      type: 'error',
      requestId,
      stage: 'translation',
      message,
    });
  }
}

self.addEventListener('message', (event: MessageEvent<WorkerRequest>) => {
  const data = event.data;
  if (!data) return;
  if (data.type === 'abort') {
    abortRequested = true;
    return;
  }
  if (data.type === 'transcribe') {
    void handleTranscribe(data);
  } else if (data.type === 'translate') {
    void handleTranslate(data);
  }
});
