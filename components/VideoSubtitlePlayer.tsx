'use client';

import React, { useRef, useState } from 'react';
import {
  Film,
  Music,
  Upload,
  FolderOpen,
  ShieldCheck,
  Subtitles,
} from 'lucide-react';
import type {
  SubtitleCue,
  SubtitleDisplayMode,
  VideoMediaInfo,
} from '@/types/subtitle';
import { formatBytes, formatTimeDisplay } from '@/lib/subtitle-format';

interface VideoSubtitlePlayerProps {
  videoUrl: string | null;
  mediaInfo: VideoMediaInfo | null;
  activeCue: SubtitleCue | null;
  displayMode: SubtitleDisplayMode;
  onDisplayModeChange: (mode: SubtitleDisplayMode) => void;
  videoRef: React.RefObject<HTMLVideoElement | null>;
  onTimeUpdate: (time: number) => void;
  onFileSelected: (file: File) => void;
  onTriggerUpload: () => void;
  isProcessing: boolean;
}

const VideoSubtitlePlayer = React.memo(function VideoSubtitlePlayer({
  videoUrl,
  mediaInfo,
  activeCue,
  displayMode,
  onDisplayModeChange,
  videoRef,
  onTimeUpdate,
  onFileSelected,
  onTriggerUpload,
  isProcessing,
}: VideoSubtitlePlayerProps) {
  const [isDragging, setIsDragging] = useState(false);
  const [overlaySize, setOverlaySize] = useState<'sm' | 'md' | 'lg'>('md');
  const dragCounter = useRef(0);

  const handleDragEnter = (e: React.DragEvent) => {
    e.preventDefault();
    dragCounter.current += 1;
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    dragCounter.current -= 1;
    if (dragCounter.current <= 0) {
      setIsDragging(false);
      dragCounter.current = 0;
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    dragCounter.current = 0;
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      onFileSelected(file);
    }
  };

  const overlaySizeClass =
    overlaySize === 'sm'
      ? 'text-xs sm:text-sm'
      : overlaySize === 'lg'
        ? 'text-base sm:text-xl'
        : 'text-sm sm:text-base';

  return (
    <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
      {!videoUrl ? (
        <div
          onDragEnter={handleDragEnter}
          onDragLeave={handleDragLeave}
          onDragOver={handleDragOver}
          onDrop={handleDrop}
          className={`flex min-h-[380px] flex-col items-center justify-center p-8 text-center transition-colors ${
            isDragging
              ? 'bg-blue-50/70 border-2 border-dashed border-blue-500'
              : 'bg-slate-50/60'
          }`}
        >
          <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700">
            <Film className="h-6 w-6" aria-hidden="true" />
          </div>
          <h2 className="font-display text-lg font-semibold text-slate-900">
            Kéo thả video vào đây để bắt đầu
          </h2>
          <p className="mt-1.5 max-w-md text-sm leading-relaxed text-slate-600">
            Hỗ trợ MP4, WebM, MOV, MKV hoặc file âm thanh MP3, WAV, M4A. Âm thanh
            được tách và nhận dạng ngay trên trình duyệt.
          </p>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={onTriggerUpload}
              className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 transition-colors cursor-pointer"
            >
              <Upload className="h-4 w-4" aria-hidden="true" />
              <span>Chọn tệp từ máy tính</span>
            </button>
          </div>

          <div className="mt-6 flex items-center gap-2 text-xs text-slate-500">
            <ShieldCheck className="h-4 w-4 text-emerald-600 shrink-0" aria-hidden="true" />
            <span>
              Không tải video lên máy chủ · Xử lý 100% trong bộ nhớ trình duyệt
            </span>
          </div>
        </div>
      ) : (
        <div>
          {/* Dark Cinema Video Stage with Measured Scrim Subtitle Overlay */}
          <div
            onDragEnter={handleDragEnter}
            onDragLeave={handleDragLeave}
            onDragOver={handleDragOver}
            onDrop={handleDrop}
            className="relative bg-slate-950 aspect-video w-full overflow-hidden"
          >
            {mediaInfo?.isAudioOnly ? (
              <div className="flex h-full w-full flex-col items-center justify-center p-6 text-slate-200">
                <Music className="mb-3 h-10 w-10 text-slate-400" aria-hidden="true" />
                <p className="text-sm font-medium text-slate-200 truncate max-w-md">
                  {mediaInfo.name}
                </p>
                <audio
                  ref={videoRef as React.RefObject<HTMLAudioElement>}
                  src={videoUrl}
                  controls
                  onTimeUpdate={(e) => onTimeUpdate(e.currentTarget.currentTime)}
                  className="mt-5 w-full max-w-lg"
                />
              </div>
            ) : (
              <video
                ref={videoRef}
                src={videoUrl}
                controls
                playsInline
                onTimeUpdate={(e) => onTimeUpdate(e.currentTarget.currentTime)}
                className="h-full w-full object-contain"
              />
            )}

            {/* Drag overlay when swapping file */}
            {isDragging && (
              <div className="absolute inset-0 z-20 flex items-center justify-center bg-slate-950/80 border-2 border-dashed border-blue-400 text-white">
                <p className="text-sm font-semibold">
                  Thả video mới để thay thế tệp hiện tại
                </p>
              </div>
            )}

            {/* Live Synchronized Subtitle Overlay */}
            {activeCue && (
              <div
                aria-live="polite"
                className="pointer-events-none absolute inset-x-0 bottom-12 z-10 flex flex-col items-center px-4 text-center"
              >
                <div className="max-w-[90%] rounded-lg bg-slate-950/90 px-4 py-2 text-white shadow-sm">
                  {displayMode === 'bilingual' && (
                    <>
                      {activeCue.translatedText &&
                      activeCue.translatedText !== activeCue.text ? (
                        <>
                          <p
                            className={`font-semibold leading-snug text-white ${overlaySizeClass}`}
                          >
                            {activeCue.translatedText}
                          </p>
                          <p className="mt-0.5 text-xs sm:text-sm text-slate-300 leading-snug">
                            {activeCue.text}
                          </p>
                        </>
                      ) : (
                        <p
                          className={`font-semibold leading-snug text-white ${overlaySizeClass}`}
                        >
                          {activeCue.text}
                        </p>
                      )}
                    </>
                  )}
                  {displayMode === 'translated' && (
                    <p
                      className={`font-semibold leading-snug text-white ${overlaySizeClass}`}
                    >
                      {activeCue.translatedText || activeCue.text}
                    </p>
                  )}
                  {displayMode === 'original' && (
                    <p
                      className={`font-semibold leading-snug text-white ${overlaySizeClass}`}
                    >
                      {activeCue.text}
                    </p>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Video Metadata & Overlay Controls Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-white px-4 py-3">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 min-w-0">
              <span className="font-semibold text-slate-900 truncate max-w-[220px]">
                {mediaInfo?.name}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                {formatBytes(mediaInfo?.sizeBytes ?? 0)}
              </span>
              {mediaInfo && mediaInfo.duration > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">
                    {formatTimeDisplay(mediaInfo.duration)}
                  </span>
                </>
              )}
              {mediaInfo?.originalSampleRate && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">
                    {Math.round(mediaInfo.originalSampleRate / 1000)}kHz → Mono 16kHz
                  </span>
                </>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {/* Subtitle Overlay Display Mode Switch */}
              <div
                role="group"
                aria-label="Chế độ hiển thị phụ đề trên video"
                className="inline-flex items-center rounded-lg bg-slate-100 p-0.5"
              >
                <button
                  type="button"
                  onClick={() => onDisplayModeChange('bilingual')}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    displayMode === 'bilingual'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Song ngữ
                </button>
                <button
                  type="button"
                  onClick={() => onDisplayModeChange('translated')}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    displayMode === 'translated'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Bản dịch
                </button>
                <button
                  type="button"
                  onClick={() => onDisplayModeChange('original')}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    displayMode === 'original'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Bản gốc
                </button>
              </div>

              {/* Font size cycle button */}
              <button
                type="button"
                onClick={() =>
                  setOverlaySize((prev) =>
                    prev === 'sm' ? 'md' : prev === 'md' ? 'lg' : 'sm'
                  )
                }
                title="Đổi cỡ chữ phụ đề trên video"
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap cursor-pointer"
              >
                <Subtitles className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                <span>
                  Cỡ {overlaySize === 'sm' ? 'Nhỏ' : overlaySize === 'lg' ? 'Lớn' : 'Vừa'}
                </span>
              </button>

              <button
                type="button"
                disabled={isProcessing}
                onClick={onTriggerUpload}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 transition-colors whitespace-nowrap cursor-pointer"
              >
                <FolderOpen className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                <span>Đổi tệp</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
});

export default VideoSubtitlePlayer;
