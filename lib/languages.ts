import type {
  DeepTranslatorModelOption,
  HardwareTier,
  SttAccuracyMode,
  WhisperModelId,
  WhisperModelOption,
  DeepTranslatorModelId,
} from '@/types/subtitle';

export interface LanguageOption {
  code: string; // BCP-47 short code
  nameVi: string;
  nativeName: string;
  whisperLang: string;
  nllbCode: string;
  isCommonLlmLang: boolean;
}

export const LANGUAGES: LanguageOption[] = [
  { code: 'vi', nameVi: 'Tiếng Việt', nativeName: 'Tiếng Việt', whisperLang: 'vietnamese', nllbCode: 'vie_Latn', isCommonLlmLang: true },
  { code: 'en', nameVi: 'Tiếng Anh', nativeName: 'English', whisperLang: 'english', nllbCode: 'eng_Latn', isCommonLlmLang: true },
  { code: 'ja', nameVi: 'Tiếng Nhật', nativeName: '日本語', whisperLang: 'japanese', nllbCode: 'jpn_Jpan', isCommonLlmLang: true },
  { code: 'ko', nameVi: 'Tiếng Hàn', nativeName: '한국어', whisperLang: 'korean', nllbCode: 'kor_Hang', isCommonLlmLang: true },
  { code: 'zh', nameVi: 'Tiếng Trung (Giản thể)', nativeName: '简体中文', whisperLang: 'chinese', nllbCode: 'zho_Hans', isCommonLlmLang: true },
  { code: 'zh-TW', nameVi: 'Tiếng Trung (Phồn thể)', nativeName: '繁體中文', whisperLang: 'chinese', nllbCode: 'zho_Hant', isCommonLlmLang: true },
  { code: 'fr', nameVi: 'Tiếng Pháp', nativeName: 'Français', whisperLang: 'french', nllbCode: 'fra_Latn', isCommonLlmLang: true },
  { code: 'de', nameVi: 'Tiếng Đức', nativeName: 'Deutsch', whisperLang: 'german', nllbCode: 'deu_Latn', isCommonLlmLang: true },
  { code: 'es', nameVi: 'Tiếng Tây Ban Nha', nativeName: 'Español', whisperLang: 'spanish', nllbCode: 'spa_Latn', isCommonLlmLang: true },
  { code: 'pt', nameVi: 'Tiếng Bồ Đào Nha', nativeName: 'Português', whisperLang: 'portuguese', nllbCode: 'por_Latn', isCommonLlmLang: true },
  { code: 'it', nameVi: 'Tiếng Ý', nativeName: 'Italiano', whisperLang: 'italian', nllbCode: 'ita_Latn', isCommonLlmLang: true },
  { code: 'ru', nameVi: 'Tiếng Nga', nativeName: 'Русский', whisperLang: 'russian', nllbCode: 'rus_Cyrl', isCommonLlmLang: true },
  { code: 'th', nameVi: 'Tiếng Thái', nativeName: 'ไทย', whisperLang: 'thai', nllbCode: 'tha_Thai', isCommonLlmLang: true },
  { code: 'id', nameVi: 'Tiếng Indonesia', nativeName: 'Bahasa Indonesia', whisperLang: 'indonesian', nllbCode: 'ind_Latn', isCommonLlmLang: true },
  { code: 'ms', nameVi: 'Tiếng Malaysia', nativeName: 'Bahasa Melayu', whisperLang: 'malay', nllbCode: 'zsm_Latn', isCommonLlmLang: true },
  { code: 'hi', nameVi: 'Tiếng Hindi', nativeName: 'हिन्दी', whisperLang: 'hindi', nllbCode: 'hin_Deva', isCommonLlmLang: true },
  { code: 'ar', nameVi: 'Tiếng Ả Rập', nativeName: 'العربية', whisperLang: 'arabic', nllbCode: 'arb_Arab', isCommonLlmLang: true },
  { code: 'tr', nameVi: 'Tiếng Thổ Nhĩ Kỳ', nativeName: 'Türkçe', whisperLang: 'turkish', nllbCode: 'tur_Latn', isCommonLlmLang: true },
  { code: 'pl', nameVi: 'Tiếng Ba Lan', nativeName: 'Polski', whisperLang: 'polish', nllbCode: 'pol_Latn', isCommonLlmLang: true },
  { code: 'nl', nameVi: 'Tiếng Hà Lan', nativeName: 'Nederlands', whisperLang: 'dutch', nllbCode: 'nld_Latn', isCommonLlmLang: true },
  { code: 'sv', nameVi: 'Tiếng Thụy Điển', nativeName: 'Svenska', whisperLang: 'swedish', nllbCode: 'swe_Latn', isCommonLlmLang: true },
  { code: 'da', nameVi: 'Tiếng Đan Mạch', nativeName: 'Dansk', whisperLang: 'danish', nllbCode: 'dan_Latn', isCommonLlmLang: true },
  { code: 'fi', nameVi: 'Tiếng Phần Lan', nativeName: 'Suomi', whisperLang: 'finnish', nllbCode: 'fin_Latn', isCommonLlmLang: true },
  { code: 'cs', nameVi: 'Tiếng Séc', nativeName: 'Čeština', whisperLang: 'czech', nllbCode: 'ces_Latn', isCommonLlmLang: true },
  { code: 'uk', nameVi: 'Tiếng Ukraina', nativeName: 'Українська', whisperLang: 'ukrainian', nllbCode: 'ukr_Cyrl', isCommonLlmLang: true },
  { code: 'el', nameVi: 'Tiếng Hy Lạp', nativeName: 'Ελληνικά', whisperLang: 'greek', nllbCode: 'ell_Grek', isCommonLlmLang: true },
  { code: 'he', nameVi: 'Tiếng Do Thái', nativeName: 'עברית', whisperLang: 'hebrew', nllbCode: 'heb_Hebr', isCommonLlmLang: true },
  { code: 'tl', nameVi: 'Tiếng Philippines', nativeName: 'Filipino', whisperLang: 'tagalog', nllbCode: 'tgl_Latn', isCommonLlmLang: false },
  { code: 'bn', nameVi: 'Tiếng Bengal', nativeName: 'বাংলা', whisperLang: 'bengali', nllbCode: 'ben_Beng', isCommonLlmLang: false },
  { code: 'km', nameVi: 'Tiếng Khmer', nativeName: 'ភាសាខ្មែរ', whisperLang: 'khmer', nllbCode: 'khm_Khmr', isCommonLlmLang: false },
  { code: 'lo', nameVi: 'Tiếng Lào', nativeName: 'ລາວ', whisperLang: 'lao', nllbCode: 'lao_Laoo', isCommonLlmLang: false },
  { code: 'my', nameVi: 'Tiếng Miến Điện', nativeName: 'မြန်မာ', whisperLang: 'myanmar', nllbCode: 'mya_Mymr', isCommonLlmLang: false },
  { code: 'sw', nameVi: 'Tiếng Swahili', nativeName: 'Kiswahili', whisperLang: 'swahili', nllbCode: 'swh_Latn', isCommonLlmLang: false },
];

export const WHISPER_MODELS: WhisperModelOption[] = [
  {
    id: 'Xenova/whisper-tiny',
    label: 'Whisper Tiny (Đa ngôn ngữ)',
    sizeLabel: '~40 MB',
    approxBytes: 40_000_000,
    note: 'Nhanh nhất, nhẹ RAM; phù hợp máy không WebGPU hoặc thử nghiệm nhanh.',
    recommendWebGPU: false,
  },
  {
    id: 'Xenova/whisper-base',
    label: 'Whisper Base (Đa ngôn ngữ)',
    sizeLabel: '~75 MB',
    approxBytes: 75_000_000,
    note: 'Cân bằng tốc độ và độ chính xác, chạy tốt trên cả CPU WASM và WebGPU.',
    recommendWebGPU: false,
  },
  {
    id: 'Xenova/whisper-small',
    label: 'Whisper Small (Đa ngôn ngữ)',
    sizeLabel: '~250 MB',
    approxBytes: 250_000_000,
    note: 'Chính xác hơn rõ rệt cho tiếng Việt, Trung, Nhật, Hàn; khuyên dùng WebGPU.',
    recommendWebGPU: true,
  },
  {
    id: 'Xenova/whisper-medium',
    label: 'Whisper Medium (Đa ngôn ngữ)',
    sizeLabel: '~490 MB',
    approxBytes: 490_000_000,
    note: 'Độ chuẩn cao cho hội thoại phức tạp, chuyên ngành; cần WebGPU và RAM tốt.',
    recommendWebGPU: true,
  },
  {
    id: 'onnx-community/whisper-large-v3-turbo',
    label: 'Whisper Large V3 Turbo (Đa ngôn ngữ)',
    sizeLabel: '~560 MB',
    approxBytes: 560_000_000,
    note: 'Chuẩn Studio 99 ngôn ngữ, nhận dạng xuất sắc trên WebGPU (RAM ≥ 16GB).',
    recommendWebGPU: true,
  },
];

export const DEEP_TRANSLATOR_MODELS: DeepTranslatorModelOption[] = [
  {
    id: 'Qwen3-4B-q4f16_1-MLC',
    label: 'Qwen3 4B (Chuẩn cân bằng · WebGPU)',
    sizeLabel: '~2.5 GB tải',
    vramLabel: '3.4 GB VRAM',
    note: 'Mạnh vượt trội ở tiếng Việt, Trung, Nhật, Hàn và ngữ cảnh dài; khuyên dùng máy RAM ≥ 16GB.',
  },
  {
    id: 'Qwen3-1.7B-q4f16_1-MLC',
    label: 'Qwen3 1.7B (Nhẹ · Máy ~8GB RAM)',
    sizeLabel: '~1.2 GB tải',
    vramLabel: '2.0 GB VRAM',
    note: 'Tối ưu cho laptop WebGPU RAM 8GB, vẫn hiểu ngữ cảnh tốt hơn nhiều so với MT truyền thống.',
  },
  {
    id: 'Qwen3.5-4B-q4f16_1-MLC',
    label: 'Qwen3.5 4B (Thế hệ mới · WebGPU)',
    sizeLabel: '~2.7 GB tải',
    vramLabel: '3.9 GB VRAM',
    note: 'Phiên bản Qwen 3.5 4B mới trong WebLLM; đòi hỏi GPU/RAM rộng hơn một chút.',
  },
  {
    id: 'gemma-2-2b-it-q4f16_1-MLC',
    label: 'Gemma 2 2B Instruct (Dự phòng Google)',
    sizeLabel: '~1.4 GB tải',
    vramLabel: '1.9 GB VRAM',
    note: 'Phương án dự phòng nhẹ từ Google khi muốn so sánh chất lượng với Qwen ở cặp ngôn ngữ Âu-Mỹ.',
  },
];

export interface HardwareProfilePreset {
  tier: HardwareTier;
  label: string;
  summary: string;
  whisperModel: WhisperModelId;
  enableDeepTranslate: boolean;
  deepModel: DeepTranslatorModelId;
}

export const HARDWARE_PROFILE_PRESETS: Record<HardwareTier, HardwareProfilePreset> = {
  high: {
    tier: 'high',
    label: 'WebGPU · RAM ≥ 16GB',
    summary: 'Whisper Small / Large V3 Turbo · NLLB-200 + Qwen3 4B',
    whisperModel: 'Xenova/whisper-small',
    enableDeepTranslate: true,
    deepModel: 'Qwen3-4B-q4f16_1-MLC',
  },
  medium: {
    tier: 'medium',
    label: 'WebGPU · RAM ~8GB',
    summary: 'Whisper Base / Small · NLLB-200 + Qwen3 1.7B',
    whisperModel: 'Xenova/whisper-base',
    enableDeepTranslate: true,
    deepModel: 'Qwen3-1.7B-q4f16_1-MLC',
  },
  cpu: {
    tier: 'cpu',
    label: 'Chỉ CPU (Không WebGPU)',
    summary: 'Whisper Base / Tiny (WASM) · Chỉ NLLB-200',
    whisperModel: 'Xenova/whisper-base',
    enableDeepTranslate: false,
    deepModel: 'Qwen3-1.7B-q4f16_1-MLC',
  },
};

export interface SttAccuracyOption {
  id: SttAccuracyMode;
  label: string;
  description: string;
  numBeams: number;
  strideS: number;
  maxCharsPerCue: number;
}

export const STT_ACCURACY_MODES: SttAccuracyOption[] = [
  {
    id: 'fast',
    label: 'Nhanh (Greedy)',
    description: 'Ưu tiên tốc độ (beam=1), giữ nguyên phân đoạn mặc định của Whisper.',
    numBeams: 1,
    strideS: 5,
    maxCharsPerCue: 120,
  },
  {
    id: 'balanced',
    label: 'Chuẩn (Cân bằng)',
    description:
      'Beam search (beam=2), chống lặp n-gram, tách câu dài hợp lý theo dấu câu.',
    numBeams: 2,
    strideS: 6,
    maxCharsPerCue: 64,
  },
  {
    id: 'studio',
    label: 'Chính xác cao (Studio)',
    description:
      'Beam search (beam=4), deterministic decoding và chia dòng phụ đề chuẩn phát sóng (≤46 ký tự).',
    numBeams: 4,
    strideS: 7,
    maxCharsPerCue: 46,
  },
];

export const OPUS_MT_DIRECT_MODELS: Record<string, string> = {
  'en->vi': 'Xenova/opus-mt-en-vi',
  'vi->en': 'Xenova/opus-mt-vi-en',
  'en->fr': 'Xenova/opus-mt-en-fr',
  'fr->en': 'Xenova/opus-mt-fr-en',
  'en->de': 'Xenova/opus-mt-en-de',
  'de->en': 'Xenova/opus-mt-de-en',
  'en->es': 'Xenova/opus-mt-en-es',
  'es->en': 'Xenova/opus-mt-es-en',
  'en->ru': 'Xenova/opus-mt-en-ru',
  'ru->en': 'Xenova/opus-mt-ru-en',
  'en->zh': 'Xenova/opus-mt-en-zh',
  'zh->en': 'Xenova/opus-mt-zh-en',
  'zh-TW->en': 'Xenova/opus-mt-zh-en',
  'ja->en': 'Xenova/opus-mt-ja-en',
  'en->ja': 'Xenova/opus-mt-en-jap',
  'ko->en': 'Xenova/opus-mt-ko-en',
  'en->id': 'Xenova/opus-mt-en-id',
  'id->en': 'Xenova/opus-mt-id-en',
  'th->en': 'Xenova/opus-mt-th-en',
  'en->it': 'Xenova/opus-mt-en-it',
  'it->en': 'Xenova/opus-mt-it-en',
  'pt->en': 'Xenova/opus-mt-pt-en',
  'en->nl': 'Xenova/opus-mt-en-nl',
  'nl->en': 'Xenova/opus-mt-nl-en',
  'en->sv': 'Xenova/opus-mt-en-sv',
  'sv->en': 'Xenova/opus-mt-sv-en',
  'pl->en': 'Xenova/opus-mt-pl-en',
  'tr->en': 'Xenova/opus-mt-tr-en',
  'en->uk': 'Xenova/opus-mt-en-uk',
  'uk->en': 'Xenova/opus-mt-uk-en',
  'en->ar': 'Xenova/opus-mt-en-ar',
  'ar->en': 'Xenova/opus-mt-ar-en',
  'en->hi': 'Xenova/opus-mt-en-hi',
  'hi->en': 'Xenova/opus-mt-hi-en',
  'en->cs': 'Xenova/opus-mt-en-cs',
  'cs->en': 'Xenova/opus-mt-cs-en',
  'en->da': 'Xenova/opus-mt-en-da',
  'da->en': 'Xenova/opus-mt-da-en',
  'en->fi': 'Xenova/opus-mt-en-fi',
  'fi->en': 'Xenova/opus-mt-fi-en',
  'en->el': 'Xenova/opus-mt-en-el',
  'el->en': 'Xenova/opus-mt-grk-en',
  'en->tl': 'Xenova/opus-mt-en-tl',
  'tl->en': 'Xenova/opus-mt-tl-en',
};

export function getLanguageByCode(code: string): LanguageOption {
  return LANGUAGES.find((l) => l.code === code) ?? LANGUAGES[0];
}

export interface LanguagePairPolicy {
  isRarePair: boolean;
  rareLangNames: string[];
  recommendation: 'two-tier' | 'nllb-only';
}

export function evaluateLanguagePairPolicy(
  srcCode: string,
  tgtCode: string
): LanguagePairPolicy {
  const src = getLanguageByCode(srcCode);
  const tgt = getLanguageByCode(tgtCode);
  const rareLangNames: string[] = [];
  if (!src.isCommonLlmLang) rareLangNames.push(src.nameVi);
  if (!tgt.isCommonLlmLang && tgt.code !== src.code) {
    rareLangNames.push(tgt.nameVi);
  }
  const isRarePair = rareLangNames.length > 0;
  return {
    isRarePair,
    rareLangNames,
    recommendation: isRarePair ? 'nllb-only' : 'two-tier',
  };
}

export function resolveOpusRoute(
  src: string,
  tgt: string
): { models: string[]; isPivot: boolean } | null {
  if (src === tgt) return { models: [], isPivot: false };
  const direct = OPUS_MT_DIRECT_MODELS[`${src}->${tgt}`];
  if (direct) return { models: [direct], isPivot: false };

  if (src !== 'en' && tgt !== 'en') {
    const leg1 = OPUS_MT_DIRECT_MODELS[`${src}->en`];
    const leg2 = OPUS_MT_DIRECT_MODELS[`en->${tgt}`];
    if (leg1 && leg2) {
      return { models: [leg1, leg2], isPivot: true };
    }
  }
  return null;
}
