/** @type {import('next').NextConfig} */
const basePath = (process.env.NEXT_PUBLIC_BASE_PATH || '').trim().replace(/\/+$/, '');

const nextConfig = {
  ...(basePath ? { basePath } : {}),
  images: { unoptimized: true },
  output: 'standalone',
  poweredByHeader: false,
};

export default nextConfig;
