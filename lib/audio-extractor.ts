export interface ExtractedAudioResult {
  pcm: Float32Array;
  duration: number;
  originalSampleRate: number;
  originalChannels: number;
}

const TARGET_SAMPLE_RATE = 16000;

/**
 * Decodes audio track from a local video/audio File completely inside the browser,
 * downmixes to mono, and resamples to 16kHz Float32Array required by Whisper.
 */
export async function extractAudioMono16k(
  file: File,
  onProgress?: (percent: number, message: string) => void
): Promise<ExtractedAudioResult> {
  onProgress?.(5, 'Đang đọc dữ liệu tệp video trong bộ nhớ trình duyệt...');

  const arrayBuffer = await file.arrayBuffer();
  onProgress?.(25, 'Đang giải mã luồng âm thanh gốc...');

  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext })
      .webkitAudioContext;

  if (!AudioCtx) {
    throw new Error('Trình duyệt không hỗ trợ Web Audio API.');
  }

  const audioCtx = new AudioCtx();
  let decodedBuffer: AudioBuffer;
  try {
    decodedBuffer = await audioCtx.decodeAudioData(arrayBuffer);
  } catch {
    await audioCtx.close().catch(() => undefined);
    throw new Error(
      'Không thể giải mã âm thanh từ tệp này. Hãy đảm bảo video có luồng âm thanh hợp lệ (MP4, WebM, MOV, MP3, WAV).'
    );
  }

  const duration = decodedBuffer.duration;
  const originalSampleRate = decodedBuffer.sampleRate;
  const originalChannels = decodedBuffer.numberOfChannels;

  await audioCtx.close().catch(() => undefined);

  onProgress?.(55, 'Đang chuyển đổi về chuẩn Mono 16kHz cho Whisper...');

  const targetLength = Math.max(1, Math.ceil(duration * TARGET_SAMPLE_RATE));
  const offlineCtx = new OfflineAudioContext(
    1,
    targetLength,
    TARGET_SAMPLE_RATE
  );

  const source = offlineCtx.createBufferSource();
  source.buffer = decodedBuffer;
  source.connect(offlineCtx.destination);
  source.start(0);

  const renderedBuffer = await offlineCtx.startRendering();
  onProgress?.(90, 'Đang hoàn tất bộ đệm âm thanh 16kHz...');

  // Copy channel 0 into a standalone Float32Array so decodedBuffer can be GC'd
  const channelData = renderedBuffer.getChannelData(0);
  const pcm = new Float32Array(channelData.length);
  pcm.set(channelData);

  onProgress?.(100, 'Tách âm thanh Mono 16kHz hoàn tất.');

  return {
    pcm,
    duration,
    originalSampleRate,
    originalChannels,
  };
}
