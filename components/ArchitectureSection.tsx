'use client';

import React from 'react';

const FIVE_STEPS = [
  {
    num: '01.',
    title: 'Chọn video & phát hiện máy',
    desc: 'Video đọc cục bộ qua File API. Tự phát hiện WebGPU/RAM để gợi ý cấu hình Whisper và LLM tối ưu.',
  },
  {
    num: '02.',
    title: 'Tách âm thanh Mono 16kHz',
    desc: 'Web Audio API giải mã audio và lấy mẫu lại về đúng định dạng 16kHz mono của Whisper.',
  },
  {
    num: '03.',
    title: 'Whisper đa ngôn ngữ (99 ngôn ngữ)',
    desc: 'Transformers.js chạy bản đa ngôn ngữ (không dùng bản .en) trên WebGPU/WASM, beam search và tách dòng chuẩn.',
  },
  {
    num: '04.',
    title: 'Dịch 2 tầng: NLLB + WebLLM',
    desc: 'Tầng 1 NLLB-200 dịch thẳng 200 ngôn ngữ để xem ngay; Tầng 2 Qwen3/Gemma qua WebLLM hiệu đính ngữ cảnh.',
  },
  {
    num: '05.',
    title: 'VieNeu-TTS & Render FFmpeg',
    desc: 'Tổng hợp giọng lồng tiếng VieNeu-TTS v3 Turbo 48kHz và ghép cứng phụ đề thành MP4 bằng FFmpeg.wasm.',
  },
];

const TRANSLATOR_MATRIX = [
  {
    name: 'Tầng 1 · NLLB-200 Distilled 600M',
    execution: 'Offline · Transformers.js',
    footprint: '~600 MB',
    limits: '200 ngôn ngữ, dịch thẳng nguồn → đích',
    note: 'Cho phụ đề nháp ngay; tối ưu cho cả ngôn ngữ hiếm (Lào, Khmer, Swahili...)',
  },
  {
    name: 'Tầng 2 · Qwen3 4B / 1.7B (WebLLM)',
    execution: 'WebGPU · Lazy-loaded',
    footprint: '~1.2–2.5 GB',
    limits: 'Chỉ tải khi bật "Dịch sâu", cần WebGPU',
    note: 'Hiệu đính sâu theo ngữ cảnh; mạnh vượt trội tiếng Việt, Trung, Nhật, Hàn',
  },
  {
    name: 'Tầng 2 dự phòng · Gemma 2 2B (WebLLM)',
    execution: 'WebGPU · Lazy-loaded',
    footprint: '~1.4 GB',
    limits: 'Cần WebGPU',
    note: 'Phương án thay thế Qwen nếu cần đối chiếu văn phong Âu-Mỹ',
  },
  {
    name: 'OPUS-MT / Chrome AI / MyMemory',
    execution: 'Cắm rời (Offline / API)',
    footprint: '0–90 MB',
    limits: 'Tùy chọn thay thế Tầng 1',
    note: 'Linh hoạt cho máy yếu không WebGPU hoặc cần dịch nhanh trực tuyến',
  },
];

const ArchitectureSection = React.memo(function ArchitectureSection() {
  return (
    <div className="mt-12 space-y-12 border-t border-slate-200 pt-10 pb-12">
      {/* 5-Step Architecture */}
      <section id="architecture" className="scroll-mt-20">
        <div className="mb-6 max-w-2xl">
          <h2 className="font-display text-2xl font-semibold tracking-tight text-slate-900">
            Kiến trúc 2 tầng chạy hoàn toàn trong trình duyệt
          </h2>
          <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
            Whisper đa ngôn ngữ (WebGPU) kết hợp NLLB-200 tạo bản nháp tức thì
            và WebLLM (Qwen3 / Gemma) hiệu đính ngữ cảnh sâu, kèm lồng tiếng
            VieNeu-TTS và render MP4 bằng FFmpeg.wasm.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {FIVE_STEPS.map((step) => (
            <div
              key={step.num}
              className="rounded-xl border border-slate-200 bg-white p-4"
            >
              <p className="font-mono text-xs font-semibold text-blue-600 tabular-nums">
                {step.num}
              </p>
              <h3 className="mt-1.5 font-display text-sm font-semibold text-slate-900">
                {step.title}
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                {step.desc}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Pluggable Translator Comparison Table */}
      <section id="translators" className="scroll-mt-20">
        <div className="mb-5 max-w-2xl">
          <h2 className="font-display text-2xl font-semibold tracking-tight text-slate-900">
            Chiến lược kết hợp NLLB-200 + WebLLM
          </h2>
          <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
            Dịch trực tiếp nguồn → đích qua NLLB-200 và chỉ tải Qwen3 / Gemma
            khi bật hiệu đính sâu ở các cặp ngôn ngữ phổ biến.
          </p>
        </div>

        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="w-full min-w-[680px] text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-slate-700">
              <tr>
                <th className="px-4 py-3 font-semibold">Model / Nhà cung cấp</th>
                <th className="px-4 py-3 font-semibold">Môi trường chạy</th>
                <th className="px-4 py-3 font-semibold">Dung lượng tải</th>
                <th className="px-4 py-3 font-semibold">Phạm vi & điều kiện</th>
                <th className="px-4 py-3 font-semibold">Vai trò trong pipeline</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {TRANSLATOR_MATRIX.map((row) => (
                <tr key={row.name} className="hover:bg-slate-50/60">
                  <td className="px-4 py-3 font-semibold text-slate-900">
                    {row.name}
                  </td>
                  <td className="px-4 py-3">{row.execution}</td>
                  <td className="px-4 py-3 font-mono tabular-nums">
                    {row.footprint}
                  </td>
                  <td className="px-4 py-3">{row.limits}</td>
                  <td className="px-4 py-3 text-slate-600">{row.note}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Technical Notes */}
      <section id="technical-notes" className="scroll-mt-20">
        <h2 className="mb-5 font-display text-2xl font-semibold tracking-tight text-slate-900">
          Quy tắc phần cứng & tối ưu kỹ thuật
        </h2>
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
          <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-2">
            <h3 className="text-sm font-semibold text-slate-900">
              Tự phát hiện phần cứng & quy tắc ngôn ngữ hiếm
            </h3>
            <p className="text-xs leading-relaxed text-slate-600">
              Máy có WebGPU RAM ≥ 16GB đề xuất Whisper Small/Large-v3-Turbo +
              NLLB + Qwen3 4B; máy WebGPU ~8GB đề xuất Base/Small + NLLB +
              Qwen3 1.7B; máy chỉ CPU dùng Tiny/Base WASM + Chỉ NLLB. Với ngôn
              ngữ hiếm (Lào, Khmer, Swahili…), hệ thống tự khuyến nghị dùng NLLB
              thay cho LLM nhỏ.
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-2">
            <h3 className="text-sm font-semibold text-slate-900">
              VieNeu-TTS v3 Turbo & Render FFmpeg WebAssembly
            </h3>
            <p className="text-xs leading-relaxed text-slate-600">
              Giọng đọc VieNeu-TTS v3 Turbo chạy qua ONNX Runtime Web với từ điển
              phát âm sea-g2p và bộ giải mã âm thanh 48kHz. FFmpeg.wasm nạp sẵn
              font Unicode NotoSans để ghép cứng phụ đề và giải phóng toàn bộ bộ
              nhớ ngay sau khi xuất MP4.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
});

export default ArchitectureSection;
