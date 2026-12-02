import Link from 'next/link';
import { SITE_NAME } from '@/lib/site';
import ChoDevBadge from '@/components/seo/ChoDevBadge';

const faqs = [
  {
    q: 'LocalSub Studio có tải video của tôi lên máy chủ không?',
    a: 'Không. Tách âm thanh, nhận dạng giọng nói Whisper, dịch phụ đề và render video đều chạy trong trình duyệt của bạn bằng WebAssembly và Web Worker. Video chỉ nằm trên máy bạn.',
  },
  {
    q: 'Cần chuẩn bị gì trước khi dùng?',
    a: 'Một trình duyệt hiện đại như Chrome, Edge, Firefox hoặc Safari. Lần đầu sử dụng, trình duyệt sẽ tải model nhận dạng giọng nói và thư viện FFmpeg; các lần sau được lưu cache để dùng nhanh hơn.',
  },
  {
    q: 'Có những cặp ngôn ngữ dịch nào?',
    a: 'Ứng dụng hỗ trợ dịch Anh sang Việt, Việt sang Anh, Anh sang Pháp và Pháp sang Anh bằng các model chạy cục bộ, cùng tùy chọn dịch qua dịch vụ trực tuyến khi bạn chủ động chọn.',
  },
  {
    q: 'Có thể xuất phụ đề ra file nào?',
    a: 'Bạn có thể xuất file phụ đề định dạng SRT để dùng với hầu hết trình phát video, hoặc render lại video với phụ đề được ghép cứng ngay trong trình duyệt.',
  },
];

export default function SeoContent() {
  const faqJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faqs.map((f) => ({
      '@type': 'Question',
      name: f.q,
      acceptedAnswer: { '@type': 'Answer', text: f.a },
    })),
  };

  return (
    <div className="mx-auto max-w-[1380px] px-4 pb-16 pt-10 sm:px-6 lg:px-8">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }}
      />

      <section aria-labelledby="seo-features" className="space-y-4">
        <h2 id="seo-features" className="font-display text-2xl font-semibold tracking-tight text-slate-900">
          Tạo và dịch phụ đề video ngay trên trình duyệt
        </h2>
        <p className="max-w-3xl leading-relaxed text-slate-600">
          {SITE_NAME} giúp bạn tạo phụ đề tự động cho video và file âm thanh mà không cần cài phần mềm
          hay tải tệp lên dịch vụ đám mây. Ứng dụng tách âm thanh ở tần số 16 kHz, nhận dạng giọng nói bằng
          model Whisper, sau đó cho phép bạn chỉnh sửa từng dòng, dịch sang ngôn ngữ khác và xuất file SRT.
        </p>
        <ul className="grid gap-3 text-slate-700 sm:grid-cols-2">
          <li className="rounded-xl border border-slate-200 bg-white p-4">
            <h3 className="font-display text-base font-semibold text-slate-900">Nhận dạng giọng nói Whisper</h3>
            <p className="mt-1 text-sm leading-relaxed text-slate-600">
              Chọn model từ tiny đến large-v3-turbo tùy độ chính xác và tốc độ máy bạn cần. Có thể dùng WebGPU
              nếu thiết bị hỗ trợ, hoặc WASM nếu không.
            </p>
          </li>
          <li className="rounded-xl border border-slate-200 bg-white p-4">
            <h3 className="font-display text-base font-semibold text-slate-900">Dịch phụ đề nhiều cặp ngôn ngữ</h3>
            <p className="mt-1 text-sm leading-relaxed text-slate-600">
              Dịch Anh–Việt, Việt–Anh, Anh–Pháp và Pháp–Anh. Bộ dịch được thiết kế theo kiểu cắm rời, dễ thay thế
              hoặc bổ sung.
            </p>
          </li>
          <li className="rounded-xl border border-slate-200 bg-white p-4">
            <h3 className="font-display text-base font-semibold text-slate-900">Riêng tư, xử lý cục bộ</h3>
            <p className="mt-1 text-sm leading-relaxed text-slate-600">
              Video và âm thanh không rời khỏi thiết bị khi xử lý nhận dạng và render. Phù hợp với tài liệu nội bộ
              hoặc nội dung chưa công bố.
            </p>
          </li>
          <li className="rounded-xl border border-slate-200 bg-white p-4">
            <h3 className="font-display text-base font-semibold text-slate-900">Xuất SRT và ghép phụ đề vào video</h3>
            <p className="mt-1 text-sm leading-relaxed text-slate-600">
              Tải file SRT để dùng trên YouTube, các trình phát video, hoặc render video có phụ đề ghép cứng bằng
              FFmpeg.wasm.
            </p>
          </li>
        </ul>
      </section>

      <section aria-labelledby="seo-howto" className="mt-12 space-y-4">
        <h2 id="seo-howto" className="font-display text-2xl font-semibold tracking-tight text-slate-900">
          Cách tạo phụ đề tự động trong 4 bước
        </h2>
        <ol className="list-decimal space-y-2 pl-5 leading-relaxed text-slate-700">
          <li>Tải lên một file video hoặc âm thanh từ máy tính của bạn.</li>
          <li>Chọn ngôn ngữ nguồn và model Whisper phù hợp với độ chính xác bạn cần.</li>
          <li>Nhấn bắt đầu để ứng dụng tách âm thanh và tạo các dòng phụ đề theo thời gian.</li>
          <li>Chỉnh sửa nội dung, dịch sang ngôn ngữ khác nếu cần, rồi xuất file SRT hoặc render video.</li>
        </ol>
      </section>

      <section aria-labelledby="seo-faq" className="mt-12 space-y-4">
        <h2 id="seo-faq" className="font-display text-2xl font-semibold tracking-tight text-slate-900">
          Câu hỏi thường gặp
        </h2>
        <dl className="space-y-4">
          {faqs.map((f) => (
            <div key={f.q} className="rounded-xl border border-slate-200 bg-white p-5">
              <dt className="font-semibold text-slate-900">{f.q}</dt>
              <dd className="mt-2 leading-relaxed text-slate-600">{f.a}</dd>
            </div>
          ))}
        </dl>
      </section>

      <div className="mt-14 border-t border-slate-200 pt-6 text-sm text-slate-500">
        <p>
          © {new Date().getFullYear()} {SITE_NAME}. Ứng dụng chạy hoàn toàn trong trình duyệt.{' '}
          <Link href="/" className="font-medium text-blue-700 hover:underline">
            Về trang chủ
          </Link>
        </p>
        <div className="mt-4">
          <ChoDevBadge />
        </div>
      </div>
    </div>
  );
}
