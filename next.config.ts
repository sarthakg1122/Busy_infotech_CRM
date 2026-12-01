import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // bcryptjs and Prisma are server-only; keep them out of the client bundle.
  serverExternalPackages: ["@prisma/client", "bcryptjs"],
};

export default nextConfig;
