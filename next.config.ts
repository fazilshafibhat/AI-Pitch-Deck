import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // PptxGenJS (PPTX export) uses Node-only modules — load it at runtime instead of bundling it
  serverExternalPackages: ["pptxgenjs"],
};

export default nextConfig;
