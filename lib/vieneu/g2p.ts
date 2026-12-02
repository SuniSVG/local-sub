/**
 * Pure TypeScript reader & Vietnamese/English phonemizer for sea_g2p.bin (SEAP v2).
 * Binary layout:
 *  - Header (48 bytes): magic="SEAP", version=2, n_total, n_main, n_common, off_offsets, off_main, off_common, ...
 *  - String pool starts at byte 48 (null-terminated UTF-8 strings)
 *  - off_offsets: uint32[n_total] byte offsets relative to byte 48
 *  - off_main: pairs of (uint32 word_idx, uint32 phone_idx) sorted UTF-8 lexicographically
 *  - off_common: triples of (uint32 word_idx, uint32 vi_phone_idx, uint32 en_phone_idx)
 */

const VI_ACCENT_REGEX =
  /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđÀÁẠẢÃÂẦẤẬẨẪĂẰẮẶẲẴÈÉẸẺẼÊỀẾỆỂỄÌÍỊỈĨÒÓỌỎÕÔỒỐỘỔỖƠỜỚỢỞỠÙÚỤỦŨƯỪỨỰỬỮỲÝỴỶỸĐ]/;

const UNITS = [
  'không',
  'một',
  'hai',
  'ba',
  'bốn',
  'năm',
  'sáu',
  'bảy',
  'tám',
  'chín',
];

function readThreeDigits(num: number, showZeroHundred: boolean): string {
  const h = Math.floor(num / 100);
  const t = Math.floor((num % 100) / 10);
  const u = num % 10;
  const parts: string[] = [];

  if (h > 0 || showZeroHundred) {
    parts.push(`${UNITS[h]} trăm`);
    if (t === 0 && u > 0) parts.push('linh');
  }

  if (t > 1) {
    parts.push(`${UNITS[t]} mươi`);
    if (u === 1) parts.push('mốt');
    else if (u === 4) parts.push('tư');
    else if (u === 5) parts.push('lăm');
    else if (u > 0) parts.push(UNITS[u]);
  } else if (t === 1) {
    parts.push('mười');
    if (u === 5) parts.push('lăm');
    else if (u > 0) parts.push(UNITS[u]);
  } else if (u > 0) {
    parts.push(UNITS[u]);
  }

  return parts.join(' ');
}

function intToVietnamese(raw: string): string {
  const clean = raw.replace(/[.,_\s]/g, '');
  if (!/^\d+$/.test(clean)) return raw;
  const n = parseInt(clean, 10);
  if (!Number.isFinite(n) || clean.length > 12) {
    return clean
      .split('')
      .map((d) => UNITS[parseInt(d, 10)] ?? d)
      .join(' ');
  }
  if (n === 0) return 'không';

  const scales = ['', 'nghìn', 'triệu', 'tỷ'];
  const groups: number[] = [];
  let temp = n;
  while (temp > 0) {
    groups.push(temp % 1000);
    temp = Math.floor(temp / 1000);
  }

  const out: string[] = [];
  for (let i = groups.length - 1; i >= 0; i--) {
    const g = groups[i];
    if (g === 0) continue;
    const showZeroHundred = i < groups.length - 1 && g < 100;
    const txt = readThreeDigits(g, showZeroHundred);
    out.push(scales[i] ? `${txt} ${scales[i]}` : txt);
  }
  return out.join(' ');
}

export function normalizeVietnameseText(input: string): string {
  let text = input.normalize('NFC').trim();
  if (!text) return '';

  // Percentages: 50% -> 50 phần trăm
  text = text.replace(/(\d+(?:[.,]\d+)?)\s*%/g, '$1 phần trăm');

  // Decimals like 4,5 or 3.14 -> bốn phẩy năm
  text = text.replace(/\b(\d+)[.,](\d{1,3})\b/g, (_m, a: string, b: string) => {
    const fracWords = b
      .split('')
      .map((d) => UNITS[parseInt(d, 10)] ?? d)
      .join(' ');
    return `${intToVietnamese(a)} phẩy ${fracWords}`;
  });

  // Thousand-separated integers like 1.200 or 2,000
  text = text.replace(/\b\d{1,3}(?:[.,]\d{3})+\b/g, (m) =>
    intToVietnamese(m)
  );

  // Plain integers
  text = text.replace(/\b\d+\b/g, (m) => intToVietnamese(m));

  // Normalize whitespace & trailing punctuation (punc_norm rule from VieNeu-TTS)
  text = text.replace(/\s+/g, ' ').trim();
  const wordCount = text.split(/\s+/).filter(Boolean).length;
  const hasTerminal = /[.!?]$/.test(text);
  if (wordCount < 5) {
    text = text.replace(/[,;:.!?]+$/, '') + '.';
  } else if (!hasTerminal) {
    text = text.replace(/[,;:]+$/, '') + '.';
  }

  return text;
}

function compareUtf8Bytes(a: Uint8Array, b: Uint8Array): number {
  const len = Math.min(a.length, b.length);
  for (let i = 0; i < len; i++) {
    if (a[i] !== b[i]) return a[i] - b[i];
  }
  return a.length - b.length;
}

export class SeaG2pEngine {
  private buf: Uint8Array;
  private view: DataView;
  private nTotal: number;
  private nMain: number;
  private nCommon: number;
  private offOffsets: number;
  private offMain: number;
  private offCommon: number;
  private decoder = new TextDecoder('utf-8');
  private encoder = new TextEncoder();

  constructor(buffer: ArrayBuffer) {
    this.buf = new Uint8Array(buffer);
    this.view = new DataView(buffer);
    const magic = this.decoder.decode(this.buf.subarray(0, 4));
    if (magic !== 'SEAP') {
      throw new Error('File sea_g2p.bin không đúng định dạng SEAP.');
    }
    this.nTotal = this.view.getUint32(8, true);
    this.nMain = this.view.getUint32(12, true);
    this.nCommon = this.view.getUint32(16, true);
    this.offOffsets = this.view.getUint32(20, true);
    this.offMain = this.view.getUint32(24, true);
    this.offCommon = this.view.getUint32(28, true);
  }

  private getBytesAt(strIdx: number): Uint8Array {
    if (strIdx < 0 || strIdx >= this.nTotal) return new Uint8Array(0);
    const rel = this.view.getUint32(this.offOffsets + strIdx * 4, true);
    const start = 48 + rel;
    let end = start;
    while (end < this.buf.length && this.buf[end] !== 0) end++;
    return this.buf.subarray(start, end);
  }

  private getString(strIdx: number): string {
    return this.decoder.decode(this.getBytesAt(strIdx));
  }

  private lookupMain(word: string): string | null {
    const target = this.encoder.encode(word);
    let lo = 0;
    let hi = this.nMain - 1;
    while (lo <= hi) {
      const mid = (lo + hi) >>> 1;
      const pos = this.offMain + mid * 8;
      const wIdx = this.view.getUint32(pos, true);
      const cmp = compareUtf8Bytes(this.getBytesAt(wIdx), target);
      if (cmp === 0) {
        const pIdx = this.view.getUint32(pos + 4, true);
        return this.getString(pIdx);
      }
      if (cmp < 0) lo = mid + 1;
      else hi = mid - 1;
    }
    return null;
  }

  private lookupCommon(word: string): { vi: string; en: string } | null {
    const target = this.encoder.encode(word);
    let lo = 0;
    let hi = this.nCommon - 1;
    while (lo <= hi) {
      const mid = (lo + hi) >>> 1;
      const pos = this.offCommon + mid * 12;
      const wIdx = this.view.getUint32(pos, true);
      const cmp = compareUtf8Bytes(this.getBytesAt(wIdx), target);
      if (cmp === 0) {
        const viIdx = this.view.getUint32(pos + 4, true);
        const enIdx = this.view.getUint32(pos + 8, true);
        return {
          vi: this.getString(viIdx),
          en: this.getString(enIdx).replace('<en>', '').trim(),
        };
      }
      if (cmp < 0) lo = mid + 1;
      else hi = mid - 1;
    }
    return null;
  }

  public textToPhonemes(rawText: string): string {
    const normalized = normalizeVietnameseText(rawText);
    if (!normalized) return '';

    const tokenRegex = /([\p{L}\p{N}_'-]+)|([.,!?;:()\[\]{}…]+)/gu;
    interface Tok {
      lang: 'vi' | 'en' | 'common' | 'punct';
      content: string;
      phone?: string;
      viPhone?: string;
      enPhone?: string;
    }

    const tokens: Tok[] = [];
    let match: RegExpExecArray | null;
    while ((match = tokenRegex.exec(normalized)) !== null) {
      if (match[1]) {
        const word = match[1];
        const lw = word.toLowerCase();
        const main = this.lookupMain(lw);
        if (main) {
          const isEn = main.startsWith('<en>');
          tokens.push({
            lang: isEn ? 'en' : 'vi',
            content: word,
            phone: main.replace('<en>', '').trim(),
          });
        } else {
          const common = this.lookupCommon(lw);
          if (common) {
            tokens.push({
              lang: 'common',
              content: word,
              viPhone: common.vi.trim(),
              enPhone: common.en.trim(),
            });
          } else {
            const hasVi = VI_ACCENT_REGEX.test(lw);
            tokens.push({
              lang: hasVi ? 'vi' : 'en',
              content: word,
            });
          }
        }
      } else if (match[2]) {
        tokens.push({
          lang: 'punct',
          content: match[2],
        });
      }
    }

    // Propagate language across common words (e.g. a, an, ban, bac)
    const hasAnyVi = tokens.some((t) => t.lang === 'vi');
    const defaultLang: 'vi' | 'en' = hasAnyVi ? 'vi' : 'en';
    for (let i = 0; i < tokens.length; i++) {
      if (tokens[i].lang !== 'common') continue;
      let left: 'vi' | 'en' | null = null;
      let leftDist = 999;
      for (let l = i - 1, d = 1; l >= 0; l--) {
        if (tokens[l].lang === 'punct') {
          if ('.!?;:()[]{}'.includes(tokens[l].content[0])) break;
          continue;
        }
        if (tokens[l].lang === 'vi' || tokens[l].lang === 'en') {
          left = tokens[l].lang as 'vi' | 'en';
          leftDist = d;
          break;
        }
        d++;
      }

      let right: 'vi' | 'en' | null = null;
      let rightDist = 999;
      for (let r = i + 1, d = 1; r < tokens.length; r++) {
        if (tokens[r].lang === 'punct') {
          if ('.!?;:()[]{}'.includes(tokens[r].content[0])) break;
          continue;
        }
        if (tokens[r].lang === 'vi' || tokens[r].lang === 'en') {
          right = tokens[r].lang as 'vi' | 'en';
          rightDist = d;
          break;
        }
        d++;
      }

      const resolved =
        left && right
          ? rightDist <= leftDist
            ? right
            : left
          : left ?? right ?? defaultLang;
      tokens[i].lang = resolved;
    }

    const out: string[] = [];
    for (const t of tokens) {
      if (t.lang === 'punct') {
        const ch = t.content[0];
        if (ch === '…') out.push('.');
        else if ('.,!?;:'.includes(ch)) out.push(ch);
      } else if (t.phone) {
        out.push(
          t.lang === 'en' && t.content.toLowerCase() === 'a' ? 'ɐ' : t.phone
        );
      } else if (t.viPhone || t.enPhone) {
        out.push(t.lang === 'en' ? t.enPhone! : t.viPhone!);
      } else {
        // Fallback: lookup individual characters in dictionary
        const chars = t.content
          .toLowerCase()
          .split('')
          .map((c) => this.lookupMain(c)?.replace('<en>', '').trim() || c)
          .join(' ');
        out.push(chars);
      }
    }

    return out
      .join(' ')
      .replace(/ ([.,!?;:])/g, '$1')
      .replace(/\.{2,}/g, '.')
      .replace(/,{2,}/g, ',')
      .trim();
  }
}
