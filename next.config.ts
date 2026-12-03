import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // El dominio oficial es teslacomputacion.com.ar: la copia en vercel.app redirige ahí
  // para que Google no indexe dos sitios iguales.
  async redirects() {
    return [
      {
        source: "/:path*",
        has: [{ type: "host", value: "tesla-computacion.vercel.app" }],
        destination: "https://teslacomputacion.com.ar/:path*",
        permanent: true,
      },
    ];
  },
  allowedDevOrigins: ["shorten-fade-stuck.ngrok-free.dev"],
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "*.public.blob.vercel-storage.com",
      },
    ],
  },
};

export default nextConfig;
