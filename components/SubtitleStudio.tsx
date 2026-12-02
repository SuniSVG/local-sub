'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { AlertCircle, X } from 'lucide-react';
import type {
  BrowserCapabilities,
  ComputeDevice,
  DeepRefineProgress,
  DeepTranslatorModelId,
  FfmpegRenderProgress,
  HardwareTier,
  ModelLoadProgress,
  SttAccuracyMode,
  SttProgress,
  SubtitleCue,
  SubtitleDisplayMode,
  TranslationProgress,
  TranslatorProviderId,
  VideoMediaInfo,
  VieNeuProgress,
  WhisperModelId,
} from '@/types/subtitle';
import { extractAudioMono16k } from '@/lib/audio-extractor';
import {
  filterAndBuildCues,
  type RawWhisperChunk,
} from '@/lib/hallucination-filter';
import {
  HARDWARE_PROFILE_PRESETS,
  evaluateLanguagePairPolicy,
  getLanguageByCode,
} from '@/lib/languages';
import {
  exportToSRT,
  exportToVTT,
  triggerFileDownload,
} from '@/lib/subtitle-format';
import { getTranslatorProvider } from '@/lib/translators/registry';
import {
  aiWorkerClient,
  detectBrowserCapabilities,
} from '@/lib/worker-client';
import { fetchVoicePresetData } from '@/lib/vieneu/voices';
import { vieNeuWorkerClient } from '@/lib/vieneu/worker-client';
import { webLlmWorkerClient } from '@/lib/webllm/worker-client';
import {
  buildTimelineDubbingWav,
  encodeMonoWav,
  VIENEU_SAMPLE_RATE,
} from '@/lib/vieneu/wav-utils';
import {
  renderVideoWithFFmpeg,
  type RenderAudioMode,
  type RenderFontSize,
  type RenderSubPosition,
} from '@/lib/ffmpeg-renderer';
import StudioHeader from './StudioHeader';
import VideoSubtitlePlayer from './VideoSubtitlePlayer';
import PipelineProgressPanel from './PipelineProgressPanel';
import PipelineConfigPanel from './PipelineConfigPanel';
import SubtitleEditorPanel from './SubtitleEditorPanel';
import RenderDubbingPanel from './RenderDubbingPanel';
import ArchitectureSection from './ArchitectureSection';

const INITIAL_MODEL_PROGRESS: ModelLoadProgress = {
  status: 'idle',
  progress: 0,
};

const INITIAL_STT_PROGRESS: SttProgress = {
  status: 'idle',
  progress: 0,
  currentWindow: 0,
  totalWindows: 0,
};

const INITIAL_TRANSLATION_PROGRESS: TranslationProgress = {
  status: 'idle',
  progress: 0,
  completedCues: 0,
  totalCues: 0,
};

const INITIAL_DEEP_REFINE_PROGRESS: DeepRefineProgress = {
  status: 'idle',
  progress: 0,
  completedCues: 0,
  totalCues: 0,
};

const INITIAL_VIENEU_PROGRESS: VieNeuProgress = {
  status: 'idle',
  progress: 0,
  completedCues: 0,
  totalCues: 0,
};

const INITIAL_FFMPEG_PROGRESS: FfmpegRenderProgress = {
  status: 'idle',
  progress: 0,
};

export default function SubtitleStudio() {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const currentFileRef = useRef<File | null>(null);
  const extractedPcmRef = useRef<{
    pcm: Float32Array;
    duration: number;
  } | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const dubbedWavBytesRef = useRef<Uint8Array | null>(null);
  const vieNeuAbortRef = useRef<boolean>(false);
  const currentTimeRef = useRef<number>(0);
  const cuesRef = useRef<SubtitleCue[]>([]);
  const userCustomizedConfigRef = useRef<boolean>(false);

  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [mediaInfo, setMediaInfo] = useState<VideoMediaInfo | null>(null);
  const [activeCueId, setActiveCueId] = useState<string | null>(null);

  const [sourceLang, setSourceLang] = useState<string>('en');
  const [targetLang, setTargetLang] = useState<string>('vi');
  const [whisperModel, setWhisperModel] = useState<WhisperModelId>(
    'Xenova/whisper-base'
  );
  const [accuracyMode, setAccuracyMode] =
    useState<SttAccuracyMode>('balanced');
  const [computeDevice, setComputeDevice] = useState<ComputeDevice>('auto');
  const [translatorId, setTranslatorId] =
    useState<TranslatorProviderId>('transformers-nllb');
  const [enableDeepTranslate, setEnableDeepTranslate] =
    useState<boolean>(false);
  const [deepModelId, setDeepModelId] = useState<DeepTranslatorModelId>(
    'Qwen3-4B-q4f16_1-MLC'
  );
  const [libreTranslateUrl, setLibreTranslateUrl] = useState<string>(
    'https://libretranslate.com/translate'
  );
  const [displayMode, setDisplayMode] =
    useState<SubtitleDisplayMode>('bilingual');

  const [capabilities, setCapabilities] = useState<BrowserCapabilities>({
    hasWebGPU: false,
    hasChromeTranslator: false,
    chromeTranslatorChecked: false,
    recommendedTier: 'cpu',
    recommendedWhisper: 'Xenova/whisper-base',
    recommendedTranslator: 'transformers-nllb',
    recommendedEnableDeepTranslate: false,
    recommendedDeepModel: 'Qwen3-1.7B-q4f16_1-MLC',
  });

  const [cues, setCues] = useState<SubtitleCue[]>([]);
  const [filteredHallucinationsCount, setFilteredHallucinationsCount] =
    useState<number>(0);
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [modelProgress, setModelProgress] = useState<ModelLoadProgress>(
    INITIAL_MODEL_PROGRESS
  );
  const [sttProgress, setSttProgress] =
    useState<SttProgress>(INITIAL_STT_PROGRESS);
  const [translationProgress, setTranslationProgress] =
    useState<TranslationProgress>(INITIAL_TRANSLATION_PROGRESS);
  const [deepRefineProgress, setDeepRefineProgress] =
    useState<DeepRefineProgress>(INITIAL_DEEP_REFINE_PROGRESS);

  // VieNeu-TTS v3 Turbo states
  const [selectedVoiceId, setSelectedVoiceId] =
    useState<string>('minh_quan_pro');
  const [vieNeuTextSource, setVieNeuTextSource] = useState<
    'translated' | 'original'
  >('translated');
  const [vieNeuProgress, setVieNeuProgress] = useState<VieNeuProgress>(
    INITIAL_VIENEU_PROGRESS
  );
  const [dubbedWavUrl, setDubbedWavUrl] = useState<string | null>(null);

  // FFmpeg.wasm Render states
  const [burnSubtitles, setBurnSubtitles] = useState<boolean>(true);
  const [renderFontSize, setRenderFontSize] = useState<RenderFontSize>('md');
  const [renderPosition, setRenderPosition] =
    useState<RenderSubPosition>('bottom');
  const [renderAudioMode, setRenderAudioMode] =
    useState<RenderAudioMode>('original');
  const [ffmpegProgress, setFfmpegProgress] = useState<FfmpegRenderProgress>(
    INITIAL_FFMPEG_PROGRESS
  );

  const langPairRef = useRef<{ source: string; target: string }>({
    source: sourceLang,
    target: targetLang,
  });

  useEffect(() => {
    langPairRef.current = { source: sourceLang, target: targetLang };
  }, [sourceLang, targetLang]);

  useEffect(() => {
    void detectBrowserCapabilities().then((caps) => {
      setCapabilities(caps);
      if (!userCustomizedConfigRef.current) {
        setWhisperModel(caps.recommendedWhisper);
        setTranslatorId(caps.recommendedTranslator);
        setDeepModelId(caps.recommendedDeepModel);
        const policy = evaluateLanguagePairPolicy(
          langPairRef.current.source,
          langPairRef.current.target
        );
        setEnableDeepTranslate(
          caps.recommendedEnableDeepTranslate && !policy.isRarePair
        );
      }
    });
  }, []);

  useEffect(() => {
    return () => {
      if (videoUrl) {
        URL.revokeObjectURL(videoUrl);
      }
    };
  }, [videoUrl]);

  useEffect(() => {
    return () => {
      if (dubbedWavUrl) {
        URL.revokeObjectURL(dubbedWavUrl);
      }
    };
  }, [dubbedWavUrl]);

  useEffect(() => {
    const outUrl = ffmpegProgress.outputUrl;
    return () => {
      if (outUrl) {
        URL.revokeObjectURL(outUrl);
      }
    };
  }, [ffmpegProgress.outputUrl]);

  useEffect(() => {
    cuesRef.current = cues;
  }, [cues]);

  const activeCue = useMemo(() => {
    if (!activeCueId) return null;
    return cues.find((c) => c.id === activeCueId) ?? null;
  }, [activeCueId, cues]);

  const handleTimeUpdate = useCallback((time: number) => {
    currentTimeRef.current = time;
    const matched = cuesRef.current.find(
      (c) => time >= c.start && time <= c.end
    );
    const nextId = matched?.id ?? null;
    setActiveCueId((prev) => (prev === nextId ? prev : nextId));
  }, []);

  const handleTriggerUpload = useCallback(() => {
    fileInputRef.current?.click();
  }, []);

  const handleFileSelected = useCallback(
    (file: File) => {
      if (isProcessing) return;
      setErrorMessage(null);

      if (videoUrl) {
        URL.revokeObjectURL(videoUrl);
      }
      if (dubbedWavUrl) {
        URL.revokeObjectURL(dubbedWavUrl);
      }
      if (ffmpegProgress.outputUrl) {
        URL.revokeObjectURL(ffmpegProgress.outputUrl);
      }
      cuesRef.current.forEach((c) => {
        if (c.ttsAudioUrl) URL.revokeObjectURL(c.ttsAudioUrl);
      });

      const objectUrl = URL.createObjectURL(file);
      currentFileRef.current = file;
      extractedPcmRef.current = null;
      dubbedWavBytesRef.current = null;
      currentTimeRef.current = 0;
      setVideoUrl(objectUrl);
      setCues([]);
      setFilteredHallucinationsCount(0);
      setActiveCueId(null);
      setModelProgress(INITIAL_MODEL_PROGRESS);
      setSttProgress(INITIAL_STT_PROGRESS);
      setTranslationProgress(INITIAL_TRANSLATION_PROGRESS);
      setDeepRefineProgress(INITIAL_DEEP_REFINE_PROGRESS);
      setVieNeuProgress(INITIAL_VIENEU_PROGRESS);
      setDubbedWavUrl(null);
      setFfmpegProgress(INITIAL_FFMPEG_PROGRESS);
      setRenderAudioMode('original');

      const isAudioOnly = file.type.startsWith('audio/');
      setMediaInfo({
        name: file.name,
        sizeBytes: file.size,
        type: file.type || 'video/mp4',
        duration: 0,
        isAudioOnly,
      });

      // Read media duration from temporary element
      const probe = document.createElement(isAudioOnly ? 'audio' : 'video');
      probe.preload = 'metadata';
      probe.src = objectUrl;
      probe.onloadedmetadata = () => {
        if (Number.isFinite(probe.duration) && probe.duration > 0) {
          setMediaInfo((prev) =>
            prev ? { ...prev, duration: probe.duration } : prev
          );
        }
      };
    },
    [dubbedWavUrl, ffmpegProgress.outputUrl, isProcessing, videoUrl]
  );

  const runDeepRefineStep = useCallback(
    async (draftCues: SubtitleCue[], signal?: AbortSignal) => {
      if (
        !enableDeepTranslate ||
        !capabilities.hasWebGPU ||
        translatorId === 'none' ||
        sourceLang === targetLang ||
        draftCues.length === 0
      ) {
        setDeepRefineProgress(INITIAL_DEEP_REFINE_PROGRESS);
        return draftCues;
      }

      const sourceMeta = getLanguageByCode(sourceLang);
      const targetMeta = getLanguageByCode(targetLang);

      setDeepRefineProgress({
        status: 'loading-model',
        progress: 2,
        completedCues: 0,
        totalCues: draftCues.length,
        modelId: deepModelId,
        message: `Đang nạp ${deepModelId} lên WebGPU...`,
      });

      const workingCues = draftCues.map((c) => ({
        ...c,
        draftTranslatedText: c.draftTranslatedText ?? c.translatedText ?? c.text,
      }));

      try {
        const refinedAll = await webLlmWorkerClient.refineSubtitles({
          cues: workingCues,
          sourceLangName: sourceMeta.nameVi,
          targetLangName: targetMeta.nameVi,
          modelId: deepModelId,
          hasShaderF16: capabilities.hasShaderF16,
          signal,
          onModelProgress: (pct, msg) => {
            setDeepRefineProgress({
              status: 'loading-model',
              progress: pct,
              completedCues: 0,
              totalCues: workingCues.length,
              modelId: deepModelId,
              message: msg,
            });
          },
          onBatchRefined: (
            startIndex,
            refinedTexts,
            completedCount,
            totalCount
          ) => {
            for (let j = 0; j < refinedTexts.length; j++) {
              const targetIdx = startIndex + j;
              if (workingCues[targetIdx]) {
                workingCues[targetIdx] = {
                  ...workingCues[targetIdx],
                  translatedText: refinedTexts[j],
                  refinedByLlm: true,
                };
              }
            }
            const idPatchMap = new Map<string, string>();
            for (let j = 0; j < refinedTexts.length; j++) {
              const cue = workingCues[startIndex + j];
              if (cue) {
                idPatchMap.set(cue.id, refinedTexts[j]);
              }
            }
            setCues((prev) =>
              prev.map((c) => {
                const refined = idPatchMap.get(c.id);
                return refined !== undefined
                  ? {
                      ...c,
                      draftTranslatedText:
                        c.draftTranslatedText ?? c.translatedText ?? c.text,
                      translatedText: refined,
                      refinedByLlm: true,
                    }
                  : c;
              })
            );
            setDeepRefineProgress({
              status: 'refining',
              progress: Math.round(
                (completedCount / Math.max(1, totalCount)) * 100
              ),
              completedCues: completedCount,
              totalCues: totalCount,
              modelId: deepModelId,
              message: `Hiệu đính ngữ cảnh ${completedCount}/${totalCount} câu`,
            });
          },
        });

        const finalCues = workingCues.map((c, idx) => ({
          ...c,
          translatedText: refinedAll[idx] ?? c.translatedText,
          refinedByLlm: true,
        }));

        setDeepRefineProgress({
          status: 'done',
          progress: 100,
          completedCues: finalCues.length,
          totalCues: finalCues.length,
          modelId: deepModelId,
          message: `Đã hiệu đính ${finalCues.length} câu (${deepModelId})`,
        });

        return finalCues;
      } catch (err) {
        if (signal?.aborted) {
          throw err;
        }
        const msg =
          err instanceof Error
            ? err.message
            : 'Lỗi hiệu đính WebLLM (đang giữ bản nháp Tầng 1).';
        setDeepRefineProgress({
          status: 'error',
          progress: 0,
          completedCues: 0,
          totalCues: workingCues.length,
          modelId: deepModelId,
          message: msg,
        });
        setErrorMessage(
          `${msg} Bản nháp Tầng 1 vẫn được giữ nguyên để bạn sử dụng.`
        );
        return workingCues;
      }
    },
    [
      capabilities.hasShaderF16,
      capabilities.hasWebGPU,
      deepModelId,
      enableDeepTranslate,
      sourceLang,
      targetLang,
      translatorId,
    ]
  );

  const runTranslationStep = useCallback(
    async (inputCues: SubtitleCue[], signal?: AbortSignal) => {
      setDeepRefineProgress(INITIAL_DEEP_REFINE_PROGRESS);

      if (translatorId === 'none' || sourceLang === targetLang) {
        setTranslationProgress({
          status: 'done',
          progress: 100,
          completedCues: inputCues.length,
          totalCues: inputCues.length,
          message:
            translatorId === 'none'
              ? 'Bỏ qua dịch (chỉ giữ phụ đề gốc)'
              : 'Ngôn ngữ nguồn và đích giống nhau',
          providerId: translatorId,
        });
        return inputCues;
      }

      const provider = getTranslatorProvider(translatorId);
      const texts = inputCues.map((c) => c.text);

      setTranslationProgress({
        status: 'loading-model',
        progress: 5,
        completedCues: 0,
        totalCues: inputCues.length,
        message: `Đang chuẩn bị bộ dịch ${provider.shortLabel}...`,
        providerId: translatorId,
      });

      const translatedTexts = await provider.translateBatch(texts, {
        sourceLang,
        targetLang,
        libreTranslateUrl,
        signal,
        onModelProgress: (pct, file, loaded, total) => {
          setModelProgress({
            status: 'loading',
            progress: pct,
            file,
            loadedBytes: loaded,
            totalBytes: total,
            message: `Tải model dịch (${pct}%)...`,
          });
        },
        onProgress: (completed, total, message) => {
          setModelProgress((prev) =>
            prev.status === 'loading'
              ? {
                  ...prev,
                  status: 'ready',
                  progress: 100,
                  message: 'Model dịch đã sẵn sàng',
                }
              : prev
          );
          setTranslationProgress({
            status: 'running',
            progress: Math.round((completed / Math.max(1, total)) * 100),
            completedCues: completed,
            totalCues: total,
            message: message ?? `Đã dịch ${completed}/${total} câu`,
            providerId: translatorId,
          });
        },
      });

      const merged: SubtitleCue[] = inputCues.map((cue, idx) => {
        const draft = translatedTexts[idx] ?? cue.text;
        return {
          ...cue,
          translatedText: draft,
          draftTranslatedText: draft,
          refinedByLlm: false,
        };
      });

      setCues(merged);
      setTranslationProgress({
        status: 'done',
        progress: 100,
        completedCues: merged.length,
        totalCues: merged.length,
        message: `Hoàn tất bản nháp ${merged.length} câu (${provider.shortLabel})`,
        providerId: translatorId,
      });

      // Tier 2: Lazy WebLLM context proofreading when enabled & WebGPU available
      if (enableDeepTranslate && capabilities.hasWebGPU) {
        return await runDeepRefineStep(merged, signal);
      }

      return merged;
    },
    [
      capabilities.hasWebGPU,
      enableDeepTranslate,
      libreTranslateUrl,
      runDeepRefineStep,
      sourceLang,
      targetLang,
      translatorId,
    ]
  );

  const handleRunPipeline = useCallback(async () => {
    const file = currentFileRef.current;
    if (!file || isProcessing) return;

    setErrorMessage(null);
    setIsProcessing(true);
    setCues([]);
    setFilteredHallucinationsCount(0);

    const controller = new AbortController();
    abortControllerRef.current = controller;

    try {
      // Step 2: Extract audio mono 16kHz
      setSttProgress({
        status: 'extracting',
        progress: 10,
        currentWindow: 0,
        totalWindows: 0,
        message: 'Đang tách âm thanh Mono 16kHz...',
      });
      setModelProgress({
        status: 'idle',
        progress: 0,
        message: 'Đang chờ tách âm thanh...',
      });
      setTranslationProgress(INITIAL_TRANSLATION_PROGRESS);
      setDeepRefineProgress(INITIAL_DEEP_REFINE_PROGRESS);

      let pcmData = extractedPcmRef.current;
      if (!pcmData) {
        const extracted = await extractAudioMono16k(file, (pct, msg) => {
          setSttProgress({
            status: 'extracting',
            progress: Math.round(pct * 0.2),
            currentWindow: 0,
            totalWindows: 0,
            message: msg,
          });
        });
        pcmData = { pcm: extracted.pcm, duration: extracted.duration };
        extractedPcmRef.current = pcmData;
        setMediaInfo((prev) =>
          prev
            ? {
                ...prev,
                duration: extracted.duration,
                originalSampleRate: extracted.originalSampleRate,
                originalChannels: extracted.originalChannels,
              }
            : prev
        );
      }

      if (controller.signal.aborted) {
        throw new Error('Đã dừng tác vụ xử lý.');
      }

      // Step 3: Whisper STT inside Web Worker
      const langMeta = getLanguageByCode(sourceLang);
      const accumulatedChunks: RawWhisperChunk[] = [];

      setModelProgress({
        status: 'loading',
        progress: 5,
        message: `Đang khởi tạo ${whisperModel.replace('Xenova/', '')}...`,
      });

      const { chunks, deviceUsed } = await aiWorkerClient.transcribe(
        {
          pcm: pcmData.pcm,
          duration: pcmData.duration,
          modelId: whisperModel,
          whisperLanguage: langMeta.whisperLang,
          devicePreference: computeDevice,
          accuracyMode,
        },
        {
          onModelProgress: (pct, fileName, loadedBytes, totalBytes) => {
            setModelProgress({
              status: 'loading',
              progress: pct,
              file: fileName,
              loadedBytes,
              totalBytes,
            });
          },
          onModelReady: (fromCache) => {
            setModelProgress({
              status: 'ready',
              progress: 100,
              fromCache,
              message: fromCache
                ? 'Đã nạp model từ cache trình duyệt'
                : 'Tải & lưu cache model hoàn tất',
            });
          },
          onWindowProgress: (
            pct,
            currentWindow,
            totalWindows,
            device,
            partialChunks
          ) => {
            if (partialChunks && partialChunks.length > 0) {
              accumulatedChunks.push(...partialChunks);
              const partialFiltered = filterAndBuildCues(
                accumulatedChunks,
                pcmData!.duration,
                accuracyMode
              );
              setCues(partialFiltered.cues);
              setFilteredHallucinationsCount(partialFiltered.removedCount);
            }
            setSttProgress({
              status: 'running',
              progress: Math.max(20, Math.round(20 + pct * 0.8)),
              currentWindow,
              totalWindows,
              deviceUsed: device,
              message: `Cửa sổ ${currentWindow}/${totalWindows} · ${
                device === 'webgpu' ? 'WebGPU' : 'WASM CPU'
              }`,
            });
          },
        }
      );

      // Final hallucination filtering & studio re-segmentation
      const cleaned = filterAndBuildCues(
        chunks,
        pcmData.duration,
        accuracyMode
      );
      setCues(cleaned.cues);
      setFilteredHallucinationsCount(cleaned.removedCount);

      setSttProgress({
        status: 'done',
        progress: 100,
        currentWindow: 1,
        totalWindows: 1,
        deviceUsed,
        filteredHallucinations: cleaned.removedCount,
        message: `Nhận dạng xong ${cleaned.cues.length} câu (${
          deviceUsed === 'webgpu' ? 'WebGPU' : 'WASM'
        })`,
      });

      if (cleaned.cues.length === 0) {
        setErrorMessage(
          'Không phát hiện được lời thoại rõ ràng trong video này hoặc toàn bộ đoạn âm thanh bị lọc nhiễu im lặng.'
        );
        return;
      }

      // Step 4: Batch translation
      await runTranslationStep(cleaned.cues, controller.signal);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Đã xảy ra lỗi khi xử lý video.';
      setErrorMessage(msg);
      setSttProgress((prev) =>
        prev.status === 'extracting' || prev.status === 'running'
          ? { ...prev, status: 'error', message: msg }
          : prev
      );
      setTranslationProgress((prev) =>
        prev.status === 'loading-model' || prev.status === 'running'
          ? { ...prev, status: 'error', message: msg }
          : prev
      );
    } finally {
      setIsProcessing(false);
      abortControllerRef.current = null;
    }
  }, [
    accuracyMode,
    computeDevice,
    isProcessing,
    runTranslationStep,
    sourceLang,
    whisperModel,
  ]);

  const handleRetranslateOnly = useCallback(async () => {
    if (cues.length === 0 || isProcessing) return;
    setErrorMessage(null);
    setIsProcessing(true);
    const controller = new AbortController();
    abortControllerRef.current = controller;

    try {
      await runTranslationStep(cues, controller.signal);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Lỗi khi dịch lại phụ đề.';
      setErrorMessage(msg);
      setTranslationProgress((prev) => ({
        ...prev,
        status: 'error',
        message: msg,
      }));
    } finally {
      setIsProcessing(false);
      abortControllerRef.current = null;
    }
  }, [cues, isProcessing, runTranslationStep]);

  const handleRefineOnlyWithWebLlm = useCallback(async () => {
    if (cues.length === 0 || isProcessing) return;
    setErrorMessage(null);
    setIsProcessing(true);
    const controller = new AbortController();
    abortControllerRef.current = controller;

    try {
      await runDeepRefineStep(cues, controller.signal);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Lỗi khi hiệu đính bằng WebLLM.';
      setErrorMessage(msg);
      setDeepRefineProgress((prev) => ({
        ...prev,
        status: 'error',
        message: msg,
      }));
    } finally {
      setIsProcessing(false);
      abortControllerRef.current = null;
    }
  }, [cues, isProcessing, runDeepRefineStep]);

  const handleAbort = useCallback(() => {
    abortControllerRef.current?.abort();
    aiWorkerClient.abort();
    webLlmWorkerClient.abort();
    setIsProcessing(false);
  }, []);

  const handleSeekTo = useCallback((seconds: number) => {
    const el = videoRef.current;
    if (!el) return;
    el.currentTime = Math.max(0, seconds);
    void el.play().catch(() => undefined);
  }, []);

  const handleUpdateCue = useCallback(
    (id: string, patch: Partial<SubtitleCue>) => {
      setCues((prev) =>
        prev.map((c) => (c.id === id ? { ...c, ...patch } : c))
      );
    },
    []
  );

  const handleDeleteCue = useCallback((id: string) => {
    setCues((prev) =>
      prev
        .filter((c) => c.id !== id)
        .map((c, idx) => ({ ...c, index: idx + 1 }))
    );
  }, []);

  const handleAddCue = useCallback(() => {
    setCues((prev) => {
      const last = prev[prev.length - 1];
      const start = last
        ? Number((last.end + 0.1).toFixed(2))
        : Number(currentTimeRef.current.toFixed(2));
      const end = Number((start + 2.5).toFixed(2));
      const nextIndex = prev.length + 1;
      return [
        ...prev,
        {
          id: `cue-manual-${Date.now()}`,
          index: nextIndex,
          start,
          end,
          text: 'Nội dung phụ đề mới',
          translatedText: translatorId !== 'none' ? '' : undefined,
          isEdited: true,
        },
      ];
    });
  }, [translatorId]);

  const handleRetranslateCue = useCallback(
    async (id: string) => {
      const target = cuesRef.current.find((c) => c.id === id);
      if (!target || translatorId === 'none') return;
      try {
        setErrorMessage(null);
        const provider = getTranslatorProvider(translatorId);
        const [translated] = await provider.translateBatch([target.text], {
          sourceLang,
          targetLang,
          libreTranslateUrl,
        });
        handleUpdateCue(id, {
          translatedText: translated ?? target.text,
          isEdited: true,
        });
      } catch (err) {
        setErrorMessage(
          err instanceof Error ? err.message : 'Không thể dịch lại câu này.'
        );
      }
    },
    [handleUpdateCue, libreTranslateUrl, sourceLang, targetLang, translatorId]
  );

  const baseFileName = useMemo(() => {
    const raw = mediaInfo?.name ?? 'subtitles';
    return raw.replace(/\.[^/.]+$/, '');
  }, [mediaInfo?.name]);

  const handleExportSrt = useCallback(() => {
    if (cues.length === 0) return;
    const content = exportToSRT(cues, displayMode);
    triggerFileDownload(content, `${baseFileName}.srt`, 'text/plain');
  }, [baseFileName, cues, displayMode]);

  const handleExportVtt = useCallback(() => {
    if (cues.length === 0) return;
    const content = exportToVTT(cues, displayMode);
    triggerFileDownload(content, `${baseFileName}.vtt`, 'text/vtt');
  }, [baseFileName, cues, displayMode]);

  const handleCopyAll = useCallback(async () => {
    if (cues.length === 0) return;
    const content = exportToSRT(cues, displayMode);
    await navigator.clipboard.writeText(content);
  }, [cues, displayMode]);

  const handleSourceLangChange = useCallback(
    (code: string) => {
      userCustomizedConfigRef.current = true;
      setSourceLang(code);
      if (evaluateLanguagePairPolicy(code, targetLang).isRarePair) {
        setEnableDeepTranslate(false);
      }
    },
    [targetLang]
  );

  const handleTargetLangChange = useCallback(
    (code: string) => {
      userCustomizedConfigRef.current = true;
      setTargetLang(code);
      if (evaluateLanguagePairPolicy(sourceLang, code).isRarePair) {
        setEnableDeepTranslate(false);
      }
    },
    [sourceLang]
  );

  const handleSwapLanguages = useCallback(() => {
    userCustomizedConfigRef.current = true;
    setSourceLang(targetLang);
    setTargetLang(sourceLang);
  }, [sourceLang, targetLang]);

  const handleWhisperModelChange = useCallback((id: WhisperModelId) => {
    userCustomizedConfigRef.current = true;
    setWhisperModel(id);
  }, []);

  const handleTranslatorChange = useCallback((id: TranslatorProviderId) => {
    userCustomizedConfigRef.current = true;
    setTranslatorId(id);
  }, []);

  const handleEnableDeepTranslateChange = useCallback((val: boolean) => {
    userCustomizedConfigRef.current = true;
    setEnableDeepTranslate(val);
  }, []);

  const handleDeepModelChange = useCallback((id: DeepTranslatorModelId) => {
    userCustomizedConfigRef.current = true;
    setDeepModelId(id);
  }, []);

  const handleApplyHardwarePreset = useCallback(
    (tier: HardwareTier) => {
      userCustomizedConfigRef.current = true;
      const preset = HARDWARE_PROFILE_PRESETS[tier];
      setWhisperModel(preset.whisperModel);
      setTranslatorId('transformers-nllb');
      setDeepModelId(preset.deepModel);
      setComputeDevice(tier === 'cpu' ? 'wasm' : 'auto');
      const policy = evaluateLanguagePairPolicy(sourceLang, targetLang);
      setEnableDeepTranslate(preset.enableDeepTranslate && !policy.isRarePair);
    },
    [sourceLang, targetLang]
  );

  const handleSpeakCueVieNeu = useCallback(
    async (id: string) => {
      const target = cuesRef.current.find((c) => c.id === id);
      if (!target) return;
      const textToRead =
        vieNeuTextSource === 'translated' && target.translatedText?.trim()
          ? target.translatedText.trim()
          : target.text.trim();
      if (!textToRead) return;

      try {
        setErrorMessage(null);
        const voiceData = await fetchVoicePresetData(selectedVoiceId);
        const pcm = await vieNeuWorkerClient.synthesize(
          {
            text: textToRead,
            refCodes: voiceData.refCodes,
            numRefFrames: voiceData.numRefFrames,
            speakerEmb: voiceData.speakerEmb,
          },
          {
            onProgress: (pct, msg) => {
              setVieNeuProgress({
                status: 'loading-model',
                progress: pct,
                completedCues: 0,
                totalCues: 1,
                message: msg,
              });
            },
          }
        );

        const wavBytes = encodeMonoWav(pcm, VIENEU_SAMPLE_RATE);
        const blob = new Blob([wavBytes.slice().buffer], { type: 'audio/wav' });
        const url = URL.createObjectURL(blob);

        if (target.ttsAudioUrl) {
          URL.revokeObjectURL(target.ttsAudioUrl);
        }

        handleUpdateCue(id, {
          ttsAudioUrl: url,
          ttsDuration: Number((pcm.length / VIENEU_SAMPLE_RATE).toFixed(2)),
        });

        setVieNeuProgress((prev) =>
          prev.status === 'loading-model'
            ? {
                ...prev,
                status: 'ready',
                progress: 100,
                completedCues: 1,
                totalCues: 1,
                message: 'Đã đọc thử bằng VieNeu-TTS v3 Turbo',
              }
            : prev
        );

        const audio = new Audio(url);
        void audio.play().catch(() => undefined);
      } catch (err) {
        const msg =
          err instanceof Error
            ? err.message
            : 'Lỗi khi đọc thử bằng VieNeu-TTS.';
        setErrorMessage(msg);
        setVieNeuProgress({
          status: 'error',
          progress: 0,
          completedCues: 0,
          totalCues: 1,
          message: msg,
        });
      }
    },
    [handleUpdateCue, selectedVoiceId, vieNeuTextSource]
  );

  const handleSynthesizeAllVieNeu = useCallback(async () => {
    if (cues.length === 0) return;
    setErrorMessage(null);
    vieNeuAbortRef.current = false;

    if (dubbedWavUrl) {
      URL.revokeObjectURL(dubbedWavUrl);
      setDubbedWavUrl(null);
    }
    dubbedWavBytesRef.current = null;

    try {
      setVieNeuProgress({
        status: 'loading-model',
        progress: 3,
        completedCues: 0,
        totalCues: cues.length,
        message: 'Đang nạp dữ liệu giọng đọc & model VieNeu-TTS v3 Turbo...',
      });

      const voiceData = await fetchVoicePresetData(selectedVoiceId);
      await vieNeuWorkerClient.init({
        onProgress: (pct, msg) => {
          setVieNeuProgress({
            status: 'loading-model',
            progress: pct,
            completedCues: 0,
            totalCues: cues.length,
            message: msg,
          });
        },
      });

      const segments: Array<{ start: number; end: number; pcm: Float32Array }> =
        [];

      for (let i = 0; i < cues.length; i++) {
        if (vieNeuAbortRef.current) {
          setVieNeuProgress(INITIAL_VIENEU_PROGRESS);
          return;
        }
        const cue = cues[i];
        const textToRead =
          vieNeuTextSource === 'translated' && cue.translatedText?.trim()
            ? cue.translatedText.trim()
            : cue.text.trim();

        setVieNeuProgress({
          status: 'synthesizing',
          progress: Math.max(5, Math.round((i / cues.length) * 100)),
          completedCues: i,
          totalCues: cues.length,
          message: `Đang tổng hợp câu ${i + 1}/${cues.length} bằng VieNeu-TTS...`,
        });

        if (!textToRead) {
          segments.push({
            start: cue.start,
            end: cue.end,
            pcm: new Float32Array(0),
          });
          continue;
        }

        const pcm = await vieNeuWorkerClient.synthesize({
          text: textToRead,
          refCodes: voiceData.refCodes,
          numRefFrames: voiceData.numRefFrames,
          speakerEmb: voiceData.speakerEmb,
        });

        segments.push({ start: cue.start, end: cue.end, pcm });
      }

      if (vieNeuAbortRef.current) {
        setVieNeuProgress(INITIAL_VIENEU_PROGRESS);
        return;
      }

      const wavBytes = buildTimelineDubbingWav(
        segments,
        mediaInfo?.duration ?? 0
      );
      dubbedWavBytesRef.current = wavBytes;

      const wavBlob = new Blob([wavBytes.slice().buffer], {
        type: 'audio/wav',
      });
      const url = URL.createObjectURL(wavBlob);
      setDubbedWavUrl(url);

      setRenderAudioMode((prev) => (prev === 'original' ? 'mix' : prev));
      setVieNeuProgress({
        status: 'ready',
        progress: 100,
        completedCues: cues.length,
        totalCues: cues.length,
        message: `Hoàn tất lồng tiếng ${cues.length} câu (48kHz WAV)`,
      });
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Lỗi khi tổng hợp lồng tiếng VieNeu-TTS.';
      setErrorMessage(msg);
      setVieNeuProgress({
        status: 'error',
        progress: 0,
        completedCues: 0,
        totalCues: cues.length,
        message: msg,
      });
    }
  }, [cues, dubbedWavUrl, mediaInfo, selectedVoiceId, vieNeuTextSource]);

  const handleAbortVieNeu = useCallback(() => {
    vieNeuAbortRef.current = true;
    vieNeuWorkerClient.abort();
    setVieNeuProgress(INITIAL_VIENEU_PROGRESS);
  }, []);

  const handleDownloadDubWav = useCallback(() => {
    const bytes = dubbedWavBytesRef.current;
    if (!bytes) return;
    const blob = new Blob([bytes.slice().buffer], { type: 'audio/wav' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${baseFileName}-vieneu-dub.wav`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }, [baseFileName]);

  const handleRenderFFmpeg = useCallback(async () => {
    const videoFile = currentFileRef.current;
    if (!videoFile || cues.length === 0) return;

    setErrorMessage(null);
    if (ffmpegProgress.outputUrl) {
      URL.revokeObjectURL(ffmpegProgress.outputUrl);
    }

    setFfmpegProgress({
      status: 'loading',
      progress: 3,
      message: 'Đang chuẩn bị FFmpeg WebAssembly...',
    });

    try {
      const srtContent = exportToSRT(cues, displayMode);
      const res = await renderVideoWithFFmpeg({
        videoFile,
        srtContent,
        burnSubtitles,
        fontSize: renderFontSize,
        position: renderPosition,
        audioMode: renderAudioMode,
        dubbedWav: dubbedWavBytesRef.current,
        onStatus: (pct, msg) => {
          setFfmpegProgress({
            status: pct < 15 ? 'loading' : 'rendering',
            progress: pct,
            message: msg,
          });
        },
      });

      setFfmpegProgress({
        status: 'done',
        progress: 100,
        message: 'Render video .MP4 hoàn tất!',
        outputUrl: res.url,
        outputSizeBytes: res.sizeBytes,
      });
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Lỗi khi render video bằng FFmpeg.wasm.';
      setErrorMessage(msg);
      setFfmpegProgress({
        status: 'error',
        progress: 0,
        message: msg,
      });
    }
  }, [
    burnSubtitles,
    cues,
    displayMode,
    ffmpegProgress.outputUrl,
    renderAudioMode,
    renderFontSize,
    renderPosition,
  ]);

  const handleDownloadRenderedMp4 = useCallback(() => {
    if (!ffmpegProgress.outputUrl) return;
    const a = document.createElement('a');
    a.href = ffmpegProgress.outputUrl;
    a.download = `${baseFileName}-subtitled.mp4`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  }, [baseFileName, ffmpegProgress.outputUrl]);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <input
        ref={fileInputRef}
        type="file"
        accept="video/*,audio/*,.mkv,.mov,.mp4,.webm,.mp3,.wav,.m4a"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) handleFileSelected(f);
          e.target.value = '';
        }}
      />

      <StudioHeader
        hasCues={cues.length > 0}
        onTriggerUpload={handleTriggerUpload}
        onExportSrt={handleExportSrt}
      />

      <main
        id="workspace"
        className="mx-auto max-w-[1380px] px-4 pt-7 pb-12 sm:px-6 lg:px-8"
      >
        {/* Concise Workspace Header */}
        <div className="mb-6 flex flex-col gap-2 md:flex-row md:items-end md:justify-between">
          <div className="max-w-2xl">
            <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl text-balance">
              Tạo & dịch phụ đề video ngay trong trình duyệt
            </h1>
            <p className="mt-1.5 text-sm text-slate-600">
              Không upload máy chủ · Whisper Đa ngôn ngữ (WebGPU/WASM) · Tầng 1
              NLLB-200 · Tầng 2 WebLLM Qwen3/Gemma · VieNeu-TTS & FFmpeg
            </p>
          </div>
        </div>

        {/* Dismissible Error Notice */}
        <AnimatePresence>
          {errorMessage && (
            <motion.div
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.16 }}
              role="alert"
              className="mb-5 flex items-start justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900"
            >
              <div className="flex items-start gap-2.5">
                <AlertCircle
                  className="mt-0.5 h-4 w-4 text-red-600 shrink-0"
                  aria-hidden="true"
                />
                <span>{errorMessage}</span>
              </div>
              <button
                type="button"
                onClick={() => setErrorMessage(null)}
                aria-label="Đóng thông báo lỗi"
                className="rounded p-1 text-red-700 hover:bg-red-100 cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Main 2-Column Studio Grid */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
          {/* Left Column: Video Stage + 3-Phase Progress + VieNeu-TTS & FFmpeg Render */}
          <div className="space-y-6 lg:col-span-7">
            <VideoSubtitlePlayer
              videoUrl={videoUrl}
              mediaInfo={mediaInfo}
              activeCue={activeCue}
              displayMode={displayMode}
              onDisplayModeChange={setDisplayMode}
              videoRef={videoRef}
              onTimeUpdate={handleTimeUpdate}
              onFileSelected={handleFileSelected}
              onTriggerUpload={handleTriggerUpload}
              isProcessing={isProcessing}
            />

            <PipelineProgressPanel
              modelProgress={modelProgress}
              sttProgress={sttProgress}
              translationProgress={translationProgress}
              deepRefineProgress={deepRefineProgress}
            />

            <RenderDubbingPanel
              hasFile={Boolean(videoUrl)}
              hasCues={cues.length > 0}
              isAudioOnly={Boolean(mediaInfo?.isAudioOnly)}
              isPipelineBusy={isProcessing}
              selectedVoiceId={selectedVoiceId}
              onVoiceChange={setSelectedVoiceId}
              vieNeuTextSource={vieNeuTextSource}
              onVieNeuTextSourceChange={setVieNeuTextSource}
              vieNeuProgress={vieNeuProgress}
              dubbedWavUrl={dubbedWavUrl}
              onSynthesizeAllVieNeu={handleSynthesizeAllVieNeu}
              onAbortVieNeu={handleAbortVieNeu}
              onDownloadDubWav={handleDownloadDubWav}
              burnSubtitles={burnSubtitles}
              onBurnSubtitlesChange={setBurnSubtitles}
              renderFontSize={renderFontSize}
              onRenderFontSizeChange={setRenderFontSize}
              renderPosition={renderPosition}
              onRenderPositionChange={setRenderPosition}
              renderAudioMode={renderAudioMode}
              onRenderAudioModeChange={setRenderAudioMode}
              ffmpegProgress={ffmpegProgress}
              onRenderFFmpeg={handleRenderFFmpeg}
              onDownloadRenderedMp4={handleDownloadRenderedMp4}
            />
          </div>

          {/* Right Column: Configuration + Subtitle Editor */}
          <div className="space-y-6 lg:col-span-5">
            <PipelineConfigPanel
              sourceLang={sourceLang}
              targetLang={targetLang}
              onSourceLangChange={handleSourceLangChange}
              onTargetLangChange={handleTargetLangChange}
              onSwapLanguages={handleSwapLanguages}
              whisperModel={whisperModel}
              onWhisperModelChange={handleWhisperModelChange}
              accuracyMode={accuracyMode}
              onAccuracyModeChange={setAccuracyMode}
              computeDevice={computeDevice}
              onComputeDeviceChange={setComputeDevice}
              translatorId={translatorId}
              onTranslatorChange={handleTranslatorChange}
              enableDeepTranslate={enableDeepTranslate}
              onEnableDeepTranslateChange={handleEnableDeepTranslateChange}
              deepModelId={deepModelId}
              onDeepModelChange={handleDeepModelChange}
              onApplyHardwarePreset={handleApplyHardwarePreset}
              libreTranslateUrl={libreTranslateUrl}
              onLibreTranslateUrlChange={setLibreTranslateUrl}
              capabilities={capabilities}
              hasFile={Boolean(videoUrl)}
              hasCues={cues.length > 0}
              isProcessing={isProcessing}
              onRunPipeline={handleRunPipeline}
              onRetranslateOnly={handleRetranslateOnly}
              onRefineOnlyWithWebLlm={handleRefineOnlyWithWebLlm}
              onAbort={handleAbort}
            />

            <SubtitleEditorPanel
              cues={cues}
              activeCueId={activeCue?.id ?? null}
              displayMode={displayMode}
              onDisplayModeChange={setDisplayMode}
              onSeekTo={handleSeekTo}
              onUpdateCue={handleUpdateCue}
              onDeleteCue={handleDeleteCue}
              onAddCue={handleAddCue}
              onRetranslateCue={handleRetranslateCue}
              onSpeakCueVieNeu={handleSpeakCueVieNeu}
              onExportSrt={handleExportSrt}
              onExportVtt={handleExportVtt}
              onCopyAll={handleCopyAll}
              translatorId={translatorId}
              isProcessing={isProcessing}
              isStreamingPartial={
                isProcessing &&
                (sttProgress.status === 'running' ||
                  sttProgress.status === 'extracting')
              }
              filteredHallucinationsCount={filteredHallucinationsCount}
            />
          </div>
        </div>

        {/* Architectural & Technical Documentation Sections */}
        <ArchitectureSection />
      </main>

      <footer className="border-t border-slate-200 bg-white py-6">
        <div className="mx-auto flex max-w-[1380px] flex-wrap items-center justify-between gap-4 px-4 text-xs text-slate-500 sm:px-6 lg:px-8">
          <span>LocalSub Studio · Phụ đề & dịch thuật thuần trình duyệt</span>
          <span>
            Whisper ONNX · NLLB-200 · WebLLM Qwen3/Gemma · VieNeu-TTS · FFmpeg.wasm
          </span>
        </div>
      </footer>
    </div>
  );
}
