// ==========================================================================
// FOTO DE PERFIL (PUT y DELETE /api/cuenta/foto)
// Una foto por persona, en perfiles_usuarios.foto_perfil_url. Se guarda con lib/fotos.ts en la
// carpeta "perfiles" (Vercel Blob o disco); al cambiarla o quitarla se borra la anterior. La
// página ya la recorta cuadrada y la reduce; aquí se revisa el contenido (JPG, PNG o WebP).
// ==========================================================================
import { obtenerPool } from "@/lib/db";
import { borrarFotos, guardarFotos, leerArchivos, revisarArchivos, validarFotos } from "@/lib/fotos";
import { ErrorHttp } from "@/lib/http";

export async function cambiarFotoPerfil(usuarioId: number, archivos: File[]): Promise<string> {
  if (archivos.length !== 1) throw new ErrorHttp(400, "Elige una foto.");
  const errorArchivos = revisarArchivos(archivos);
  if (errorArchivos) throw new ErrorHttp(400, errorArchivos);
  const fotos = await leerArchivos(archivos);
  const errorFotos = validarFotos(fotos);
  if (errorFotos) throw new ErrorHttp(400, errorFotos);
  const [url] = await guardarFotos(fotos, "perfiles");
  try {
    // La anterior se lee y se cambia en una sola consulta: dos cambios a la vez no dejan huérfanas
    const { rows } = await obtenerPool().query<{ anterior: string | null }>(
      `UPDATE perfiles_usuarios p SET foto_perfil_url = $2
       FROM (SELECT foto_perfil_url AS anterior FROM perfiles_usuarios WHERE usuario_id = $1 FOR UPDATE) a
       WHERE p.usuario_id = $1
       RETURNING a.anterior`,
      [usuarioId, url]
    );
    if (!rows.length) throw new ErrorHttp(404, "Tu cuenta no tiene perfil.");
    if (rows[0].anterior) await borrarFotos([rows[0].anterior]);
    return url;
  } catch (err) {
    await borrarFotos([url]);
    throw err;
  }
}

export async function quitarFotoPerfil(usuarioId: number): Promise<void> {
  const { rows } = await obtenerPool().query<{ anterior: string | null }>(
    `UPDATE perfiles_usuarios p SET foto_perfil_url = NULL
     FROM (SELECT foto_perfil_url AS anterior FROM perfiles_usuarios WHERE usuario_id = $1 FOR UPDATE) a
     WHERE p.usuario_id = $1
     RETURNING a.anterior`,
    [usuarioId]
  );
  if (rows[0]?.anterior) await borrarFotos([rows[0].anterior]);
}
