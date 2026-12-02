'use client';

import React, { useMemo, useState } from 'react';
import {
  Search,
  Plus,
  Download,
  Copy,
  Check,
  Trash2,
  Play,
  Languages,
  FileText,
  Volume2,
  Loader2,
} from 'lucide-react';
import type {
  SubtitleCue,
  SubtitleDisplayMode,
  TranslatorProviderId,
} from '@/types/subtitle';
import { formatSrtTime } from '@/lib/subtitle-format';

interface SubtitleEditorPanelProps {
  cues: SubtitleCue[];
  activeCueId: string | null;
  displayMode: SubtitleDisplayMode;
  onDisplayModeChange: (mode: SubtitleDisplayMode) => void;
  onSeekTo: (seconds: number) => void;
  onUpdateCue: (id: string, patch: Partial<SubtitleCue>) => void;
  onDeleteCue: (id: string) => void;
  onAddCue: () => void;
  onRetranslateCue: (id: string) => Promise<void>;
  onSpeakCueVieNeu: (id: string) => Promise<void>;
  onExportSrt: () => void;
  onExportVtt: () => void;
  onCopyAll: () => Promise<void>;
  translatorId: TranslatorProviderId;
  isProcessing: boolean;
  isStreamingPartial: boolean;
  filteredHallucinationsCount: number;
}

interface SubtitleCueItemProps {
  cue: SubtitleCue;
  rowIndex: number;
  isActive: boolean;
  translatorId: TranslatorProviderId;
  isProcessing: boolean;
  isSpeaking: boolean;
  isRetranslating: boolean;
  onSeekTo: (seconds: number) => void;
  onUpdateCue: (id: string, patch: Partial<SubtitleCue>) => void;
  onDeleteCue: (id: string) => void;
  onSingleRetranslate: (id: string) => void;
  onSingleSpeak: (id: string) => void;
}

const SubtitleCueItem = React.memo(function SubtitleCueItem({
  cue,
  rowIndex,
  isActive,
  translatorId,
  isProcessing,
  isSpeaking,
  isRetranslating,
  onSeekTo,
  onUpdateCue,
  onDeleteCue,
  onSingleRetranslate,
  onSingleSpeak,
}: SubtitleCueItemProps) {
  return (
    <div
      className={`px-4 py-3 transition-colors ${
        isActive ? 'bg-blue-50/70' : 'hover:bg-slate-50/70'
      }`}
    >
      {/* Top Meta Row */}
      <div className="mb-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="font-mono text-[11px] font-semibold text-slate-400 tabular-nums">
            #{rowIndex + 1}
          </span>
          <button
            type="button"
            onClick={() => onSeekTo(cue.start)}
            title="Nhảy video tới mốc thời gian này"
            className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 font-mono text-[11px] font-medium text-blue-700 hover:bg-blue-100/70 tabular-nums transition-colors cursor-pointer"
          >
            <Play className="h-2.5 w-2.5 fill-current" aria-hidden="true" />
            <span>
              {formatSrtTime(cue.start).replace(',', '.')} →{' '}
              {formatSrtTime(cue.end).replace(',', '.')}
            </span>
          </button>
          {cue.refinedByLlm && (
            <span
              title={
                cue.draftTranslatedText
                  ? `Bản nháp Tầng 1: ${cue.draftTranslatedText}`
                  : undefined
              }
              className="text-[11px] text-blue-600 font-medium"
            >
              · Đã hiệu đính LLM
            </span>
          )}
          {cue.isEdited && (
            <span className="text-[11px] text-slate-500">· Đã sửa</span>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            disabled={isProcessing || isSpeaking}
            onClick={() => onSingleSpeak(cue.id)}
            title="Đọc thử câu này bằng VieNeu-TTS"
            className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-blue-600 disabled:opacity-40 transition-colors cursor-pointer"
          >
            {isSpeaking ? (
              <Loader2
                className="h-3.5 w-3.5 animate-spin text-blue-600"
                aria-hidden="true"
              />
            ) : (
              <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
            )}
          </button>
          {translatorId !== 'none' && (
            <button
              type="button"
              disabled={isProcessing || isRetranslating}
              onClick={() => onSingleRetranslate(cue.id)}
              title="Dịch lại câu này"
              className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-blue-600 disabled:opacity-40 transition-colors cursor-pointer"
            >
              <Languages className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
          <button
            type="button"
            disabled={isProcessing}
            onClick={() => onDeleteCue(cue.id)}
            title="Xóa dòng phụ đề này"
            className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600 disabled:opacity-40 transition-colors cursor-pointer"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Timing Fine-Tune + Text Inputs */}
      <div className="space-y-1.5">
        <div className="flex items-center gap-2 text-[11px] text-slate-500">
          <label className="flex items-center gap-1">
            <span>Bắt đầu (s):</span>
            <input
              type="number"
              step="0.1"
              min="0"
              value={cue.start}
              onChange={(e) => {
                const v = parseFloat(e.target.value);
                if (!Number.isNaN(v) && v >= 0) {
                  onUpdateCue(cue.id, {
                    start: v,
                    end: Math.max(cue.end, v + 0.2),
                    isEdited: true,
                  });
                }
              }}
              className="w-16 rounded border border-slate-200 bg-white px-1.5 py-0.5 font-mono text-[11px] text-slate-800 tabular-nums focus:border-blue-600 focus:outline-none"
            />
          </label>
          <label className="flex items-center gap-1">
            <span>Kết thúc (s):</span>
            <input
              type="number"
              step="0.1"
              min="0"
              value={cue.end}
              onChange={(e) => {
                const v = parseFloat(e.target.value);
                if (!Number.isNaN(v) && v > cue.start) {
                  onUpdateCue(cue.id, { end: v, isEdited: true });
                }
              }}
              className="w-16 rounded border border-slate-200 bg-white px-1.5 py-0.5 font-mono text-[11px] text-slate-800 tabular-nums focus:border-blue-600 focus:outline-none"
            />
          </label>
        </div>

        {/* Original text */}
        <div>
          <textarea
            rows={2}
            value={cue.text}
            aria-label={`Nội dung gốc câu ${rowIndex + 1}`}
            onChange={(e) =>
              onUpdateCue(cue.id, {
                text: e.target.value,
                isEdited: true,
              })
            }
            className="w-full resize-none rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs leading-relaxed text-slate-800 focus:border-blue-600 focus:outline-none"
          />
        </div>

        {/* Translated text */}
        {translatorId !== 'none' && (
          <div>
            <textarea
              rows={2}
              value={cue.translatedText ?? ''}
              placeholder="Chờ dịch hoặc nhập bản dịch thủ công..."
              aria-label={`Bản dịch câu ${rowIndex + 1}`}
              onChange={(e) =>
                onUpdateCue(cue.id, {
                  translatedText: e.target.value,
                  isEdited: true,
                })
              }
              className="w-full resize-none rounded-lg border border-slate-200 bg-slate-50/70 px-2.5 py-1.5 text-xs font-medium leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:bg-white focus:outline-none"
            />
          </div>
        )}

        {cue.ttsAudioUrl && (
          <audio
            src={cue.ttsAudioUrl}
            controls
            preload="metadata"
            className="h-7 w-full pt-0.5"
          />
        )}
      </div>
    </div>
  );
});

const SubtitleEditorPanel = React.memo(function SubtitleEditorPanel({
  cues,
  activeCueId,
  displayMode,
  onDisplayModeChange,
  onSeekTo,
  onUpdateCue,
  onDeleteCue,
  onAddCue,
  onRetranslateCue,
  onSpeakCueVieNeu,
  onExportSrt,
  onExportVtt,
  onCopyAll,
  translatorId,
  isProcessing,
  isStreamingPartial,
  filteredHallucinationsCount,
}: SubtitleEditorPanelProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [copied, setCopied] = useState(false);
  const [retranslatingId, setRetranslatingId] = useState<string | null>(null);
  const [speakingId, setSpeakingId] = useState<string | null>(null);

  const filteredCues = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return cues;
    return cues.filter(
      (c) =>
        c.text.toLowerCase().includes(q) ||
        (c.translatedText ?? '').toLowerCase().includes(q)
    );
  }, [cues, searchQuery]);

  const editedCount = useMemo(
    () => cues.filter((c) => c.isEdited).length,
    [cues]
  );

  const handleCopy = async () => {
    await onCopyAll();
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleSingleRetranslate = async (id: string) => {
    setRetranslatingId(id);
    try {
      await onRetranslateCue(id);
    } finally {
      setRetranslatingId(null);
    }
  };

  const handleSingleSpeak = async (id: string) => {
    setSpeakingId(id);
    try {
      await onSpeakCueVieNeu(id);
    } finally {
      setSpeakingId(null);
    }
  };

  return (
    <section
      aria-label="Trình chỉnh sửa và xuất phụ đề"
      className="flex flex-col rounded-xl border border-slate-200 bg-white overflow-hidden"
    >
      {/* Editor Header & Export Actions */}
      <div className="border-b border-slate-200 px-5 py-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Danh sách phụ đề
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
              {cues.length} câu
              {editedCount > 0 && ` · ${editedCount} câu đã sửa`}
              {filteredHallucinationsCount > 0 &&
                ` · Đã lọc ${filteredHallucinationsCount} đoạn nhiễu`}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={onAddCue}
              disabled={isProcessing}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 transition-colors whitespace-nowrap cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Thêm câu</span>
            </button>

            <button
              type="button"
              disabled={cues.length === 0}
              onClick={handleCopy}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 transition-colors whitespace-nowrap cursor-pointer"
            >
              {copied ? (
                <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
              ) : (
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>{copied ? 'Đã chép' : 'Sao chép'}</span>
            </button>

            <button
              type="button"
              disabled={cues.length === 0}
              onClick={onExportSrt}
              className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:bg-slate-200 disabled:text-slate-500 transition-colors whitespace-nowrap cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>.SRT</span>
            </button>

            <button
              type="button"
              disabled={cues.length === 0}
              onClick={onExportVtt}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-900 hover:bg-slate-50 disabled:opacity-40 transition-colors whitespace-nowrap cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>.VTT</span>
            </button>
          </div>
        </div>

        {/* Search & Export Scope Filter */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[180px]">
            <Search
              className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm nhanh nội dung phụ đề..."
              className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:bg-white focus:outline-none"
            />
          </div>

          <div
            role="group"
            aria-label="Phạm vi xuất và hiển thị"
            className="inline-flex items-center rounded-lg bg-slate-100 p-0.5"
          >
            <button
              type="button"
              onClick={() => onDisplayModeChange('bilingual')}
              className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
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
              className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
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
              className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                displayMode === 'original'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Bản gốc
            </button>
          </div>
        </div>
      </div>

      {/* Cue List Body */}
      <div className="studio-scroll max-h-[680px] min-h-[300px] overflow-y-auto divide-y divide-slate-100">
        {cues.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
            {isStreamingPartial ? (
              <div className="w-full max-w-sm space-y-3">
                <div className="h-14 animate-pulse rounded-lg bg-slate-100" />
                <div className="h-14 animate-pulse rounded-lg bg-slate-100" />
                <div className="h-14 animate-pulse rounded-lg bg-slate-100" />
                <p className="text-xs text-slate-500">
                  Đang nhận dạng âm thanh trong Web Worker...
                </p>
              </div>
            ) : (
              <>
                <FileText
                  className="mb-3 h-8 w-8 text-slate-300"
                  aria-hidden="true"
                />
                <p className="text-sm font-medium text-slate-700">
                  Chưa có dòng phụ đề nào
                </p>
                <p className="mt-1 max-w-xs text-xs leading-relaxed text-slate-500">
                  Chọn tệp video ở khung bên trái và nhấn &ldquo;Bắt đầu tạo phụ
                  đề&rdquo;. Bạn có thể sửa trực tiếp từng câu, đọc thử bằng
                  VieNeu-TTS hoặc render MP4.
                </p>
              </>
            )}
          </div>
        ) : filteredCues.length === 0 ? (
          <div className="px-6 py-12 text-center text-xs text-slate-500">
            Không tìm thấy dòng phụ đề nào khớp với &ldquo;{searchQuery}&rdquo;.
          </div>
        ) : (
          filteredCues.map((cue, idx) => (
            <SubtitleCueItem
              key={cue.id}
              cue={cue}
              rowIndex={idx}
              isActive={cue.id === activeCueId}
              translatorId={translatorId}
              isProcessing={isProcessing}
              isSpeaking={speakingId === cue.id}
              isRetranslating={retranslatingId === cue.id}
              onSeekTo={onSeekTo}
              onUpdateCue={onUpdateCue}
              onDeleteCue={onDeleteCue}
              onSingleRetranslate={(id) => void handleSingleRetranslate(id)}
              onSingleSpeak={(id) => void handleSingleSpeak(id)}
            />
          ))
        )}
      </div>
    </section>
  );
});

export default SubtitleEditorPanel;
