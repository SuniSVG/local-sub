import type { NextConfig } from 'next';

/**
 * LocalSub Studio là ứng dụng hoàn toàn phía trình duyệt (Whisper, FFmpeg.wasm,
 * WebLLM, VieNeu chạy trong Web Worker). Không có API route hay server runtime,
 * nên build dưới dạng site tĩnh (`out/`) để deploy lên Netlify không cần plugin.
 */
const nextConfig: NextConfig = {
  output: 'export',
  reactStrictMode: true,
  trailingSlash: false,
  images: {
    unoptimized: true,
  },
  typescript: {
    ignoreBuildErrors: false,
  },
  eslint: {
    ignoreDuringBuilds: true,
  },
  transpilePackages: ['motion'],
  webpack: (config, { isServer }) => {
    if (isServer) {
      config.resolve.alias = {
        ...config.resolve.alias,
        '@mlc-ai/web-llm': false,
        '@huggingface/transformers': false,
        '@ffmpeg/ffmpeg': false,
        '@ffmpeg/util': false,
      };
    } else {
      config.resolve.alias = {
        ...config.resolve.alias,
        sharp$: false,
        'onnxruntime-node$': false,
      };
    }
    return config;
  },
};

export default nextConfig;
