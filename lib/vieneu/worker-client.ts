export interface VieNeuInitCallbacks {
  onProgress?: (progress: number, message: string) => void;
  onReady?: () => void;
}

class VieNeuWorkerManager {
  private worker: Worker | null = null;
  private counter = 0;

  private ensureWorker(): Worker {
    if (!this.worker) {
      this.worker = new Worker(
        new URL('../../workers/vieneu.worker.ts', import.meta.url),
        { type: 'module' }
      );
    }
    return this.worker;
  }

  public abort() {
    this.worker?.postMessage({ type: 'abort' });
  }

  public async init(callbacks?: VieNeuInitCallbacks): Promise<void> {
    const worker = this.ensureWorker();
    const requestId = `vn-init-${++this.counter}-${Date.now()}`;

    return new Promise((resolve, reject) => {
      const handler = (event: MessageEvent) => {
        const msg = event.data;
        if (!msg || msg.requestId !== requestId) return;
        if (msg.type === 'vieneu-model-progress') {
          callbacks?.onProgress?.(msg.progress ?? 0, msg.message ?? '');
        } else if (msg.type === 'vieneu-model-ready') {
          callbacks?.onReady?.();
        } else if (msg.type === 'init-complete') {
          worker.removeEventListener('message', handler);
          worker.removeEventListener('error', errHandler);
          resolve();
        } else if (msg.type === 'error') {
          worker.removeEventListener('message', handler);
          worker.removeEventListener('error', errHandler);
          reject(new Error(msg.message || 'Lỗi khởi tạo VieNeu-TTS.'));
        }
      };

      const errHandler = (err: ErrorEvent) => {
        worker.removeEventListener('message', handler);
        worker.removeEventListener('error', errHandler);
        reject(new Error(err.message || 'VieNeu Web Worker gặp sự cố.'));
      };

      worker.addEventListener('message', handler);
      worker.addEventListener('error', errHandler);
      worker.postMessage({ type: 'init', requestId });
    });
  }

  public async synthesize(
    params: {
      text: string;
      refCodes: Int32Array;
      numRefFrames: number;
      speakerEmb: Float32Array;
    },
    callbacks?: VieNeuInitCallbacks
  ): Promise<Float32Array> {
    const worker = this.ensureWorker();
    const requestId = `vn-syn-${++this.counter}-${Date.now()}`;

    return new Promise((resolve, reject) => {
      const handler = (event: MessageEvent) => {
        const msg = event.data;
        if (!msg || msg.requestId !== requestId) return;
        if (msg.type === 'vieneu-model-progress') {
          callbacks?.onProgress?.(msg.progress ?? 0, msg.message ?? '');
        } else if (msg.type === 'vieneu-model-ready') {
          callbacks?.onReady?.();
        } else if (msg.type === 'synthesize-complete') {
          worker.removeEventListener('message', handler);
          worker.removeEventListener('error', errHandler);
          resolve(msg.pcm as Float32Array);
        } else if (msg.type === 'error') {
          worker.removeEventListener('message', handler);
          worker.removeEventListener('error', errHandler);
          reject(new Error(msg.message || 'Lỗi khi tổng hợp VieNeu-TTS.'));
        }
      };

      const errHandler = (err: ErrorEvent) => {
        worker.removeEventListener('message', handler);
        worker.removeEventListener('error', errHandler);
        reject(new Error(err.message || 'VieNeu Web Worker gặp sự cố.'));
      };

      worker.addEventListener('message', handler);
      worker.addEventListener('error', errHandler);
      worker.postMessage({
        type: 'synthesize',
        requestId,
        payload: params,
      });
    });
  }
}

export const vieNeuWorkerClient = new VieNeuWorkerManager();
