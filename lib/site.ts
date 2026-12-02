/**
 * Cấu hình trang dùng cho SEO (canonical, sitemap, Open Graph, JSON-LD).
 *
 * Thứ tự ưu tiên khi build:
 *   1. NEXT_PUBLIC_SITE_URL  (bạn tự đặt trong Netlify > Environment variables)
 *   2. URL                   (Netlify tự cấp, ví dụ https://ten-site.netlify.app)
 *   3. Giá trị mặc định bên dưới
 *
 * Khi gắn tên miền riêng, hãy đặt NEXT_PUBLIC_SITE_URL=https://ten-mien-cua-ban.com
 */
const raw =
  process.env.NEXT_PUBLIC_SITE_URL ||
  process.env.URL ||
  'https://localsub-studio.netlify.app';

export const SITE_URL = raw.replace(/\/+$/, '');
export const SITE_NAME = 'LocalSub Studio';
export const SITE_TITLE = 'LocalSub Studio — Tạo & Dịch Phụ Đề Video Trong Trình Duyệt';
export const SITE_DESCRIPTION =
  'Tạo và dịch phụ đề video miễn phí ngay trên trình duyệt: nhận dạng giọng nói Whisper, dịch Anh–Việt, Việt–Anh và xuất file SRT. Video không được tải lên máy chủ.';
