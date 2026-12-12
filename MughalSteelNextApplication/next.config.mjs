/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  images: { unoptimized: true },
  typescript: { ignoreBuildErrors: false },
  allowedDevOrigins: ['127.0.0.1', 'localhost'],
};

export default nextConfig;
