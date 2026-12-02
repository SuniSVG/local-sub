import type { FFmpeg } from '@ffmpeg/ffmpeg';

export type RenderAudioMode = 'original' | 'mix' | 'dub-only';
export type RenderFontSize = 'sm' | 'md' | 'lg';
export type RenderSubPosition = 'bottom' | 'top';

export interface FfmpegRenderRequest {
  videoFile: File;
  srtContent: string;
  burnSubtitles: boolean;
  fontSize: RenderFontSize;
  position: RenderSubPosition;
  audioMode: RenderAudioMode;
  dubbedWav?: Uint8Array | null;
  onStatus?: (progress: number, message: string) => void;
}

export interface FfmpegRenderResult {
  blob: Blob;
  url: string;
  sizeBytes: number;
}

const FFMPEG_CORE_BASE =
  'https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.12.6/dist/umd';

async function fetchCoreBlobUrl(
  url: string,
  mimeType: string
): Promise<string> {
  if (typeof caches !== 'undefined') {
    const cache = await caches.open('ffmpeg-core-cache-v1');
    let res = await cache.match(url);
    if (!res) {
      const netRes = await fetch(url);
      if (!netRes.ok) {
        throw new Error(`Không thể tải FFmpeg core từ ${url}`);
      }
      await cache.put(url, netRes.clone());
      res = netRes;
    }
    const buf = await res.arrayBuffer();
    return URL.createObjectURL(new Blob([buf], { type: mimeType }));
  }
  const { toBlobURL } = await import('@ffmpeg/util');
  return toBlobURL(url, mimeType);
}

async function createFreshFFmpeg(
  onStatus?: (progress: number, message: string) => void
): Promise<FFmpeg> {
  const { FFmpeg: FFmpegClass } = await import('@ffmpeg/ffmpeg');
  const ffmpeg = new FFmpegClass();
  onStatus?.(5, 'Đang tải FFmpeg WebAssembly (~31 MB, lưu cache trình duyệt)...');

  const [coreURL, wasmURL] = await Promise.all([
    fetchCoreBlobUrl(`${FFMPEG_CORE_BASE}/ffmpeg-core.js`, 'text/javascript'),
    fetchCoreBlobUrl(`${FFMPEG_CORE_BASE}/ffmpeg-core.wasm`, 'application/wasm'),
  ]);

  try {
    await ffmpeg.load({ coreURL, wasmURL });
  } finally {
    URL.revokeObjectURL(coreURL);
    URL.revokeObjectURL(wasmURL);
  }
  return ffmpeg;
}

function getFileExtension(name: string): string {
  const match = name.toLowerCase().match(/\.([a-z0-9]+)$/);
  const ext = match?.[1] ?? 'mp4';
  return ['mp4', 'webm', 'mov', 'mkv', 'm4v', 'avi', 'mp3', 'wav', 'm4a'].includes(
    ext
  )
    ? ext
    : 'mp4';
}

export async function renderVideoWithFFmpeg(
  req: FfmpegRenderRequest
): Promise<FfmpegRenderResult> {
  const ffmpeg = await createFreshFFmpeg(req.onStatus);

  let lastEmitTs = 0;
  let lastPct = -1;
  const progressListener = ({ progress }: { progress: number }) => {
    const clamped = Math.min(1, Math.max(0, Number.isFinite(progress) ? progress : 0));
    const pct = Math.min(98, Math.max(15, Math.round(15 + clamped * 83)));
    const now = performance.now();
    if (pct !== lastPct && (now - lastEmitTs >= 250 || pct >= 98)) {
      lastEmitTs = now;
      lastPct = pct;
      req.onStatus?.(pct, `Đang render video bằng FFmpeg (${pct}%)...`);
    }
  };
  ffmpeg.on('progress', progressListener);

  const ext = getFileExtension(req.videoFile.name);
  const inputName = `input.${ext}`;
  const outputName = 'output.mp4';

  try {
    req.onStatus?.(8, 'Đang nạp video và font tiếng Việt vào bộ nhớ FFmpeg...');
    const videoBytes = new Uint8Array(await req.videoFile.arrayBuffer());
    await ffmpeg.writeFile(inputName, videoBytes);

    if (req.burnSubtitles) {
      const srtBytes = new TextEncoder().encode(req.srtContent);
      await ffmpeg.writeFile('subtitles.srt', srtBytes);

      const fontRes = await fetch('/fonts/NotoSans-Regular.ttf');
      if (!fontRes.ok) {
        throw new Error('Không thể tải font NotoSans-Regular.ttf để render phụ đề.');
      }
      const fontBytes = new Uint8Array(await fontRes.arrayBuffer());
      await ffmpeg.writeFile('NotoSans-Regular.ttf', fontBytes);
    }

    const hasDub =
      req.audioMode !== 'original' &&
      req.dubbedWav &&
      req.dubbedWav.byteLength > 44;

    if (hasDub && req.dubbedWav) {
      await ffmpeg.writeFile('dubbed.wav', req.dubbedWav);
    }

    const args: string[] = ['-i', inputName];
    if (hasDub) {
      args.push('-i', 'dubbed.wav');
    }

    const fontPx = req.fontSize === 'sm' ? 18 : req.fontSize === 'lg' ? 28 : 22;
    const alignment = req.position === 'top' ? 6 : 2;
    const marginV = req.position === 'top' ? 24 : 28;

    const vfSub = `subtitles=subtitles.srt:fontsdir=.:force_style='FontName=Noto Sans,FontSize=${fontPx},PrimaryColour=&H00FFFFFF,OutlineColour=&H00000000,BackColour=&H80000000,BorderStyle=3,Outline=1,Shadow=0,Alignment=${alignment},MarginV=${marginV}'`;

    if (hasDub) {
      if (req.audioMode === 'dub-only') {
        if (req.burnSubtitles) {
          args.push('-vf', vfSub);
        }
        args.push('-map', '0:v:0', '-map', '1:a:0');
      } else {
        // mix original audio (20%) + VieNeu TTS dubbing (100%)
        if (req.burnSubtitles) {
          args.push(
            '-filter_complex',
            `[0:v]${vfSub}[vout];[0:a]volume=0.20[a0];[1:a]volume=1.0[a1];[a0][a1]amix=inputs=2:duration=first:dropout_transition=2[aout]`,
            '-map',
            '[vout]',
            '-map',
            '[aout]'
          );
        } else {
          args.push(
            '-filter_complex',
            '[0:a]volume=0.20[a0];[1:a]volume=1.0[a1];[a0][a1]amix=inputs=2:duration=first:dropout_transition=2[aout]',
            '-map',
            '0:v:0',
            '-map',
            '[aout]'
          );
        }
      }
      args.push('-c:a', 'aac', '-b:a', '160k');
    } else {
      if (req.burnSubtitles) {
        args.push('-vf', vfSub);
      }
      args.push('-c:a', 'copy');
    }

    if (req.burnSubtitles) {
      args.push(
        '-c:v',
        'libx264',
        '-preset',
        'ultrafast',
        '-crf',
        '23',
        '-pix_fmt',
        'yuv420p'
      );
    } else {
      args.push('-c:v', 'copy');
    }

    args.push('-movflags', '+faststart', outputName);

    req.onStatus?.(15, 'Đang chạy FFmpeg ghép phụ đề & âm thanh...');
    const exitCode = await ffmpeg.exec(args);
    if (exitCode !== 0) {
      throw new Error(
        `FFmpeg kết thúc với mã ${exitCode}. Nếu video quá nặng hoặc codec âm thanh không tương thích MP4, thử chuyển sang chế độ Trộn lồng tiếng (AAC).`
      );
    }

    req.onStatus?.(99, 'Đang xuất tệp MP4 thành phẩm...');
    const outData = (await ffmpeg.readFile(outputName)) as Uint8Array;
    const copyBytes = new Uint8Array(outData.byteLength);
    copyBytes.set(outData);
    const blob = new Blob([copyBytes.buffer], { type: 'video/mp4' });
    const url = URL.createObjectURL(blob);

    return {
      blob,
      url,
      sizeBytes: blob.size,
    };
  } finally {
    ffmpeg.off('progress', progressListener);
    await Promise.allSettled([
      ffmpeg.deleteFile(inputName),
      ffmpeg.deleteFile('subtitles.srt'),
      ffmpeg.deleteFile('NotoSans-Regular.ttf'),
      ffmpeg.deleteFile('dubbed.wav'),
      ffmpeg.deleteFile(outputName),
    ]);
    // Immediately terminate FFmpeg WASM worker to reclaim hundreds of MBs of heap RAM
    try {
      ffmpeg.terminate();
    } catch {
      // ignore if already terminated
    }
  }
}
