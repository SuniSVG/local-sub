import type {
  InitProgressReport,
  WebWorkerMLCEngine,
} from '@mlc-ai/web-llm';
import type { DeepTranslatorModelId, SubtitleCue } from '@/types/subtitle';
import { sanitizeTranslatedText } from '@/lib/translators/text-cleaner';

export interface WebLlmRefineOptions {
  cues: SubtitleCue[];
  sourceLangName: string;
  targetLangName: string;
  modelId: DeepTranslatorModelId;
  hasShaderF16?: boolean;
  signal?: AbortSignal;
  onModelProgress?: (progressPct: number, message: string) => void;
  onBatchRefined?: (
    startIndex: number,
    refinedTexts: string[],
    completedCount: number,
    totalCount: number
  ) => void;
}

function resolveEffectiveWebLlmModelId(
  modelId: DeepTranslatorModelId,
  hasShaderF16?: boolean
): string {
  if (hasShaderF16 === false) {
    return modelId.replace('-q4f16_1-MLC', '-q4f32_1-MLC');
  }
  return modelId;
}

function stripThinkingTags(raw: string): string {
  return raw
    .replace(/<think>[\s\S]*?<\/think>/gi, '')
    .replace(/<think>[\s\S]*$/gi, '')
    .trim();
}

function parseNumberedTranslations(
  rawResponse: string,
  expectedCount: number
): Map<number, string> {
  const cleaned = stripThinkingTags(rawResponse);
  const result = new Map<number, string>();

  const lines = cleaned
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  for (const line of lines) {
    // Matches [1] ..., 1. ..., 1) ..., [1]: ...
    const match = line.match(/^(?:\[(\d+)\]|(\d+)[.)\]])\s*:?\s*(.+)$/);
    if (match) {
      const idx = parseInt(match[1] ?? match[2], 10);
      if (idx >= 1 && idx <= expectedCount) {
        const text = match[3].trim();
        if (text) {
          result.set(idx, text);
        }
      }
    }
  }

  return result;
}

class WebLlmWorkerManager {
  private worker: Worker | null = null;
  private engine: WebWorkerMLCEngine | null = null;
  private loadedModelId: string | null = null;
  private aborted = false;

  private ensureWorker(): Worker {
    if (!this.worker) {
      this.worker = new Worker(
        new URL('../../workers/webllm.worker.ts', import.meta.url),
        { type: 'module' }
      );
    }
    return this.worker;
  }

  public abort() {
    this.aborted = true;
    try {
      this.engine?.interruptGenerate();
    } catch {
      // ignore if engine idle
    }
  }

  public async unload(): Promise<void> {
    if (this.engine) {
      try {
        await this.engine.unload();
      } catch {
        // ignore
      }
      this.engine = null;
      this.loadedModelId = null;
    }
    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
    }
  }

  private async ensureEngine(
    effectiveModelId: string,
    onModelProgress?: (progressPct: number, message: string) => void
  ): Promise<WebWorkerMLCEngine> {
    const progressHandler = (report: InitProgressReport) => {
      const pct = Math.min(
        100,
        Math.max(0, Math.round((report.progress ?? 0) * 100))
      );
      onModelProgress?.(pct, report.text || `Đang nạp ${effectiveModelId}...`);
    };

    if (this.engine && this.loadedModelId === effectiveModelId) {
      onModelProgress?.(100, `Model ${effectiveModelId} đã sẵn sàng trên WebGPU`);
      return this.engine;
    }

    const worker = this.ensureWorker();
    if (!this.engine) {
      const { CreateWebWorkerMLCEngine } = await import('@mlc-ai/web-llm');
      this.engine = await CreateWebWorkerMLCEngine(worker, effectiveModelId, {
        initProgressCallback: progressHandler,
      });
      this.loadedModelId = effectiveModelId;
      return this.engine;
    }

    this.engine.setInitProgressCallback(progressHandler);
    await this.engine.reload(effectiveModelId);
    this.loadedModelId = effectiveModelId;
    return this.engine;
  }

  public async refineSubtitles(opts: WebLlmRefineOptions): Promise<string[]> {
    this.aborted = false;
    const {
      cues,
      sourceLangName,
      targetLangName,
      modelId,
      hasShaderF16,
      signal,
      onModelProgress,
      onBatchRefined,
    } = opts;

    const effectiveModelId = resolveEffectiveWebLlmModelId(
      modelId,
      hasShaderF16
    );
    const engine = await this.ensureEngine(effectiveModelId, onModelProgress);

    const results = cues.map((c) => c.translatedText || c.text);
    const BATCH_SIZE = 4;

    const systemPrompt = [
      '/no_think',
      `Bạn là biên dịch viên phụ đề chuyên nghiệp từ ${sourceLangName} sang ${targetLangName}.`,
      `Nhiệm vụ: hiệu đính bản dịch nháp (Draft) dựa trên câu gốc (Source) để câu văn tự nhiên, mượt mà, đúng ngữ cảnh và ngắn gọn chuẩn phụ đề.`,
      `Quy tắc bắt buộc:`,
      `- Trả lời ĐÚNG số thứ tự dạng [1] ..., [2] ... khớp từng dòng, không thêm lời giải thích.`,
      `- Tuyệt đối không lặp từ vô nghĩa, không thêm ký hiệu nốt nhạc ♪ hay ngoặc thừa.`,
    ].join('\n');

    for (let i = 0; i < cues.length; i += BATCH_SIZE) {
      if (this.aborted || signal?.aborted) {
        throw new Error('Đã dừng tác vụ hiệu đính WebLLM.');
      }

      const batch = cues.slice(i, i + BATCH_SIZE);
      const prevContext =
        i > 0
          ? `Ngữ cảnh câu trước đó: "${cues[i - 1].text}" → "${results[i - 1]}"\n\n`
          : '';

      const linesBlock = batch
        .map((c, idx) => {
          const draft = (c.draftTranslatedText || c.translatedText || '').trim();
          return `[${idx + 1}] Source: ${c.text}\nDraft: ${draft}`;
        })
        .join('\n\n');

      const userPrompt = `${prevContext}Hãy dịch & hiệu đính ${batch.length} dòng phụ đề sau sang ${targetLangName}:\n\n${linesBlock}`;

      const completion = await engine.chat.completions.create({
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
        temperature: 0.2,
        max_tokens: 512,
      });

      const rawText = completion.choices[0]?.message?.content ?? '';
      const parsed = parseNumberedTranslations(rawText, batch.length);

      const batchOut: string[] = [];
      for (let j = 0; j < batch.length; j++) {
        const candidate = parsed.get(j + 1);
        const fallback = batch[j].translatedText || batch[j].text;
        const cleaned = candidate
          ? sanitizeTranslatedText(candidate, batch[j].text)
          : fallback;
        const finalLine = cleaned || fallback;
        results[i + j] = finalLine;
        batchOut.push(finalLine);
      }

      const completed = Math.min(cues.length, i + batch.length);
      onBatchRefined?.(i, batchOut, completed, cues.length);
    }

    return results;
  }
}

export const webLlmWorkerClient = new WebLlmWorkerManager();
