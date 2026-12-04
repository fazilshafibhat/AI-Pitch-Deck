// Plain JS (not next.config.ts): Hostinger's build server can't load Next's native
// compiler (glibc too old), and the WebAssembly fallback can't compile a TS config.

/** @type {import('next').NextConfig} */
const nextConfig = {
  // PptxGenJS (PPTX export) uses Node-only modules — load it at runtime instead of bundling it
  serverExternalPackages: ["pptxgenjs"],
};

export default nextConfig;
