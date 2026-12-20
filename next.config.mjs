/** @type {import('next').NextConfig} */
const nextConfig = {
  images: { unoptimized: true },
  // Самодостаточная сборка: .next/standalone/server.js + минимум node_modules.
  // Используется в Docker и при ручном деплое на VPS.
  output: 'standalone',
  poweredByHeader: false,
};

export default nextConfig;
