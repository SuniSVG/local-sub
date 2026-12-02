import type { Metadata, Viewport } from 'next';
import '@fontsource/outfit/500.css';
import '@fontsource/outfit/600.css';
import '@fontsource/outfit/700.css';
import '@fontsource/plus-jakarta-sans/400.css';
import '@fontsource/plus-jakarta-sans/500.css';
import '@fontsource/plus-jakarta-sans/600.css';
import '@fontsource/plus-jakarta-sans/700.css';
import '@fontsource/jetbrains-mono/400.css';
import '@fontsource/jetbrains-mono/500.css';
import '@fontsource/jetbrains-mono/600.css';
import './globals.css';
import {
  SITE_URL,
  SITE_NAME,
  SITE_TITLE,
  SITE_DESCRIPTION,
} from '@/lib/site';

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: SITE_TITLE,
    template: '%s | LocalSub Studio',
  },
  description: SITE_DESCRIPTION,
  applicationName: SITE_NAME,
  keywords: [
    'tạo phụ đề video',
    'dịch phụ đề',
    'phụ đề tự động',
    'nhận dạng giọng nói',
    'whisper trình duyệt',
    'xuất file SRT',
    'dịch phụ đề Anh Việt',
    'chèn phụ đề vào video',
    'lồng tiếng video',
    'subtitle generator',
    'offline subtitle',
  ],
  authors: [{ name: SITE_NAME, url: SITE_URL }],
  creator: SITE_NAME,
  publisher: SITE_NAME,
  category: 'multimedia',
  alternates: {
    canonical: '/',
    languages: { 'vi-VN': '/' },
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      'max-image-preview': 'large',
      'max-snippet': -1,
      'max-video-preview': -1,
    },
  },
  openGraph: {
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    url: '/',
    siteName: SITE_NAME,
    locale: 'vi_VN',
    type: 'website',
    images: [
      {
        url: '/og-image.png',
        width: 1200,
        height: 630,
        alt: 'LocalSub Studio — tạo và dịch phụ đề video trong trình duyệt',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    images: ['/og-image.png'],
  },
};

export const viewport: Viewport = {
  themeColor: '#2563eb',
  width: 'device-width',
  initialScale: 1,
};

const jsonLd = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'WebSite',
      '@id': `${SITE_URL}/#website`,
      url: SITE_URL,
      name: SITE_NAME,
      description: SITE_DESCRIPTION,
      inLanguage: 'vi-VN',
    },
    {
      '@type': 'SoftwareApplication',
      '@id': `${SITE_URL}/#app`,
      name: SITE_NAME,
      url: SITE_URL,
      description: SITE_DESCRIPTION,
      applicationCategory: 'MultimediaApplication',
      applicationSubCategory: 'Subtitle editor',
      operatingSystem: 'Any (trình duyệt hiện đại: Chrome, Edge, Firefox, Safari)',
      browserRequirements: 'Yêu cầu JavaScript và WebAssembly; WebGPU được dùng nếu có',
      offers: {
        '@type': 'Offer',
        price: '0',
        priceCurrency: 'USD',
      },
      inLanguage: ['vi-VN', 'en'],
      featureList: [
        'Tách âm thanh 16 kHz trong trình duyệt',
        'Nhận dạng giọng nói Whisper (WebGPU hoặc WASM)',
        'Dịch phụ đề Anh–Việt, Việt–Anh, Anh–Pháp',
        'Chỉnh sửa phụ đề theo từng dòng',
        'Xuất file SRT và render video có phụ đề bằng FFmpeg.wasm',
      ],
    },
  ],
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="vi">
      <body
        className="min-h-screen bg-slate-50 text-slate-900 antialiased selection:bg-blue-600/15 selection:text-blue-900"
        suppressHydrationWarning
      >
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
        {children}
      </body>
    </html>
  );
}
