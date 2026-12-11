/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // The pipeline makes long model calls; give the serverless functions room.
  serverExternalPackages: ["@anthropic-ai/sdk"],
};
export default nextConfig;
