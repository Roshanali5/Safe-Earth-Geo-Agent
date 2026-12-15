/** @type {import('next').NextConfig} */
const staticExport = process.env.NEXT_STATIC_EXPORT === "1";
const basePath = process.env.NEXT_PUBLIC_BASE_PATH || "";

const nextConfig = {
  reactStrictMode: true,
  // `npm run build:static` sets NEXT_STATIC_EXPORT=1 and writes a plain
  // static site to frontend/out/, hostable by any static file host or a
  // published Muse static artifact. Normal dev/build stays a Next.js
  // server build, so backend mode keeps working unchanged.
  ...(staticExport
    ? {
        output: "export",
        trailingSlash: true,
        images: { unoptimized: true },
        ...(basePath ? { basePath, assetPrefix: basePath } : {}),
      }
    : {}),
};

export default nextConfig;
