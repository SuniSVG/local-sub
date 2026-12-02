# LocalSub Studio

Tạo và dịch phụ đề video ngay trong trình duyệt. Tách âm thanh 16 kHz, nhận dạng giọng nói Whisper
(Transformers.js, WebGPU/WASM), dịch phụ đề qua bộ dịch cắm rời và render video có phụ đề bằng FFmpeg.wasm.
Video không được tải lên máy chủ.

## Chạy local

Yêu cầu: Node.js 20.9+ (khuyến nghị 22).

```bash
npm install
npm run dev        # http://localhost:3000
```

Các lệnh khác:

- `npm run build`: build static site vào thư mục `out/`
- `npm run lint`: kiểm tra ESLint
- `npm run typecheck`: kiểm tra TypeScript

Không cần API key nào.

## Deploy lên Netlify

Cách 1: kết nối Git (khuyến nghị). `netlify.toml` đã khai báo sẵn build command `npm run build`, thư mục
publish `out` và Node 22. Chỉ cần chọn repo và Deploy.

Cách 2: kéo-thả thư mục. Chạy `npm run build`, rồi kéo thư mục `out/` vào trang Netlify Drop.

Biến môi trường tùy chọn (Site configuration > Environment variables):

- `NEXT_PUBLIC_SITE_URL`: tên miền chính thức, ví dụ `https://localsub.example.com`. Dùng cho canonical,
  sitemap và Open Graph. Nếu không đặt, hệ thống lấy biến `URL` do Netlify cấp.

## SEO đã có

- Metadata tiếng Việt đầy đủ (title, description, keywords), canonical, robots, Open Graph và Twitter card.
- Ảnh chia sẻ `public/og-image.png` (1200×630).
- JSON-LD: `WebSite`, `SoftwareApplication` và `FAQPage`.
- Nội dung tĩnh được render sẵn trong HTML (tính năng, các bước sử dụng, FAQ), giúp công cụ tìm kiếm đọc được
  ngay cả khi JavaScript chưa chạy.
- `sitemap.xml` và `robots.txt` được sinh tĩnh khi build.
- Font tự host (`@fontsource`), không gọi Google Fonts lúc build hay lúc chạy.

## Kiến trúc

- `app/`: layout, trang chủ, metadata, sitemap, robots.
- `components/`: giao diện studio và phần nội dung SEO (`components/seo/`).
- `lib/`: pipeline âm thanh, FFmpeg renderer, bộ dịch (`lib/translators/`), client của worker.
- `workers/`: Whisper (`ai.worker.ts`), WebLLM và VieNeu TTS chạy trong Web Worker.

Lưu ý: model và thư viện được tải từ Hugging Face và jsDelivr ở lần dùng đầu tiên, sau đó lưu cache trình duyệt.
