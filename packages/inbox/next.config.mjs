/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  experimental: {
    serverComponentsExternalPackages: ['@temporalio/client', '@temporalio/common'],
  },
  transpilePackages: ['@bpm/shared'],
};

export default nextConfig;
