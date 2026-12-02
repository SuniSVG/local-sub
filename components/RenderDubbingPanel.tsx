'use client';

import React from 'react';
import {
  Volume2,
  Film,
  Download,
  Loader2,
  Square,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import type {
  FfmpegRenderProgress,
  VieNeuProgress,
} from '@/types/subtitle';
import type {
  RenderAudioMode,
  RenderFontSize,
  RenderSubPosition,
} from '@/lib/ffmpeg-renderer';
import { VIENEU_VOICES } from '@/lib/vieneu/voices';
import { formatBytes } from '@/lib/subtitle-format';

interface RenderDubbingPanelProps {
  hasFile: boolean;
  hasCues: boolean;
  isAudioOnly: boolean;
  isPipelineBusy: boolean;
  // VieNeu TTS controls
  selectedVoiceId: string;
  onVoiceChange: (id: string) => void;
  vieNeuTextSource: 'translated' | 'original';
  onVieNeuTextSourceChange: (src: 'translated' | 'original') => void;
  vieNeuProgress: VieNeuProgress;
  dubbedWavUrl: string | null;
  onSynthesizeAllVieNeu: () => void;
  onAbortVieNeu: () => void;
  onDownloadDubWav: () => void;
  // FFmpeg Render controls
  burnSubtitles: boolean;
  onBurnSubtitlesChange: (val: boolean) => void;
  renderFontSize: RenderFontSize;
  onRenderFontSizeChange: (val: RenderFontSize) => void;
  renderPosition: RenderSubPosition;
  onRenderPositionChange: (val: RenderSubPosition) => void;
  renderAudioMode: RenderAudioMode;
  onRenderAudioModeChange: (val: RenderAudioMode) => void;
  ffmpegProgress: FfmpegRenderProgress;
  onRenderFFmpeg: () => void;
  onDownloadRenderedMp4: () => void;
}

const RenderDubbingPanel = React.memo(function RenderDubbingPanel({
  hasFile,
  hasCues,
  isAudioOnly,
  isPipelineBusy,
  selectedVoiceId,
  onVoiceChange,
  vieNeuTextSource,
  onVieNeuTextSourceChange,
  vieNeuProgress,
  dubbedWavUrl,
  onSynthesizeAllVieNeu,
  onAbortVieNeu,
  onDownloadDubWav,
  burnSubtitles,
  onBurnSubtitlesChange,
  renderFontSize,
  onRenderFontSizeChange,
  renderPosition,
  onRenderPositionChange,
  renderAudioMode,
  onRenderAudioModeChange,
  ffmpegProgress,
  onRenderFFmpeg,
  onDownloadRenderedMp4,
}: RenderDubbingPanelProps) {
  const isVieNeuRunning =
    vieNeuProgress.status === 'loading-model' ||
    vieNeuProgress.status === 'synthesizing';
  const isFfmpegRunning =
    ffmpegProgress.status === 'loading' ||
    ffmpegProgress.status === 'rendering';

  const hasDubbedTrack = Boolean(dubbedWavUrl);

  return (
    <section
      aria-label="Lồng tiếng VieNeu-TTS và Render FFmpeg"
      className="rounded-xl border border-slate-200 bg-white p-5 space-y-6"
    >
      {/* Part 1: VieNeu-TTS v3 Turbo Browser Dubbing */}
      <div className="space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Volume2 className="h-4 w-4 text-blue-600" aria-hidden="true" />
            <h2 className="text-sm font-semibold text-slate-900">
              Lồng tiếng VieNeu-TTS v3 Turbo (Trong trình duyệt)
            </h2>
          </div>
          <span className="text-xs text-slate-500">
            ONNX 48kHz · Giọng Việt & Anh
          </span>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label
              htmlFor="vieneu-voice"
              className="mb-1 block text-xs font-medium text-slate-700"
            >
              Giọng đọc VieNeu-TTS
            </label>
            <select
              id="vieneu-voice"
              value={selectedVoiceId}
              disabled={isVieNeuRunning || isPipelineBusy}
              onChange={(e) => onVoiceChange(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs sm:text-sm text-slate-900 focus:border-blue-600 focus:outline-none disabled:bg-slate-50"
            >
              {VIENEU_VOICES.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="vieneu-source"
              className="mb-1 block text-xs font-medium text-slate-700"
            >
              Nội dung đọc
            </label>
            <select
              id="vieneu-source"
              value={vieNeuTextSource}
              disabled={isVieNeuRunning || isPipelineBusy}
              onChange={(e) =>
                onVieNeuTextSourceChange(
                  e.target.value as 'translated' | 'original'
                )
              }
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs sm:text-sm text-slate-900 focus:border-blue-600 focus:outline-none disabled:bg-slate-50"
            >
              <option value="translated">Đọc bản dịch phụ đề</option>
              <option value="original">Đọc bản gốc phụ đề</option>
            </select>
          </div>
        </div>

        {/* VieNeu Progress */}
        {vieNeuProgress.status !== 'idle' && (
          <div className="space-y-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5">
            <div className="flex items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-1.5 min-w-0">
                {isVieNeuRunning && (
                  <Loader2
                    className="h-3.5 w-3.5 animate-spin text-blue-600 shrink-0"
                    aria-hidden="true"
                  />
                )}
                {vieNeuProgress.status === 'ready' && (
                  <CheckCircle2
                    className="h-3.5 w-3.5 text-emerald-600 shrink-0"
                    aria-hidden="true"
                  />
                )}
                {vieNeuProgress.status === 'error' && (
                  <AlertCircle
                    className="h-3.5 w-3.5 text-red-600 shrink-0"
                    aria-hidden="true"
                  />
                )}
                <span className="truncate font-medium text-slate-800">
                  {vieNeuProgress.message || 'Đang xử lý VieNeu-TTS...'}
                </span>
              </div>
              <span className="font-mono text-xs font-medium text-slate-700 tabular-nums shrink-0">
                {vieNeuProgress.progress}%
              </span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
              <div
                className={`h-full transition-all duration-200 ${
                  vieNeuProgress.status === 'ready'
                    ? 'bg-emerald-600'
                    : vieNeuProgress.status === 'error'
                      ? 'bg-red-600'
                      : 'bg-blue-600'
                }`}
                style={{ width: `${Math.max(3, vieNeuProgress.progress)}%` }}
              />
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2.5">
          {!isVieNeuRunning ? (
            <button
              type="button"
              disabled={!hasCues || isPipelineBusy || isFfmpegRunning}
              onClick={onSynthesizeAllVieNeu}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-900 hover:bg-slate-50 disabled:opacity-40 transition-colors whitespace-nowrap cursor-pointer"
            >
              <Volume2 className="h-3.5 w-3.5 text-blue-600" aria-hidden="true" />
              <span>
                {hasDubbedTrack
                  ? 'Tạo lại track lồng tiếng VieNeu'
                  : 'Tạo giọng đọc VieNeu-TTS'}
              </span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onAbortVieNeu}
              className="inline-flex items-center gap-2 rounded-lg bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-700 transition-colors whitespace-nowrap cursor-pointer"
            >
              <Square className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Dừng VieNeu-TTS</span>
            </button>
          )}

          {dubbedWavUrl && (
            <button
              type="button"
              onClick={onDownloadDubWav}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Tải giọng đọc .WAV</span>
            </button>
          )}
        </div>

        {dubbedWavUrl && (
          <div className="pt-1">
            <audio
              src={dubbedWavUrl}
              controls
              preload="metadata"
              className="h-9 w-full"
            />
          </div>
        )}
      </div>

      {/* Part 2: FFmpeg.wasm Video Render & Burn Subtitles */}
      <div className="border-t border-slate-200 pt-5 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Film className="h-4 w-4 text-blue-600" aria-hidden="true" />
            <h2 className="text-sm font-semibold text-slate-900">
              Render video FFmpeg (Ghép phụ đề & lồng tiếng)
            </h2>
          </div>
          <span className="text-xs text-slate-500">
            FFmpeg WebAssembly · Xuất .MP4
          </span>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs font-medium text-slate-800 cursor-pointer">
            <input
              type="checkbox"
              checked={burnSubtitles}
              disabled={isFfmpegRunning || isAudioOnly}
              onChange={(e) => onBurnSubtitlesChange(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-600"
            />
            <span>Ghép cứng phụ đề lên video (Hardsub)</span>
          </label>

          <div>
            <label
              htmlFor="render-audio-mode"
              className="mb-1 block text-xs font-medium text-slate-700"
            >
              Âm thanh đầu ra
            </label>
            <select
              id="render-audio-mode"
              value={renderAudioMode}
              disabled={isFfmpegRunning}
              onChange={(e) =>
                onRenderAudioModeChange(e.target.value as RenderAudioMode)
              }
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
            >
              <option value="original">Giữ âm thanh gốc của video</option>
              <option value="mix" disabled={!hasDubbedTrack}>
                Trộn lồng tiếng VieNeu-TTS + Âm gốc nhỏ (20%)
                {!hasDubbedTrack ? ' (Chưa tạo giọng)' : ''}
              </option>
              <option value="dub-only" disabled={!hasDubbedTrack}>
                Thay bằng giọng đọc VieNeu-TTS
                {!hasDubbedTrack ? ' (Chưa tạo giọng)' : ''}
              </option>
            </select>
          </div>
        </div>

        {burnSubtitles && !isAudioOnly && (
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="render-font-size"
                className="mb-1 block text-xs font-medium text-slate-700"
              >
                Cỡ chữ khi ghép cứng
              </label>
              <select
                id="render-font-size"
                value={renderFontSize}
                disabled={isFfmpegRunning}
                onChange={(e) =>
                  onRenderFontSizeChange(e.target.value as RenderFontSize)
                }
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
              >
                <option value="sm">Nhỏ (18px)</option>
                <option value="md">Vừa (22px · Khuyên dùng)</option>
                <option value="lg">Lớn (28px)</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="render-position"
                className="mb-1 block text-xs font-medium text-slate-700"
              >
                Vị trí phụ đề
              </label>
              <select
                id="render-position"
                value={renderPosition}
                disabled={isFfmpegRunning}
                onChange={(e) =>
                  onRenderPositionChange(e.target.value as RenderSubPosition)
                }
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
              >
                <option value="bottom">Cạnh dưới (Chuẩn)</option>
                <option value="top">Cạnh trên</option>
              </select>
            </div>
          </div>
        )}

        {/* FFmpeg Progress */}
        {ffmpegProgress.status !== 'idle' && (
          <div className="space-y-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5">
            <div className="flex items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-1.5 min-w-0">
                {isFfmpegRunning && (
                  <Loader2
                    className="h-3.5 w-3.5 animate-spin text-blue-600 shrink-0"
                    aria-hidden="true"
                  />
                )}
                {ffmpegProgress.status === 'done' && (
                  <CheckCircle2
                    className="h-3.5 w-3.5 text-emerald-600 shrink-0"
                    aria-hidden="true"
                  />
                )}
                {ffmpegProgress.status === 'error' && (
                  <AlertCircle
                    className="h-3.5 w-3.5 text-red-600 shrink-0"
                    aria-hidden="true"
                  />
                )}
                <span className="truncate font-medium text-slate-800">
                  {ffmpegProgress.message || 'Đang xử lý FFmpeg...'}
                </span>
              </div>
              <span className="font-mono text-xs font-medium text-slate-700 tabular-nums shrink-0">
                {ffmpegProgress.progress}%
              </span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
              <div
                className={`h-full transition-all duration-200 ${
                  ffmpegProgress.status === 'done'
                    ? 'bg-emerald-600'
                    : ffmpegProgress.status === 'error'
                      ? 'bg-red-600'
                      : 'bg-blue-600'
                }`}
                style={{ width: `${Math.max(3, ffmpegProgress.progress)}%` }}
              />
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={
              !hasFile ||
              !hasCues ||
              isAudioOnly ||
              isPipelineBusy ||
              isVieNeuRunning ||
              isFfmpegRunning
            }
            onClick={onRenderFFmpeg}
            className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:bg-slate-200 disabled:text-slate-500 transition-colors whitespace-nowrap cursor-pointer"
          >
            <Film className="h-3.5 w-3.5" aria-hidden="true" />
            <span>
              {isFfmpegRunning
                ? 'Đang render video...'
                : 'Render video .MP4 bằng FFmpeg'}
            </span>
          </button>

          {ffmpegProgress.outputUrl && (
            <button
              type="button"
              onClick={onDownloadRenderedMp4}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 transition-colors whitespace-nowrap cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                Tải video .MP4 (
                {formatBytes(ffmpegProgress.outputSizeBytes ?? 0)})
              </span>
            </button>
          )}
        </div>

        {/* Rendered Video Preview */}
        {ffmpegProgress.outputUrl && (
          <div className="space-y-2 border-t border-slate-100 pt-3">
            <p className="text-xs font-medium text-slate-700">
              Xem trước video thành phẩm (đã ghép phụ đề
              {renderAudioMode !== 'original' && hasDubbedTrack
                ? ' & giọng đọc VieNeu-TTS'
                : ''}
              ):
            </p>
            <video
              src={ffmpegProgress.outputUrl}
              controls
              playsInline
              preload="metadata"
              className="aspect-video w-full rounded-lg bg-slate-950 object-contain"
            />
          </div>
        )}
      </div>
    </section>
  );
});

export default RenderDubbingPanel;
