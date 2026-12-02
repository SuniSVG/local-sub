export type WhisperModelId =
  | 'Xenova/whisper-tiny'
  | 'Xenova/whisper-base'
  | 'Xenova/whisper-small'
  | 'Xenova/whisper-medium'
  | 'onnx-community/whisper-large-v3-turbo';

export type ComputeDevice = 'auto' | 'webgpu' | 'wasm';

export type SttAccuracyMode = 'fast' | 'balanced' | 'studio';

export type TranslatorProviderId =
  | 'transformers-opus'
  | 'transformers-nllb'
  | 'chrome-builtin'
  | 'mymemory'
  | 'libretranslate'
  | 'none';

export type DeepTranslatorModelId =
  | 'Qwen3-4B-q4f16_1-MLC'
  | 'Qwen3-1.7B-q4f16_1-MLC'
  | 'Qwen3.5-4B-q4f16_1-MLC'
  | 'gemma-2-2b-it-q4f16_1-MLC';

export type HardwareTier = 'high' | 'medium' | 'cpu';

export type SubtitleDisplayMode = 'bilingual' | 'translated' | 'original';

export interface SubtitleCue {
  id: string;
  index: number;
  start: number; // seconds
  end: number; // seconds
  text: string;
  translatedText?: string;
  draftTranslatedText?: string;
  refinedByLlm?: boolean;
  isEdited?: boolean;
  ttsAudioUrl?: string;
  ttsDuration?: number;
}

export interface VideoMediaInfo {
  name: string;
  sizeBytes: number;
  type: string;
  duration: number;
  originalSampleRate?: number;
  originalChannels?: number;
  isAudioOnly: boolean;
}

export interface ModelLoadProgress {
  status: 'idle' | 'loading' | 'ready' | 'error';
  progress: number; // 0-100
  file?: string;
  loadedBytes?: number;
  totalBytes?: number;
  message?: string;
  fromCache?: boolean;
}

export interface SttProgress {
  status: 'idle' | 'extracting' | 'running' | 'done' | 'error';
  progress: number; // 0-100
  currentWindow: number;
  totalWindows: number;
  message?: string;
  deviceUsed?: 'webgpu' | 'wasm';
  filteredHallucinations?: number;
}

export interface TranslationProgress {
  status: 'idle' | 'loading-model' | 'running' | 'done' | 'error';
  progress: number; // 0-100
  completedCues: number;
  totalCues: number;
  message?: string;
  providerId?: TranslatorProviderId;
}

export interface DeepRefineProgress {
  status: 'idle' | 'loading-model' | 'refining' | 'done' | 'error';
  progress: number; // 0-100
  completedCues: number;
  totalCues: number;
  modelId?: DeepTranslatorModelId;
  message?: string;
}

export interface VieNeuVoicePreset {
  id: string;
  name: string;
  label: string;
  gender: 'Nam' | 'Nữ';
  region: 'Bắc' | 'Trung' | 'Nam';
  style: string;
}

export interface VieNeuProgress {
  status: 'idle' | 'loading-model' | 'synthesizing' | 'ready' | 'error';
  progress: number; // 0-100
  completedCues: number;
  totalCues: number;
  message?: string;
}

export interface FfmpegRenderProgress {
  status: 'idle' | 'loading' | 'rendering' | 'done' | 'error';
  progress: number; // 0-100
  message?: string;
  outputUrl?: string;
  outputSizeBytes?: number;
}

export interface BrowserCapabilities {
  hasWebGPU: boolean;
  hasShaderF16?: boolean;
  webGPUAdapterName?: string;
  deviceMemoryGB?: number;
  maxBufferMB?: number;
  hasChromeTranslator: boolean;
  chromeTranslatorChecked: boolean;
  recommendedTier: HardwareTier;
  recommendedWhisper: WhisperModelId;
  recommendedTranslator: TranslatorProviderId;
  recommendedEnableDeepTranslate: boolean;
  recommendedDeepModel: DeepTranslatorModelId;
}

export interface WhisperModelOption {
  id: WhisperModelId;
  label: string;
  sizeLabel: string;
  approxBytes: number;
  note: string;
  recommendWebGPU: boolean;
}

export interface DeepTranslatorModelOption {
  id: DeepTranslatorModelId;
  label: string;
  sizeLabel: string;
  vramLabel: string;
  note: string;
}
