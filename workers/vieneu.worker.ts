/// <reference lib="webworker" />

import * as ort from 'onnxruntime-web';
import { AutoTokenizer, env, type PreTrainedTokenizer } from '@huggingface/transformers';
import { SeaG2pEngine } from '@/lib/vieneu/g2p';

env.allowLocalModels = false;
env.useBrowserCache = true;

ort.env.wasm.wasmPaths =
  'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.31.0-dev.20260914-8d85527a0/dist/';
ort.env.wasm.numThreads = 1;

const BASE_URL =
  'https://huggingface.co/duyquangnvx/vieneu-tts-web-models/resolve/c3fe98565640296486283321628a0da3b27b5cc5';
const CACHE_NAME = 'vieneu-v3-turbo-web-c3fe9856';

interface InitRequest {
  type: 'init';
  requestId: string;
}

interface SynthesizeRequest {
  type: 'synthesize';
  requestId: string;
  payload: {
    text: string;
    refCodes: Int32Array;
    numRefFrames: number;
    speakerEmb: Float32Array;
  };
}

interface AbortRequest {
  type: 'abort';
}

type VieNeuWorkerMessage = InitRequest | SynthesizeRequest | AbortRequest;

interface HeadsMetaItem {
  offset: number;
  shape: number[];
  dtype: string;
}

interface HeadsMeta {
  text_emb: HeadsMetaItem;
  xvec_w: HeadsMetaItem;
  xvec_b: HeadsMetaItem;
  xvec_ln_w: HeadsMetaItem;
  xvec_ln_b: HeadsMetaItem;
  xvec_ln_eps: number;
}

interface VieNeuConfig {
  n_vq: number;
  hidden_size: number;
  num_hidden_layers: number;
  local_num_hidden_layers: number;
  local_num_attention_heads: number;
  audio_pad_token_id: number;
  text_prompt_start_token_id: number;
  text_prompt_end_token_id: number;
  speech_generation_start_token_id: number;
  speech_generation_end_token_id: number;
  audio_ref_slot_token_id: number;
  default_style_token_id: number;
  text_vocab_size: number;
}

interface VieNeuEngineState {
  cfg: VieNeuConfig;
  tokenizer: PreTrainedTokenizer;
  g2p: SeaG2pEngine;
  textEmb: Float32Array;
  xvecW: Float32Array;
  xvecB: Float32Array;
  xvecLnW: Float32Array;
  xvecLnB: Float32Array;
  xvecLnEps: number;
  sessPre: ort.InferenceSession;
  sessDec: ort.InferenceSession;
  sessAc: ort.InferenceSession;
  sessCodec: ort.InferenceSession;
  textHead: ort.InferenceSession;
  audioHeads: ort.InferenceSession[];
}

let engine: VieNeuEngineState | null = null;
let initPromise: Promise<VieNeuEngineState> | null = null;
let abortRequested = false;

async function fetchCachedBuffer(
  filename: string,
  onProgress?: (loaded: number, total: number) => void
): Promise<ArrayBuffer> {
  const url = `${BASE_URL}/${filename}`;
  if (typeof caches !== 'undefined') {
    const cache = await caches.open(CACHE_NAME);
    const cached = await cache.match(url);
    if (cached) {
      const buf = await cached.arrayBuffer();
      onProgress?.(buf.byteLength, buf.byteLength);
      return buf;
    }
    const res = await fetch(url, { mode: 'cors' });
    if (!res.ok) {
      throw new Error(`Không tải được ${filename} (HTTP ${res.status})`);
    }
    const total = Number(res.headers.get('content-length') || 0);
    if (!res.body || total <= 0) {
      const buf = await res.arrayBuffer();
      await cache.put(
        url,
        new Response(buf, {
          headers: {
            'Content-Type':
              res.headers.get('content-type') || 'application/octet-stream',
          },
        })
      );
      onProgress?.(buf.byteLength, buf.byteLength);
      return buf;
    }

    const reader = res.body.getReader();
    const chunks: Uint8Array[] = [];
    let loaded = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        chunks.push(value);
        loaded += value.byteLength;
        onProgress?.(loaded, total);
      }
    }
    const merged = new Uint8Array(loaded);
    let offset = 0;
    for (const c of chunks) {
      merged.set(c, offset);
      offset += c.byteLength;
    }
    await cache.put(
      url,
      new Response(merged.buffer, {
        headers: {
          'Content-Type':
            res.headers.get('content-type') || 'application/octet-stream',
        },
      })
    );
    return merged.buffer;
  }

  const res = await fetch(url, { mode: 'cors' });
  if (!res.ok) throw new Error(`Không tải được ${filename}`);
  return res.arrayBuffer();
}

async function ensureEngine(requestId: string): Promise<VieNeuEngineState> {
  if (engine) return engine;
  if (initPromise) return initPromise;

  initPromise = (async () => {
    const report = (pct: number, message: string) => {
      self.postMessage({
        type: 'vieneu-model-progress',
        requestId,
        progress: Math.min(99, Math.max(1, Math.round(pct))),
        message,
      });
    };

    report(2, 'Đang tải cấu hình & tokenizer VieNeu-TTS v3...');
    const [cfgBuf, headsJsonBuf, headsBinBuf, tokenizer] = await Promise.all([
      fetchCachedBuffer('config.json'),
      fetchCachedBuffer('heads_small.json'),
      fetchCachedBuffer('heads_small.bin'),
      AutoTokenizer.from_pretrained('duyquangnvx/vieneu-tts-web-models', {
        revision: 'c3fe98565640296486283321628a0da3b27b5cc5',
      }),
    ]);

    const dec = new TextDecoder();
    const cfg = JSON.parse(dec.decode(cfgBuf)) as VieNeuConfig;
    const headsMeta = JSON.parse(dec.decode(headsJsonBuf)) as HeadsMeta;

    const sliceF32 = (item: HeadsMetaItem): Float32Array => {
      const len = item.shape.reduce((a, b) => a * b, 1);
      return new Float32Array(headsBinBuf.slice(item.offset, item.offset + len * 4));
    };

    const textEmb = sliceF32(headsMeta.text_emb);
    const xvecW = sliceF32(headsMeta.xvec_w);
    const xvecB = sliceF32(headsMeta.xvec_b);
    const xvecLnW = sliceF32(headsMeta.xvec_ln_w);
    const xvecLnB = sliceF32(headsMeta.xvec_ln_b);

    report(12, 'Đang tải từ điển phát âm tiếng Việt (sea_g2p.bin)...');
    const g2pBuf = await fetchCachedBuffer('sea_g2p.bin', (loaded, total) => {
      if (total > 0) {
        report(12 + (loaded / total) * 20, 'Đang tải từ điển phát âm sea_g2p...');
      }
    });
    const g2p = new SeaG2pEngine(g2pBuf);

    report(34, 'Đang tải trọng số VieNeu-TTS backbone (~104 MB)...');
    const backboneDataBuf = await fetchCachedBuffer(
      'vieneu_backbone_shared.data',
      (loaded, total) => {
        if (total > 0) {
          report(
            34 + (loaded / total) * 28,
            `Đang tải VieNeu backbone (${Math.round(loaded / 1048576)}/${Math.round(
              total / 1048576
            )} MB)...`
          );
        }
      }
    );
    const backboneData = new Uint8Array(backboneDataBuf);

    report(63, 'Đang tải MOSS Audio Codec (~44 MB)...');
    const codecDataBuf = await fetchCachedBuffer(
      'moss_audio_tokenizer_decode_shared.data',
      (loaded, total) => {
        if (total > 0) {
          report(
            63 + (loaded / total) * 15,
            `Đang tải MOSS Audio Codec (${Math.round(loaded / 1048576)}/${Math.round(
              total / 1048576
            )} MB)...`
          );
        }
      }
    );
    const codecData = new Uint8Array(codecDataBuf);

    report(80, 'Đang khởi tạo đồ thị ONNX trong trình duyệt...');
    const [preBuf, decBuf, acBuf, codecDecBuf, textHeadBuf] = await Promise.all([
      fetchCachedBuffer('vieneu_prefill.onnx'),
      fetchCachedBuffer('vieneu_decode_step.onnx'),
      fetchCachedBuffer('vieneu_acoustic_cached.onnx'),
      fetchCachedBuffer('moss_audio_tokenizer_decode_full.onnx'),
      fetchCachedBuffer('text_head_gather.onnx'),
    ]);

    const headBufs: ArrayBuffer[] = [];
    for (let i = 0; i < cfg.n_vq; i++) {
      headBufs.push(await fetchCachedBuffer(`audio_head_${i}.onnx`));
    }

    const wasmOpts: ort.InferenceSession.SessionOptions = {
      executionProviders: ['wasm'],
    };

    const [sessPre, sessDec, sessAc, sessCodec, textHead, ...audioHeads] =
      await Promise.all([
        ort.InferenceSession.create(new Uint8Array(preBuf), {
          ...wasmOpts,
          externalData: [
            { path: 'vieneu_backbone_shared.data', data: backboneData },
          ],
        }),
        ort.InferenceSession.create(new Uint8Array(decBuf), {
          ...wasmOpts,
          externalData: [
            { path: 'vieneu_backbone_shared.data', data: backboneData },
          ],
        }),
        ort.InferenceSession.create(new Uint8Array(acBuf), {
          ...wasmOpts,
          externalData: [
            { path: 'vieneu_backbone_shared.data', data: backboneData },
          ],
        }),
        ort.InferenceSession.create(new Uint8Array(codecDecBuf), {
          ...wasmOpts,
          externalData: [
            {
              path: 'moss_audio_tokenizer_decode_shared.data',
              data: codecData,
            },
          ],
        }),
        ort.InferenceSession.create(new Uint8Array(textHeadBuf), wasmOpts),
        ...headBufs.map((b) =>
          ort.InferenceSession.create(new Uint8Array(b), wasmOpts)
        ),
      ]);

    const state: VieNeuEngineState = {
      cfg,
      tokenizer,
      g2p,
      textEmb,
      xvecW,
      xvecB,
      xvecLnW,
      xvecLnB,
      xvecLnEps: headsMeta.xvec_ln_eps,
      sessPre,
      sessDec,
      sessAc,
      sessCodec,
      textHead,
      audioHeads,
    };

    engine = state;
    self.postMessage({
      type: 'vieneu-model-ready',
      requestId,
    });
    return state;
  })();

  try {
    return await initPromise;
  } catch (err) {
    initPromise = null;
    throw err;
  }
}

function computeSpeakerAnchor(
  st: VieNeuEngineState,
  speakerEmb: Float32Array
): Float32Array {
  const H = st.cfg.hidden_size;
  const D = speakerEmb.length;
  const out = new Float32Array(H);

  for (let i = 0; i < H; i++) {
    let sum = st.xvecB[i];
    const rowOff = i * D;
    for (let j = 0; j < D; j++) {
      sum += speakerEmb[j] * st.xvecW[rowOff + j];
    }
    out[i] = sum;
  }

  let mean = 0;
  for (let i = 0; i < H; i++) mean += out[i];
  mean /= H;

  let variance = 0;
  for (let i = 0; i < H; i++) {
    const diff = out[i] - mean;
    variance += diff * diff;
  }
  variance /= H;
  const invStd = 1 / Math.sqrt(variance + st.xvecLnEps);

  for (let i = 0; i < H; i++) {
    out[i] = ((out[i] - mean) * invStd) * st.xvecLnW[i] + st.xvecLnB[i];
  }
  return out;
}

async function embedRows(
  st: VieNeuEngineState,
  rows: Int32Array,
  numRows: number,
  anchor: Float32Array
): Promise<Float32Array> {
  const H = st.cfg.hidden_size;
  const cols = st.cfg.n_vq + 1;
  const pad = st.cfg.audio_pad_token_id;
  const emb = new Float32Array(numRows * H);

  // Add text_emb + speaker anchor
  for (let t = 0; t < numRows; t++) {
    const textId = rows[t * cols];
    const srcOff = textId * H;
    const dstOff = t * H;
    for (let d = 0; d < H; d++) {
      emb[dstOff + d] = st.textEmb[srcOff + d] + anchor[d];
    }
  }

  const zeroVec = new ort.Tensor('float32', new Float32Array(H), [1, H]);

  // Add audio embeddings per codebook channel via audio_head_ch.onnx embT output
  for (let ch = 0; ch < st.cfg.n_vq; ch++) {
    const validRowIndices: number[] = [];
    const validCodes: number[] = [];
    for (let t = 0; t < numRows; t++) {
      const code = rows[t * cols + ch + 1];
      if (code !== pad) {
        validRowIndices.push(t);
        validCodes.push(code);
      }
    }
    if (validCodes.length === 0) continue;

    const codeTensor = new ort.Tensor(
      'int32',
      Int32Array.from(validCodes),
      [validCodes.length]
    );
    const out = await st.audioHeads[ch].run({
      vec: zeroVec,
      code: codeTensor,
    });
    const embT = out.embT.data as Float32Array; // [768, N]
    const n = validCodes.length;
    for (let k = 0; k < n; k++) {
      const dstOff = validRowIndices[k] * H;
      for (let d = 0; d < H; d++) {
        emb[dstOff + d] += embT[d * n + k];
      }
    }
  }

  return emb;
}

class SlidingRepetitionWindow {
  private seen = new Map<number, number>();
  private queue: number[] = [];
  private windowSize: number;

  constructor(windowSize = 64) {
    this.windowSize = windowSize;
  }

  public add(code: number) {
    this.seen.set(code, (this.seen.get(code) ?? 0) + 1);
    if (this.windowSize > 0) {
      this.queue.push(code);
      if (this.queue.length > this.windowSize) {
        const old = this.queue.shift()!;
        const c = this.seen.get(old) ?? 0;
        if (c <= 1) this.seen.delete(old);
        else this.seen.set(old, c - 1);
      }
    }
  }

  public keys(): IterableIterator<number> {
    return this.seen.keys();
  }
}

function sampleFromLogits(
  logitsRaw: Float32Array,
  temperature: number,
  topK: number,
  topP: number,
  repPenalty: number,
  history: SlidingRepetitionWindow | null
): number {
  const V = logitsRaw.length;
  const logits = new Float32Array(logitsRaw);

  if (history && repPenalty !== 1.0) {
    for (const idx of history.keys()) {
      const val = logits[idx];
      logits[idx] = val < 0 ? val * repPenalty : val / repPenalty;
    }
  }

  if (temperature <= 0) {
    let bestIdx = 0;
    let bestVal = logits[0];
    for (let i = 1; i < V; i++) {
      if (logits[i] > bestVal) {
        bestVal = logits[i];
        bestIdx = i;
      }
    }
    return bestIdx;
  }

  const indices = new Array<number>(V);
  for (let i = 0; i < V; i++) {
    logits[i] /= temperature;
    indices[i] = i;
  }

  indices.sort((a, b) => logits[b] - logits[a]);
  const k = topK > 0 && topK < V ? topK : V;
  const topIndices = indices.slice(0, k);

  const maxLogit = logits[topIndices[0]];
  const probs = new Float32Array(k);
  let sumExp = 0;
  for (let i = 0; i < k; i++) {
    const e = Math.exp(logits[topIndices[i]] - maxLogit);
    probs[i] = e;
    sumExp += e;
  }
  for (let i = 0; i < k; i++) probs[i] /= sumExp;

  let cutoff = k;
  if (topP > 0 && topP < 1) {
    let cum = 0;
    for (let i = 0; i < k; i++) {
      if (cum >= topP && i > 0) {
        cutoff = i;
        break;
      }
      cum += probs[i];
    }
  }

  let keptSum = 0;
  for (let i = 0; i < cutoff; i++) keptSum += probs[i];
  const r = Math.random() * keptSum;
  let acc = 0;
  for (let i = 0; i < cutoff; i++) {
    acc += probs[i];
    if (r <= acc) return topIndices[i];
  }
  return topIndices[0];
}

async function synthesizeCue(
  st: VieNeuEngineState,
  text: string,
  refCodes: Int32Array,
  numRefFrames: number,
  speakerEmb: Float32Array
): Promise<Float32Array> {
  const phonemes = st.g2p.textToPhonemes(text);
  if (!phonemes) return new Float32Array(0);

  const encoded = st.tokenizer.encode(phonemes, {
    add_special_tokens: false,
  });
  const phoneIds: number[] = Array.from(encoded);

  const textTokenIds = [
    st.cfg.default_style_token_id,
    st.cfg.text_prompt_start_token_id,
    ...phoneIds,
    st.cfg.text_prompt_end_token_id,
  ];

  const Ttext = textTokenIds.length;
  const Tref = numRefFrames;
  const Tprompt = Ttext + Tref;
  const cols = st.cfg.n_vq + 1;

  const rows = new Int32Array(Tprompt * cols);
  rows.fill(st.cfg.audio_pad_token_id);

  for (let t = 0; t < Ttext; t++) {
    rows[t * cols] = textTokenIds[t];
  }
  for (let t = 0; t < Tref; t++) {
    const rowOff = (Ttext + t) * cols;
    rows[rowOff] = st.cfg.audio_ref_slot_token_id;
    const refOff = t * st.cfg.n_vq;
    for (let ch = 0; ch < st.cfg.n_vq; ch++) {
      rows[rowOff + 1 + ch] = refCodes[refOff + ch];
    }
  }

  const anchor = computeSpeakerAnchor(st, speakerEmb);
  const promptEmbeds = await embedRows(st, rows, Tprompt, anchor);

  const preOut = await st.sessPre.run({
    inputs_embeds: new ort.Tensor('float32', promptEmbeds, [
      1,
      Tprompt,
      st.cfg.hidden_size,
    ]),
  });

  const preNames = st.sessPre.outputNames;
  const L = st.cfg.num_hidden_layers;
  const hiddenTensor = preOut[preNames[0]];
  const hiddenData = hiddenTensor.data as Float32Array;
  const H = st.cfg.hidden_size;

  let h = hiddenData.slice((Tprompt - 1) * H, Tprompt * H);
  let pastK: ort.Tensor[] = [];
  let pastV: ort.Tensor[] = [];
  for (let i = 0; i < L; i++) {
    pastK.push(preOut[preNames[1 + i]]);
    pastV.push(preOut[preNames[1 + L + i]]);
  }

  // Frame cap proportional to phoneme length (~25 frames/sec)
  const maxNewFrames = Math.min(
    320,
    Math.max(24, 18 + Math.ceil(phonemes.length * 2.1))
  );

  const histories = Array.from(
    { length: st.cfg.n_vq },
    () => new SlidingRepetitionWindow(64)
  );
  const generatedFrames: number[][] = [];
  const dummyCode = new ort.Tensor('int32', Int32Array.from([0]), [1]);
  const zeroVec = new ort.Tensor('float32', new Float32Array(H), [1, H]);

  const sgsEmb = st.textEmb.subarray(
    st.cfg.speech_generation_start_token_id * H,
    (st.cfg.speech_generation_start_token_id + 1) * H
  );

  const acNames = st.sessAc.outputNames;
  const decNames = st.sessDec.outputNames;
  const nHLoc = st.cfg.local_num_attention_heads;
  const hdLoc = Math.floor(H / nHLoc);
  const Lloc = st.cfg.local_num_hidden_layers;

  for (let t = 0; t < maxNewFrames; t++) {
    if (abortRequested) {
      throw new Error('Đã dừng tổng hợp giọng nói VieNeu-TTS.');
    }

    // Acoustic step 0: [cond(h), text_emb[sgs]]
    const tok0 = new Float32Array(2 * H);
    tok0.set(h, 0);
    tok0.set(sgsEmb, H);

    const acFeed0: Record<string, ort.Tensor> = {
      token_emb: new ort.Tensor('float32', tok0, [1, 2, H]),
      position_ids: new ort.Tensor(
        'int64',
        BigInt64Array.from([BigInt(0), BigInt(1)]),
        [1, 2]
      ),
    };
    const emptyPast = new ort.Tensor(
      'float32',
      new Float32Array(0),
      [1, nHLoc, 0, hdLoc]
    );
    for (let i = 0; i < Lloc; i++) {
      acFeed0[`past_k_${i}`] = emptyPast;
      acFeed0[`past_v_${i}`] = emptyPast;
    }

    const acOut0 = await st.sessAc.run(acFeed0);
    const acHidden0 = acOut0[acNames[0]].data as Float32Array;
    const slot0 = acHidden0.slice(0, H);
    const slot1 = acHidden0.slice(H, 2 * H);
    let acPk = acOut0[acNames[1]];
    let acPv = acOut0[acNames[2]];

    const codes: number[] = [];
    const head0Out = await st.audioHeads[0].run({
      vec: new ort.Tensor('float32', slot1, [1, H]),
      code: dummyCode,
    });
    const code0 = sampleFromLogits(
      head0Out.logits.data as Float32Array,
      0.8,
      25,
      0.95,
      1.2,
      histories[0]
    );
    histories[0].add(code0);
    codes.push(code0);

    for (let ch = 1; ch < st.cfg.n_vq; ch++) {
      const prevEmbOut = await st.audioHeads[ch - 1].run({
        vec: zeroVec,
        code: new ort.Tensor('int32', Int32Array.from([codes[ch - 1]]), [1]),
      });
      const embT = prevEmbOut.embT.data as Float32Array; // [768, 1] -> contiguous 768 floats

      const acFeedCh: Record<string, ort.Tensor> = {
        token_emb: new ort.Tensor('float32', embT, [1, 1, H]),
        position_ids: new ort.Tensor(
          'int64',
          BigInt64Array.from([BigInt(ch + 1)]),
          [1, 1]
        ),
        past_k_0: acPk,
        past_v_0: acPv,
      };
      const acOutCh = await st.sessAc.run(acFeedCh);
      const acHiddenCh = acOutCh[acNames[0]].data as Float32Array;
      acPk = acOutCh[acNames[1]];
      acPv = acOutCh[acNames[2]];

      const headChOut = await st.audioHeads[ch].run({
        vec: new ort.Tensor('float32', acHiddenCh, [1, H]),
        code: dummyCode,
      });
      const codeCh = sampleFromLogits(
        headChOut.logits.data as Float32Array,
        0.8,
        25,
        0.95,
        1.2,
        histories[ch]
      );
      histories[ch].add(codeCh);
      codes.push(codeCh);
    }

    generatedFrames.push(codes);

    // Check EOS using slot0 @ text_emb.T
    const textOut = await st.textHead.run({
      vec: new ort.Tensor('float32', slot0, [1, H]),
      code: dummyCode,
    });
    const textLogits = textOut.logits.data as Float32Array;
    let maxIdx = 0;
    let maxVal = textLogits[0];
    for (let i = 1; i < textLogits.length; i++) {
      if (textLogits[i] > maxVal) {
        maxVal = textLogits[i];
        maxIdx = i;
      }
    }
    if (maxIdx === st.cfg.speech_generation_end_token_id) {
      break;
    }

    // Advance backbone decode_step
    const nextRow = new Int32Array(cols);
    nextRow[0] = st.cfg.speech_generation_start_token_id;
    for (let ch = 0; ch < st.cfg.n_vq; ch++) {
      nextRow[1 + ch] = codes[ch];
    }
    const stepEmbed = await embedRows(st, nextRow, 1, anchor);

    const decFeed: Record<string, ort.Tensor> = {
      inputs_embeds: new ort.Tensor('float32', stepEmbed, [1, 1, H]),
      position_ids: new ort.Tensor(
        'int64',
        BigInt64Array.from([BigInt(Tprompt + t)]),
        [1, 1]
      ),
    };
    for (let i = 0; i < L; i++) {
      decFeed[`past_k_${i}`] = pastK[i];
      decFeed[`past_v_${i}`] = pastV[i];
    }

    const decOut = await st.sessDec.run(decFeed);
    h = (decOut[decNames[0]].data as Float32Array).slice(0, H);
    pastK = [];
    pastV = [];
    for (let i = 0; i < L; i++) {
      pastK.push(decOut[decNames[1 + i]]);
      pastV.push(decOut[decNames[1 + L + i]]);
    }
  }

  if (generatedFrames.length === 0) return new Float32Array(0);

  // Decode frames with MOSS Audio Tokenizer -> 48kHz waveform
  const nFrames = generatedFrames.length;
  const flatCodes = new Int32Array(nFrames * st.cfg.n_vq);
  for (let f = 0; f < nFrames; f++) {
    for (let ch = 0; ch < st.cfg.n_vq; ch++) {
      flatCodes[f * st.cfg.n_vq + ch] = generatedFrames[f][ch];
    }
  }

  const codecOut = await st.sessCodec.run({
    audio_codes: new ort.Tensor('int32', flatCodes, [1, nFrames, st.cfg.n_vq]),
    audio_code_lengths: new ort.Tensor('int32', Int32Array.from([nFrames]), [1]),
  });

  const codecTensor = codecOut[st.sessCodec.outputNames[0]];
  const stereoData = codecTensor.data as Float32Array; // [1, 2, samples]
  const totalSamples = Math.floor(stereoData.length / 2);
  const mono = new Float32Array(totalSamples);
  for (let i = 0; i < totalSamples; i++) {
    mono[i] = 0.5 * (stereoData[i] + stereoData[totalSamples + i]);
  }
  return mono;
}

self.addEventListener('message', async (event: MessageEvent<VieNeuWorkerMessage>) => {
  const msg = event.data;
  if (!msg) return;

  if (msg.type === 'abort') {
    abortRequested = true;
    return;
  }

  if (msg.type === 'init') {
    try {
      await ensureEngine(msg.requestId);
      self.postMessage({ type: 'init-complete', requestId: msg.requestId });
    } catch (err) {
      self.postMessage({
        type: 'error',
        requestId: msg.requestId,
        message:
          err instanceof Error
            ? err.message
            : 'Không thể khởi tạo VieNeu-TTS v3 Turbo.',
      });
    }
    return;
  }

  if (msg.type === 'synthesize') {
    abortRequested = false;
    try {
      const st = await ensureEngine(msg.requestId);
      const pcm = await synthesizeCue(
        st,
        msg.payload.text,
        msg.payload.refCodes,
        msg.payload.numRefFrames,
        msg.payload.speakerEmb
      );
      self.postMessage(
        {
          type: 'synthesize-complete',
          requestId: msg.requestId,
          pcm,
        },
        [pcm.buffer]
      );
    } catch (err) {
      self.postMessage({
        type: 'error',
        requestId: msg.requestId,
        message:
          err instanceof Error
            ? err.message
            : 'Lỗi khi tổng hợp giọng nói VieNeu-TTS.',
      });
    }
  }
});
