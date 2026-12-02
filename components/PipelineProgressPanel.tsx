'use client';

import React from 'react';
import { CheckCircle2, AlertCircle, Loader2, Circle } from 'lucide-react';
import type {
  DeepRefineProgress,
  ModelLoadProgress,
  SttProgress,
  TranslationProgress,
} from '@/types/subtitle';
import { formatBytes } from '@/lib/subtitle-format';

interface PipelineProgressPanelProps {
  modelProgress: ModelLoadProgress;
  sttProgress: SttProgress;
  translationProgress: TranslationProgress;
  deepRefineProgress: DeepRefineProgress;
}

function StageIcon({
  state,
}: {
  state: 'idle' | 'active' | 'done' | 'error';
}) {
  if (state === 'done') {
    return (
      <CheckCircle2
        className="h-4 w-4 text-emerald-600 shrink-0"
        aria-hidden="true"
      />
    );
  }
  if (state === 'active') {
    return (
      <Loader2
        className="h-4 w-4 text-blue-600 animate-spin shrink-0"
        aria-hidden="true"
      />
    );
  }
  if (state === 'error') {
    return (
      <AlertCircle
        className="h-4 w-4 text-red-600 shrink-0"
        aria-hidden="true"
      />
    );
  }
  return <Circle className="h-4 w-4 text-slate-300 shrink-0" aria-hidden="true" />;
}

const PipelineProgressPanel = React.memo(function PipelineProgressPanel({
  modelProgress,
  sttProgress,
  translationProgress,
  deepRefineProgress,
}: PipelineProgressPanelProps) {
  const modelState =
    modelProgress.status === 'ready'
      ? 'done'
      : modelProgress.status === 'loading'
        ? 'active'
        : modelProgress.status === 'error'
          ? 'error'
          : 'idle';

  const sttState =
    sttProgress.status === 'done'
      ? 'done'
      : sttProgress.status === 'extracting' || sttProgress.status === 'running'
        ? 'active'
        : sttProgress.status === 'error'
          ? 'error'
          : 'idle';

  const trState =
    translationProgress.status === 'done'
      ? 'done'
      : translationProgress.status === 'loading-model' ||
          translationProgress.status === 'running'
        ? 'active'
        : translationProgress.status === 'error'
          ? 'error'
          : 'idle';

  const deepState =
    deepRefineProgress.status === 'done'
      ? 'done'
      : deepRefineProgress.status === 'loading-model' ||
          deepRefineProgress.status === 'refining'
        ? 'active'
        : deepRefineProgress.status === 'error'
          ? 'error'
          : 'idle';

  const modelPct =
    modelState === 'done'
      ? 100
      : modelState === 'active'
        ? Math.max(4, modelProgress.progress)
        : 0;
  const sttPct =
    sttState === 'done'
      ? 100
      : sttState === 'active'
        ? Math.max(4, sttProgress.progress)
        : 0;
  const trPct =
    trState === 'done'
      ? 100
      : trState === 'active'
        ? Math.max(4, translationProgress.progress)
        : 0;
  const deepPct =
    deepState === 'done'
      ? 100
      : deepState === 'active'
        ? Math.max(4, deepRefineProgress.progress)
        : 0;

  return (
    <section
      aria-label="Tiến độ xử lý cục bộ"
      className="rounded-xl border border-slate-200 bg-white p-5 space-y-4"
    >
      <div className="flex items-center justify-between gap-4">
        <h2 className="text-sm font-semibold text-slate-900">
          Tiến độ xử lý cục bộ
        </h2>
        <span className="text-xs text-slate-500">
          Chạy trong Web Worker (không đơ giao diện)
        </span>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        {/* Stage 1: Model Load */}
        <div className="space-y-2 border-t border-slate-100 pt-3 sm:border-t-0 sm:pt-0">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <StageIcon state={modelState} />
              <span className="text-xs font-semibold text-slate-800 truncate">
                1. Tải model
              </span>
            </div>
            <span className="font-mono text-xs font-medium text-slate-700 tabular-nums shrink-0">
              {modelPct}%
            </span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
            <div
              className={`h-full transition-all duration-200 ${
                modelState === 'done'
                  ? 'bg-emerald-600'
                  : modelState === 'error'
                    ? 'bg-red-600'
                    : 'bg-blue-600'
              }`}
              style={{ width: `${modelPct}%` }}
            />
          </div>
          <p className="text-[12px] leading-snug text-slate-500 truncate">
            {modelProgress.message
              ? modelProgress.message
              : modelProgress.file
                ? `${modelProgress.file.split('/').pop()} ${
                    modelProgress.totalBytes
                      ? `(${formatBytes(modelProgress.loadedBytes ?? 0)} / ${formatBytes(modelProgress.totalBytes)})`
                      : ''
                  }`
                : 'Sẵn sàng tải và lưu cache trình duyệt'}
          </p>
        </div>

        {/* Stage 2: Whisper STT */}
        <div className="space-y-2 border-t border-slate-100 pt-3 sm:border-t-0 sm:border-l sm:border-slate-100 sm:pl-4 sm:pt-0">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <StageIcon state={sttState} />
              <span className="text-xs font-semibold text-slate-800 truncate">
                2. Nhận dạng (STT)
              </span>
            </div>
            <span className="font-mono text-xs font-medium text-slate-700 tabular-nums shrink-0">
              {sttPct}%
            </span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
            <div
              className={`h-full transition-all duration-200 ${
                sttState === 'done'
                  ? 'bg-emerald-600'
                  : sttState === 'error'
                    ? 'bg-red-600'
                    : 'bg-blue-600'
              }`}
              style={{ width: `${sttPct}%` }}
            />
          </div>
          <p className="text-[12px] leading-snug text-slate-500 truncate">
            {sttProgress.message
              ? sttProgress.message
              : sttProgress.totalWindows > 0
                ? `Cửa sổ ${sttProgress.currentWindow}/${sttProgress.totalWindows} · ${
                    sttProgress.deviceUsed === 'webgpu' ? 'WebGPU' : 'WASM CPU'
                  }`
                : 'Tách mono 16kHz & cắt đoạn 30s'}
          </p>
        </div>

        {/* Stage 3: Tier-1 Rapid Draft Translation */}
        <div className="space-y-2 border-t border-slate-100 pt-3 sm:border-t-0 sm:border-l sm:border-slate-100 sm:pl-4 sm:pt-0">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <StageIcon state={trState} />
              <span className="text-xs font-semibold text-slate-800 truncate">
                3. Tầng 1 (Bản nháp)
              </span>
            </div>
            <span className="font-mono text-xs font-medium text-slate-700 tabular-nums shrink-0">
              {trPct}%
            </span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
            <div
              className={`h-full transition-all duration-200 ${
                trState === 'done'
                  ? 'bg-emerald-600'
                  : trState === 'error'
                    ? 'bg-red-600'
                    : 'bg-blue-600'
              }`}
              style={{ width: `${trPct}%` }}
            />
          </div>
          <p className="text-[12px] leading-snug text-slate-500 truncate">
            {translationProgress.message
              ? translationProgress.message
              : translationProgress.totalCues > 0
                ? `${translationProgress.completedCues}/${translationProgress.totalCues} câu bản nháp`
                : 'Dịch nhanh giữ nguyên mốc thời gian'}
          </p>
        </div>
      </div>

      {/* Stage 4: Tier-2 Deep Translation & Proofreading via WebLLM */}
      {deepRefineProgress.status !== 'idle' && (
        <div className="border-t border-slate-100 pt-3.5 space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <StageIcon state={deepState} />
              <span className="text-xs font-semibold text-slate-800 truncate">
                4. Tầng 2 · Dịch sâu & hiệu đính ngữ cảnh ({deepRefineProgress.modelId ?? 'WebLLM'})
              </span>
            </div>
            <span className="font-mono text-xs font-medium text-slate-700 tabular-nums shrink-0">
              {deepPct}%
            </span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
            <div
              className={`h-full transition-all duration-200 ${
                deepState === 'done'
                  ? 'bg-emerald-600'
                  : deepState === 'error'
                    ? 'bg-red-600'
                    : 'bg-blue-600'
              }`}
              style={{ width: `${deepPct}%` }}
            />
          </div>
          <p className="text-[12px] leading-snug text-slate-500 truncate">
            {deepRefineProgress.message ||
              `${deepRefineProgress.completedCues}/${deepRefineProgress.totalCues} câu đã hiệu đính`}
          </p>
        </div>
      )}
    </section>
  );
});

export default PipelineProgressPanel;
