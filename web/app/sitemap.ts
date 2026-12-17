// /sitemap.xml: las páginas públicas, cada perfil público activo y cada publicación, para los buscadores.
// Consulta la base, así que se arma al atender la petición (connection), no en el build.
import type { MetadataRoute } from "next";
import { connection } from "next/server";
import { urlDelSitio } from "@/lib/config";
import { VERSION_LEGAL } from "@/lib/legal";
import { listarPublicaciones } from "@/lib/publicacion";
import { listarPerfilesPublicos } from "@/lib/usuarios";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  await connection();
  const base = urlDelSitio();
  const publicas: MetadataRoute.Sitemap = [
    { url: `${base}/`, changeFrequency: "daily", priority: 1 },
    { url: `${base}/unirse`, changeFrequency: "monthly", priority: 0.6 },
    { url: `${base}/ayuda`, changeFrequency: "monthly", priority: 0.5 },
    { url: `${base}/calculadora`, changeFrequency: "monthly", priority: 0.6 },
    { url: `${base}/terminos`, lastModified: VERSION_LEGAL, changeFrequency: "yearly", priority: 0.2 },
    { url: `${base}/privacidad`, lastModified: VERSION_LEGAL, changeFrequency: "yearly", priority: 0.2 },
    { url: `${base}/login`, changeFrequency: "monthly", priority: 0.3 },
  ];
  // Si la base no contesta, al menos salen las páginas públicas
  const [perfiles, publicaciones] = await Promise.all([listarPerfilesPublicos().catch(() => []), listarPublicaciones().catch(() => [])]);
  return [
    ...publicas,
    ...perfiles.map((p) => ({
      url: `${base}/perfil-publico?id=${p.id}`,
      lastModified: p.desde,
      changeFrequency: "weekly" as const,
      priority: 0.5,
    })),
    ...publicaciones.map((p) => ({
      url: `${base}/publicacion/${p.id}`,
      lastModified: p.fecha,
      changeFrequency: "weekly" as const,
      priority: 0.6,
    })),
  ];
}
