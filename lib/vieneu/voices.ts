import type { VieNeuVoicePreset } from '@/types/subtitle';

export const VIENEU_VOICES: VieNeuVoicePreset[] = [
  {
    id: 'minh_quan_pro',
    name: 'Minh Quân Pro',
    label: 'Minh Quân Pro — Nam · Miền Bắc · Tự nhiên',
    gender: 'Nam',
    region: 'Bắc',
    style: 'Tự nhiên',
  },
  {
    id: 'ngoc_huyen',
    name: 'Ngọc Huyền',
    label: 'Ngọc Huyền — Nữ · Miền Bắc · Tự nhiên',
    gender: 'Nữ',
    region: 'Bắc',
    style: 'Tự nhiên',
  },
  {
    id: 'mai_anh',
    name: 'Mai Anh',
    label: 'Mai Anh — Nữ · Miền Bắc · Tin tức',
    gender: 'Nữ',
    region: 'Bắc',
    style: 'Tin tức',
  },
  {
    id: 'anh_khoi',
    name: 'Anh Khôi',
    label: 'Anh Khôi — Nam · Miền Bắc · Kể chuyện',
    gender: 'Nam',
    region: 'Bắc',
    style: 'Kể chuyện',
  },
  {
    id: 'thuy_dung',
    name: 'Thùy Dung',
    label: 'Thùy Dung — Nữ · Miền Nam · Tin tức',
    gender: 'Nữ',
    region: 'Nam',
    style: 'Tin tức',
  },
  {
    id: 'thai_son',
    name: 'Thái Sơn',
    label: 'Thái Sơn — Nam · Miền Nam · Kể chuyện',
    gender: 'Nam',
    region: 'Nam',
    style: 'Kể chuyện',
  },
  {
    id: 'quang_son',
    name: 'Quang Sơn',
    label: 'Quang Sơn — Nam · Miền Trung · Tự nhiên',
    gender: 'Nam',
    region: 'Trung',
    style: 'Tự nhiên',
  },
  {
    id: 'ngoc_tran',
    name: 'Ngọc Trân',
    label: 'Ngọc Trân — Nữ · Miền Trung · Tự nhiên',
    gender: 'Nữ',
    region: 'Trung',
    style: 'Tự nhiên',
  },
  {
    id: 'truc_ly',
    name: 'Trúc Ly',
    label: 'Trúc Ly — Nữ · Miền Bắc · Tự nhiên',
    gender: 'Nữ',
    region: 'Bắc',
    style: 'Tự nhiên',
  },
  {
    id: 'adam_bua',
    name: 'Adam',
    label: 'Adam — Nam · Miền Bắc · Vui tươi',
    gender: 'Nam',
    region: 'Bắc',
    style: 'Tự nhiên',
  },
];

const VOICE_BASE =
  'https://huggingface.co/pnnbao-ump/VieNeu-TTS-v3-Turbo/raw/main/gguf/voices';

export interface VoiceReferenceData {
  refCodes: Int32Array; // length = frames * 16
  numRefFrames: number;
  speakerEmb: Float32Array; // length = 192
}

export async function fetchVoicePresetData(
  voiceId: string
): Promise<VoiceReferenceData> {
  const refUrl = `${VOICE_BASE}/${voiceId}/ref_codes.txt`;
  const embUrl = `${VOICE_BASE}/${voiceId}/speaker.emb.txt`;

  const fetchTextCached = async (url: string): Promise<string> => {
    if (typeof caches !== 'undefined') {
      const cache = await caches.open('vieneu-voices-v3');
      const hit = await cache.match(url);
      if (hit) return hit.text();
      const res = await fetch(url);
      if (!res.ok) throw new Error(`Không tải được dữ liệu giọng ${voiceId}`);
      await cache.put(url, res.clone());
      return res.text();
    }
    const res = await fetch(url);
    if (!res.ok) throw new Error(`Không tải được dữ liệu giọng ${voiceId}`);
    return res.text();
  };

  const [refText, embText] = await Promise.all([
    fetchTextCached(refUrl),
    fetchTextCached(embUrl),
  ]);

  const refNums = refText
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((n) => parseInt(n, 10));

  const nVq = 16;
  const numRefFrames = Math.floor(refNums.length / nVq);
  const refCodes = new Int32Array(numRefFrames * nVq);
  for (let i = 0; i < refCodes.length; i++) {
    refCodes[i] = refNums[i];
  }

  const embNums = embText
    .trim()
    .split(/[,\s]+/)
    .filter(Boolean)
    .map((n) => parseFloat(n));
  const speakerEmb = new Float32Array(192);
  for (let i = 0; i < Math.min(192, embNums.length); i++) {
    speakerEmb[i] = embNums[i];
  }

  return { refCodes, numRefFrames, speakerEmb };
}
