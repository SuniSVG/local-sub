import type { MetadataRoute } from 'next';
import { SITE_URL } from '@/lib/site';

// Bắt buộc khi output: 'export' để Next sinh robots.txt tĩnh.
export const dynamic = 'force-static';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: '*', allow: '/' }],
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
