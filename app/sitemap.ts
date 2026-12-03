import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";

export default function sitemap(): MetadataRoute.Sitemap {
  const rutas: { path: string; priority: number }[] = [
    { path: "", priority: 1 },
    { path: "/armatupc", priority: 0.9 },
    { path: "/catalogo", priority: 0.9 },
    { path: "/pcs-armadas", priority: 0.8 },
    { path: "/notebooks", priority: 0.7 },
    { path: "/contacto", priority: 0.7 },
  ];
  const ahora = new Date();
  return rutas.map(({ path, priority }) => ({
    url: `${SITE_URL}${path}`,
    lastModified: ahora,
    changeFrequency: "weekly",
    priority,
  }));
}
