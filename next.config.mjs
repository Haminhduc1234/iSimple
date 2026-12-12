/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  images: {
    unoptimized: true,
  },
  experimental: {
    serverComponentsExternalPackages: ["firebase-admin"],
    optimizePackageImports: ["firebase"],
  },
};

export default nextConfig;
