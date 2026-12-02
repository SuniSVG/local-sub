'use client';

import React from 'react';
import {
  ArrowLeftRight,
  AlertTriangle,
  Play,
  RefreshCw,
  Square,
  Cpu,
  Globe,
  HardDrive,
  Sparkles,
} from 'lucide-react';
import type {
  BrowserCapabilities,
  ComputeDevice,
  DeepTranslatorModelId,
  HardwareTier,
  SttAccuracyMode,
  TranslatorProviderId,
  WhisperModelId,
} from '@/types/subtitle';
import {
  DEEP_TRANSLATOR_MODELS,
  HARDWARE_PROFILE_PRESETS,
  LANGUAGES,
  STT_ACCURACY_MODES,
  WHISPER_MODELS,
  evaluateLanguagePairPolicy,
  resolveOpusRoute,
} from '@/lib/languages';
import { TRANSLATOR_PROVIDERS } from '@/lib/translators/registry';

interface PipelineConfigPanelProps {
  sourceLang: string;
  targetLang: string;
  onSourceLangChange: (code: string) => void;
  onTargetLangChange: (code: string) => void;
  onSwapLanguages: () => void;
  whisperModel: WhisperModelId;
  onWhisperModelChange: (id: WhisperModelId) => void;
  accuracyMode: SttAccuracyMode;
  onAccuracyModeChange: (mode: SttAccuracyMode) => void;
  computeDevice: ComputeDevice;
  onComputeDeviceChange: (device: ComputeDevice) => void;
  translatorId: TranslatorProviderId;
  onTranslatorChange: (id: TranslatorProviderId) => void;
  enableDeepTranslate: boolean;
  onEnableDeepTranslateChange: (val: boolean) => void;
  deepModelId: DeepTranslatorModelId;
  onDeepModelChange: (id: DeepTranslatorModelId) => void;
  onApplyHardwarePreset: (tier: HardwareTier) => void;
  libreTranslateUrl: string;
  onLibreTranslateUrlChange: (url: string) => void;
  capabilities: BrowserCapabilities;
  hasFile: boolean;
  hasCues: boolean;
  isProcessing: boolean;
  onRunPipeline: () => void;
  onRetranslateOnly: () => void;
  onRefineOnlyWithWebLlm: () => void;
  onAbort: () => void;
}

const PipelineConfigPanel = React.memo(function PipelineConfigPanel({
  sourceLang,
  targetLang,
  onSourceLangChange,
  onTargetLangChange,
  onSwapLanguages,
  whisperModel,
  onWhisperModelChange,
  accuracyMode,
  onAccuracyModeChange,
  computeDevice,
  onComputeDeviceChange,
  translatorId,
  onTranslatorChange,
  enableDeepTranslate,
  onEnableDeepTranslateChange,
  deepModelId,
  onDeepModelChange,
  onApplyHardwarePreset,
  libreTranslateUrl,
  onLibreTranslateUrlChange,
  capabilities,
  hasFile,
  hasCues,
  isProcessing,
  onRunPipeline,
  onRetranslateOnly,
  onRefineOnlyWithWebLlm,
  onAbort,
}: PipelineConfigPanelProps) {
  const selectedModel = WHISPER_MODELS.find((m) => m.id === whisperModel);
  const selectedAccuracy = STT_ACCURACY_MODES.find(
    (m) => m.id === accuracyMode
  );
  const selectedTranslator = TRANSLATOR_PROVIDERS.find(
    (p) => p.id === translatorId
  );
  const selectedDeepModel = DEEP_TRANSLATOR_MODELS.find(
    (m) => m.id === deepModelId
  );

  const pairPolicy = evaluateLanguagePairPolicy(sourceLang, targetLang);

  const showHeavyCpuWarning =
    Boolean(selectedModel?.recommendWebGPU) &&
    (!capabilities.hasWebGPU || computeDevice === 'wasm');

  const opusRoute =
    translatorId === 'transformers-opus'
      ? resolveOpusRoute(sourceLang, targetLang)
      : null;

  const opusMissingPair =
    translatorId === 'transformers-opus' &&
    sourceLang !== targetLang &&
    opusRoute === null;

  const chromeUnavailable =
    translatorId === 'chrome-builtin' &&
    capabilities.chromeTranslatorChecked &&
    !capabilities.hasChromeTranslator;

  const deepLlmMissingWebGpu = enableDeepTranslate && !capabilities.hasWebGPU;

  return (
    <section
      aria-label="Cấu hình nhận dạng và dịch phụ đề"
      className="rounded-xl border border-slate-200 bg-white p-5 space-y-4"
    >
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-slate-900">
          Cấu hình 2 tầng (Whisper + Dịch sâu)
        </h2>
        <span className="inline-flex items-center gap-1.5 text-xs text-slate-500">
          <Cpu className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
          <span>
            {capabilities.hasWebGPU
              ? 'WebGPU khả dụng'
              : 'Chế độ CPU (WASM)'}
          </span>
        </span>
      </div>

      {/* Hardware Auto-Detection & Quick Profile Switcher */}
      <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-1 text-[11px] text-slate-600">
          <span className="font-medium text-slate-800">
            Cấu hình đề xuất theo phần cứng máy:
          </span>
          <span className="font-mono text-slate-500 truncate max-w-[230px]">
            {capabilities.hasWebGPU
              ? `${capabilities.webGPUAdapterName ?? 'WebGPU'}${
                  capabilities.deviceMemoryGB
                    ? ` · ≥${capabilities.deviceMemoryGB}GB RAM`
                    : ''
                }`
              : 'Không có WebGPU (WASM CPU)'}
          </span>
        </div>

        <div className="grid grid-cols-3 gap-1.5">
          {(['high', 'medium', 'cpu'] as HardwareTier[]).map((tier) => {
            const preset = HARDWARE_PROFILE_PRESETS[tier];
            const isRecommended = capabilities.recommendedTier === tier;
            const isCurrentlyMatched =
              whisperModel === preset.whisperModel &&
              enableDeepTranslate === preset.enableDeepTranslate &&
              (!preset.enableDeepTranslate || deepModelId === preset.deepModel);
            return (
              <button
                key={tier}
                type="button"
                disabled={isProcessing}
                onClick={() => onApplyHardwarePreset(tier)}
                title={preset.summary}
                className={`rounded-md border px-2 py-1.5 text-left transition-colors cursor-pointer disabled:opacity-50 ${
                  isCurrentlyMatched
                    ? 'border-blue-600 bg-blue-50/70 text-blue-900'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <div className="text-[11px] font-semibold leading-tight truncate">
                  {preset.label}
                </div>
                <div className="mt-0.5 text-[10px] text-slate-500 truncate">
                  {isRecommended ? 'Đề xuất cho máy' : 'Chọn nhanh'}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Source & Target Languages (33 languages) */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_auto_1fr] sm:items-end">
        <div>
          <label
            htmlFor="source-lang"
            className="mb-1 block text-xs font-medium text-slate-700"
          >
            Ngôn ngữ nguồn ({LANGUAGES.length} ngôn ngữ)
          </label>
          <select
            id="source-lang"
            value={sourceLang}
            disabled={isProcessing}
            onChange={(e) => onSourceLangChange(e.target.value)}
            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none disabled:bg-slate-50 disabled:text-slate-500"
          >
            {LANGUAGES.map((lang) => (
              <option key={lang.code} value={lang.code}>
                {lang.nameVi} ({lang.nativeName})
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          onClick={onSwapLanguages}
          disabled={isProcessing}
          title="Đảo chiều ngôn ngữ nguồn và đích"
          aria-label="Đảo chiều ngôn ngữ nguồn và đích"
          className="inline-flex h-[38px] items-center justify-center rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-slate-600 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-50 transition-colors cursor-pointer"
        >
          <ArrowLeftRight className="h-4 w-4" aria-hidden="true" />
        </button>

        <div>
          <label
            htmlFor="target-lang"
            className="mb-1 block text-xs font-medium text-slate-700"
          >
            Ngôn ngữ đích (Dịch thẳng)
          </label>
          <select
            id="target-lang"
            value={targetLang}
            disabled={isProcessing}
            onChange={(e) => onTargetLangChange(e.target.value)}
            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none disabled:bg-slate-50 disabled:text-slate-500"
          >
            {LANGUAGES.map((lang) => (
              <option key={lang.code} value={lang.code}>
                {lang.nameVi} ({lang.nativeName})
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Whisper Model & Compute Mode */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <label
            htmlFor="whisper-model"
            className="mb-1 block text-xs font-medium text-slate-700"
          >
            Whisper Đa ngôn ngữ (ONNX)
          </label>
          <select
            id="whisper-model"
            value={whisperModel}
            disabled={isProcessing}
            onChange={(e) =>
              onWhisperModelChange(e.target.value as WhisperModelId)
            }
            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none disabled:bg-slate-50"
          >
            {WHISPER_MODELS.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label} · {m.sizeLabel}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor="compute-device"
            className="mb-1 block text-xs font-medium text-slate-700"
          >
            Chế độ tăng tốc
          </label>
          <select
            id="compute-device"
            value={computeDevice}
            disabled={isProcessing}
            onChange={(e) =>
              onComputeDeviceChange(e.target.value as ComputeDevice)
            }
            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none disabled:bg-slate-50"
          >
            <option value="auto">
              Tự động ({capabilities.hasWebGPU ? 'WebGPU' : 'WASM CPU'})
            </option>
            <option value="webgpu" disabled={!capabilities.hasWebGPU}>
              WebGPU {capabilities.hasWebGPU ? '(Nhanh nhất)' : '(Không hỗ trợ)'}
            </option>
            <option value="wasm">WASM (CPU)</option>
          </select>
        </div>
      </div>

      {/* Decoding Accuracy Preset */}
      <div>
        <label
          htmlFor="accuracy-mode"
          className="mb-1 block text-xs font-medium text-slate-700"
        >
          Chế độ độ chuẩn & tách dòng phụ đề
        </label>
        <select
          id="accuracy-mode"
          value={accuracyMode}
          disabled={isProcessing}
          onChange={(e) =>
            onAccuracyModeChange(e.target.value as SttAccuracyMode)
          }
          className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none disabled:bg-slate-50"
        >
          {STT_ACCURACY_MODES.map((mode) => (
            <option key={mode.id} value={mode.id}>
              {mode.label}
            </option>
          ))}
        </select>
        <p className="mt-1 text-[12px] text-slate-500">
          {selectedAccuracy?.description}{' '}
          {selectedModel ? `· ${selectedModel.note}` : ''}
        </p>
      </div>

      {showHeavyCpuWarning && (
        <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
          <AlertTriangle
            className="mt-0.5 h-4 w-4 text-amber-600 shrink-0"
            aria-hidden="true"
          />
          <span>
            {selectedModel?.label} ({selectedModel?.sizeLabel}) chạy trên CPU
            WASM sẽ chậm và tốn RAM. Khuyến nghị bật WebGPU hoặc dùng Whisper
            Base/Tiny.
          </span>
        </div>
      )}

      {/* Tier 1: Fast Draft Translator */}
      <div className="border-t border-slate-100 pt-3.5 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <label
            htmlFor="translator-provider"
            className="text-xs font-medium text-slate-700"
          >
            Tầng 1 · Bản nháp nhanh (Translator)
          </label>
          {selectedTranslator && (
            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500">
              {selectedTranslator.isOffline ? (
                <HardDrive className="h-3 w-3 text-emerald-600" aria-hidden="true" />
              ) : (
                <Globe className="h-3 w-3 text-blue-600" aria-hidden="true" />
              )}
              <span>{selectedTranslator.modeLabel}</span>
            </span>
          )}
        </div>

        <select
          id="translator-provider"
          value={translatorId}
          disabled={isProcessing}
          onChange={(e) =>
            onTranslatorChange(e.target.value as TranslatorProviderId)
          }
          className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none disabled:bg-slate-50"
        >
          {TRANSLATOR_PROVIDERS.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>

        {selectedTranslator && (
          <p className="text-[12px] leading-relaxed text-slate-500">
            {selectedTranslator.description}
          </p>
        )}

        {opusRoute?.isPivot && (
          <p className="text-[12px] text-amber-800">
            Lưu ý: OPUS-MT phải bắc cầu qua tiếng Anh (
            <span className="font-mono text-[11px]">
              {opusRoute.models.join(' → ')}
            </span>
            ). Khuyến nghị chọn <strong>NLLB-200</strong> để dịch thẳng nguồn →
            đích không mất nghĩa.
          </p>
        )}

        {opusMissingPair && (
          <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
            <AlertTriangle
              className="mt-0.5 h-4 w-4 text-amber-600 shrink-0"
              aria-hidden="true"
            />
            <span>
              OPUS-MT chưa có model cho cặp {sourceLang.toUpperCase()} →{' '}
              {targetLang.toUpperCase()}. Hãy chọn{' '}
              <strong>NLLB-200 (Offline, 200 ngôn ngữ)</strong> hoặc{' '}
              <strong>MyMemory / Chrome Translator</strong>.
            </span>
          </div>
        )}

        {chromeUnavailable && (
          <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
            <AlertTriangle
              className="mt-0.5 h-4 w-4 text-amber-600 shrink-0"
              aria-hidden="true"
            />
            <span>
              Trình duyệt hiện tại chưa hỗ trợ Chrome Built-in Translator API.
              Hãy chọn NLLB-200 hoặc MyMemory.
            </span>
          </div>
        )}

        {translatorId === 'libretranslate' && (
          <div>
            <label
              htmlFor="libre-url"
              className="mb-1 block text-xs font-medium text-slate-700"
            >
              Endpoint LibreTranslate
            </label>
            <input
              id="libre-url"
              type="url"
              value={libreTranslateUrl}
              disabled={isProcessing}
              onChange={(e) => onLibreTranslateUrlChange(e.target.value)}
              placeholder="https://libretranslate.com/translate"
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
            />
          </div>
        )}
      </div>

      {/* Tier 2: Deep Translation & Proofreading via WebLLM (Lazy Loaded) */}
      {translatorId !== 'none' && sourceLang !== targetLang && (
        <div className="border-t border-slate-100 pt-3.5 space-y-2.5">
          <div className="flex items-start justify-between gap-2">
            <label className="flex items-start gap-2 text-xs font-medium text-slate-800 cursor-pointer">
              <input
                type="checkbox"
                checked={enableDeepTranslate}
                disabled={isProcessing}
                onChange={(e) => onEnableDeepTranslateChange(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-600"
              />
              <span>
                Tầng 2 · Bật dịch sâu & hiệu đính ngữ cảnh (WebLLM)
                <span className="block font-normal text-[11px] text-slate-500">
                  Chỉ tải model LLM (~1.2–2.7 GB) khi bạn bật tính năng này.
                </span>
              </span>
            </label>
            <Sparkles
              className={`h-4 w-4 shrink-0 ${
                enableDeepTranslate ? 'text-blue-600' : 'text-slate-300'
              }`}
              aria-hidden="true"
            />
          </div>

          {enableDeepTranslate && (
            <div>
              <label
                htmlFor="webllm-model"
                className="mb-1 block text-xs font-medium text-slate-700"
              >
                Model hiệu đính (WebGPU LLM)
              </label>
              <select
                id="webllm-model"
                value={deepModelId}
                disabled={isProcessing}
                onChange={(e) =>
                  onDeepModelChange(e.target.value as DeepTranslatorModelId)
                }
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none disabled:bg-slate-50"
              >
                {DEEP_TRANSLATOR_MODELS.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label} · {m.sizeLabel}
                  </option>
                ))}
              </select>
              {selectedDeepModel && (
                <p className="mt-1 text-[11px] text-slate-500">
                  {selectedDeepModel.vramLabel} · {selectedDeepModel.note}
                </p>
              )}
            </div>
          )}

          {pairPolicy.isRarePair && (
            <div
              className={`flex items-start gap-2 rounded-lg border px-3 py-2 text-xs ${
                enableDeepTranslate
                  ? 'border-amber-200 bg-amber-50 text-amber-900'
                  : 'border-slate-200 bg-slate-50 text-slate-700'
              }`}
            >
              <AlertTriangle
                className={`mt-0.5 h-4 w-4 shrink-0 ${
                  enableDeepTranslate ? 'text-amber-600' : 'text-slate-500'
                }`}
                aria-hidden="true"
              />
              <span>
                Ngôn ngữ hiếm ({pairPolicy.rareLangNames.join(', ')}):{' '}
                {enableDeepTranslate
                  ? 'LLM cỡ 1.7B–4B dịch rất kém ở ngôn ngữ này — chất lượng hiệu đính có thể thấp. Khuyến nghị tắt Tầng 2 để chỉ dùng NLLB-200.'
                  : 'Đã tự động khuyến nghị chỉ dùng NLLB-200 vì LLM nhỏ hỗ trợ yếu ở ngôn ngữ này.'}
              </span>
            </div>
          )}

          {deepLlmMissingWebGpu && (
            <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
              <AlertTriangle
                className="mt-0.5 h-4 w-4 text-amber-600 shrink-0"
                aria-hidden="true"
              />
              <span>
                WebLLM cần WebGPU để chạy Qwen3 / Gemma. Máy hiện không hỗ trợ
                WebGPU nên hệ thống sẽ giữ nguyên bản dịch Tầng 1.
              </span>
            </div>
          )}
        </div>
      )}

      {/* Execution Actions */}
      <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
        {!isProcessing ? (
          <>
            <button
              type="button"
              disabled={!hasFile || opusMissingPair || chromeUnavailable}
              onClick={onRunPipeline}
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:bg-slate-200 disabled:text-slate-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 transition-colors whitespace-nowrap cursor-pointer"
            >
              <Play className="h-4 w-4" aria-hidden="true" />
              <span>
                {hasCues ? 'Nhận dạng & dịch lại' : 'Bắt đầu tạo phụ đề'}
              </span>
            </button>

            {hasCues && translatorId !== 'none' && (
              <button
                type="button"
                disabled={opusMissingPair || chromeUnavailable}
                onClick={onRetranslateOnly}
                title="Giữ nguyên phụ đề gốc & mốc thời gian, chạy lại dịch"
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 transition-colors whitespace-nowrap cursor-pointer"
              >
                <RefreshCw className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                <span>Chỉ dịch lại</span>
              </button>
            )}

            {hasCues &&
              enableDeepTranslate &&
              capabilities.hasWebGPU &&
              translatorId !== 'none' &&
              sourceLang !== targetLang && (
                <button
                  type="button"
                  onClick={onRefineOnlyWithWebLlm}
                  title="Chạy riêng Tầng 2 (WebLLM) để hiệu đính sâu bản nháp hiện tại"
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2.5 text-xs font-semibold text-blue-700 hover:bg-blue-100 transition-colors whitespace-nowrap cursor-pointer"
                >
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Hiệu đính LLM</span>
                </button>
              )}
          </>
        ) : (
          <button
            type="button"
            onClick={onAbort}
            className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg bg-red-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-red-700 transition-colors whitespace-nowrap cursor-pointer"
          >
            <Square className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Dừng xử lý</span>
          </button>
        )}
      </div>
    </section>
  );
});

export default PipelineConfigPanel;
