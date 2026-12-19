// ==========================================================================
// ELIMINAR MI CUENTA (DELETE /api/cuenta)
//
// Se borra lo que es solo de la persona: perfil, datos del negocio, publicaciones con sus
// fotos, favoritos, alertas, consumos de la calculadora, inventario, proveedores que seguía, pedidos de cotización y cotizaciones, compras en grupo, y avisos. Lo que también es de otras personas (tratos, mensajes,
// calificaciones y pujas de subastas cerradas) se conserva, y la fila de usuarios queda sin
// datos personales: se ve como «Cuenta eliminada». El correo queda libre para registrarse otra vez.
// Las denuncias pendientes esperan a que se revisen (al cerrarlas se vacía su copia): si no, bastaría
// con eliminar la cuenta para borrar la prueba.
//
// No se puede con algo a medias con otra persona: tratos abiertos, una subasta propia con
// pujas o una subasta que la persona va ganando.
//
// Es distinto de DELETE /api/admin/usuarios/[id], que borra también lo de la otra parte.
// ==========================================================================
import { contrasenaCoincide, nuevoToken } from "@/lib/cuentas";
import { enTransaccion, obtenerPool } from "@/lib/db";
import { clavePunto } from "@/lib/distancias-reglas";
import { borrarFotosChat } from "@/lib/fotos-chat";
import { borrarFotos } from "@/lib/fotos";
import { cancelarGruposDeCuenta } from "@/lib/grupos";
import { ErrorHttp } from "@/lib/http";
import { enviarNotificaciones } from "@/lib/notificaciones";
import { NOMBRE_ELIMINADA, correoEliminado } from "@/lib/legal";
import { limite } from "@/lib/limites";
import { esRolAdmin, type Usuario } from "@/lib/sesion";
import { aTodos, revocarTiempoReal } from "@/lib/tiempo-real";
import { leerFotosAntiguas } from "@/lib/utilidades";
import { borrarDocumentos, documentosDe } from "@/lib/verificacion";

const cuantos = (n: number, uno: string, varios: string) => (n === 1 ? `1 ${uno}` : `${n} ${varios}`);

// Devuelve el correo que tenía la cuenta, para mandarle la confirmación
export async function eliminarCuenta(usuario: Usuario, contrasena: unknown): Promise<string> {
  if (esRolAdmin(usuario.rol)) throw new ErrorHttp(403, "Una cuenta de administrador no se elimina desde aquí.");
  if (typeof contrasena !== "string" || !contrasena) throw new ErrorHttp(400, "Escribí tu contraseña.", { campo: "contrasena" });
  const intentos = limite("clave", `u${usuario.id}`);
  await intentos.comprobar();
  const yo = usuario.id;
  const {
    rows: [guardada],
  } = await obtenerPool().query<{ contrasena_hash: string }>("SELECT contrasena_hash FROM usuarios WHERE usuario_id = $1", [yo]);
  if (!guardada || !(await contrasenaCoincide(contrasena, guardada.contrasena_hash))) {
    await intentos.sumarFallo();
    // 403 y no 401: la sesión sigue siendo válida
    throw new ErrorHttp(403, "La contraseña no es correcta.", { campo: "contrasena" });
  }

  const r = await enTransaccion(async (c) => {
    // Se bloquea en el mismo orden que las compras, las pujas y el cierre (publicación, subasta,
    // cuenta): así una compra o una puja que está entrando se ve completa o no entra.
    const { rows: ofertas } = await c.query<{ oferta_id: number; fotos: string | null }>(
      "SELECT oferta_id, fotos FROM ofertas WHERE proveedor_id = $1 ORDER BY oferta_id FOR UPDATE",
      [yo]
    );
    const { rows: activas } = await c.query<{ subasta_id: number; proveedor_id: number }>(
      `SELECT subasta_id, proveedor_id FROM subastas
       WHERE estado = 'Activa' AND (proveedor_id = $1 OR subasta_id IN (SELECT subasta_id FROM pujas WHERE emprendedor_id = $1))
       ORDER BY subasta_id FOR UPDATE`,
      [yo]
    );
    const {
      rows: [cuenta],
    } = await c.query<{ correo_electronico: string }>(
      "SELECT correo_electronico FROM usuarios WHERE usuario_id = $1 AND eliminada_en IS NULL FOR UPDATE",
      [yo]
    );
    if (!cuenta) throw new ErrorHttp(401, "La cuenta ya no existe.");

    // Gana la puja más alta; en un empate, la que llegó primero (igual que lib/cierre-subastas.ts)
    const { rows: lideres } = await c.query<{ subasta_id: number; emprendedor_id: number }>(
      `SELECT DISTINCT ON (subasta_id) subasta_id, emprendedor_id FROM pujas WHERE subasta_id = ANY($1)
       ORDER BY subasta_id, monto_puja DESC, fecha_puja, puja_id`,
      [activas.map((s) => s.subasta_id)]
    );
    const {
      rows: [{ abiertos }],
    } = await c.query<{ abiertos: number }>(
      `SELECT count(*)::int AS abiertos FROM tratos_cerrados
       WHERE (proveedor_id = $1 OR emprendedor_id = $1) AND estado_trato IN ('Pendiente', 'EnProceso')`,
      [yo]
    );
    const mias = new Set(activas.filter((s) => s.proveedor_id === yo).map((s) => s.subasta_id));
    const conPujas = lideres.filter((l) => mias.has(l.subasta_id)).length;
    const ganando = lideres.filter((l) => l.emprendedor_id === yo).length;
    const pendientes = [
      abiertos && `${cuantos(abiertos, "trato abierto", "tratos abiertos")}: complétalos o cancélalos en tu dashboard`,
      conPujas && `${cuantos(conPujas, "subasta tuya con pujas", "subastas tuyas con pujas")}: espera a que cierren`,
      ganando && `${cuantos(ganando, "subasta que vas ganando", "subastas que vas ganando")}: espera a que cierren`,
    ].filter((x): x is string => !!x);
    if (pendientes.length) {
      throw new ErrorHttp(409, `Todavía no podés eliminar tu cuenta. Tenés ${pendientes.join("; y ")}.`, { tratos: abiertos, subastasConPujas: conPujas, subastasGanando: ganando });
    }

    const idsOfertas = ofertas.map((o) => o.oferta_id);
    const { rows: fotos } = await c.query<{ foto_url: string }>("SELECT foto_url FROM fotos_ofertas WHERE oferta_id = ANY($1)", [idsOfertas]);
    const {
      rows: [perfil],
    } = await c.query<{ latitud: number | null; longitud: number | null; foto_perfil_url: string | null }>(
      "SELECT latitud, longitud, foto_perfil_url FROM perfiles_usuarios WHERE usuario_id = $1",
      [yo]
    );

    // Avisos de otras personas que la nombran o que llevan a sus publicaciones
    await c.query(
      `DELETE FROM notificaciones WHERE usuario_id = $1
         OR (tipo = 'SolicitudCompra'
             AND referencia_id IN (SELECT trato_id FROM tratos_cerrados WHERE proveedor_id = $1 OR emprendedor_id = $1))
         OR (tipo IN ('AlertaBusqueda', 'FavoritoRebajado') AND referencia_id = ANY($2))`,
      [yo, idsOfertas]
    );
    await c.query("DELETE FROM bloqueos WHERE bloqueador_id = $1 OR bloqueado_id = $1", [yo]);
    await c.query("DELETE FROM denuncias WHERE (denunciante_id = $1 OR denunciado_id = $1) AND estado <> 'Pendiente'", [yo]);
    // Pujas que ya iban perdiendo en subastas abiertas; las de subastas cerradas se conservan
    await c.query("DELETE FROM pujas WHERE emprendedor_id = $1 AND subasta_id = ANY($2)", [yo, activas.map((s) => s.subasta_id)]);
    await c.query("DELETE FROM subastas s WHERE proveedor_id = $1 AND NOT EXISTS (SELECT 1 FROM pujas p WHERE p.subasta_id = s.subasta_id)", [yo]);
    // Compras en grupo: antes de borrar sus publicaciones (la cascada las borraría sin avisar)
    const avisosGrupos = await cancelarGruposDeCuenta(c, yo);
    await c.query("DELETE FROM ofertas WHERE proveedor_id = $1", [yo]); // fotos y favoritos, en cascada
    const documentos = await documentosDe(c, yo);
    for (const tabla of ["favoritos", "alertas_busqueda", "consumos_taller", "inventario_movimientos", "inventario_taller", "recordatorios_reposicion", "verificaciones_antifraude", "proveedores", "emprendedores"]) {
      await c.query(`DELETE FROM ${tabla} WHERE usuario_id = $1`, [yo]);
    }
    // A quién seguía y quiénes la seguían (la cuenta no se borra, se anonimiza: el CASCADE no corre)
    await c.query("DELETE FROM seguimientos WHERE seguidor_id = $1 OR proveedor_id = $1", [yo]);
    // Sus pedidos de cotización (con las cotizaciones que recibieron) y las cotizaciones que mandó
    await c.query("DELETE FROM pedidos_cotizacion WHERE emprendedor_id = $1", [yo]);
    await c.query("DELETE FROM cotizaciones WHERE proveedor_id = $1", [yo]);
    if (perfil && perfil.latitud !== null && perfil.longitud !== null) {
      await c.query("DELETE FROM rutas_calculadas WHERE origen = $1 OR destino = $1", [clavePunto({ lat: perfil.latitud, lng: perfil.longitud })]);
    }
    // El departamento se queda: la columna es obligatoria y por sí solo no identifica a nadie
    await c.query(
      `UPDATE perfiles_usuarios SET nombre_razon_social = $2, telefono_whatsapp = '', direccion_exacta = NULL,
              foto_perfil_url = NULL, latitud = NULL, longitud = NULL
       WHERE usuario_id = $1`,
      [yo, NOMBRE_ELIMINADA]
    );
    // Contraseña al azar que nadie conoce; la versión nueva cierra todas las sesiones
    await c.query(
      `UPDATE usuarios SET correo_electronico = $2, contrasena_hash = $3, estado_cuenta = 'Inactivo', eliminada_en = now(),
              version_sesion = version_sesion + 1, token_recuperacion = NULL, expiracion_token = NULL,
              token_verificacion = NULL, expiracion_verificacion = NULL,
              dos_pasos_metodo = NULL, dos_pasos_secreto = NULL, dos_pasos_ultimo_paso = NULL
       WHERE usuario_id = $1`,
      [yo, correoEliminado(yo), nuevoToken()]
    );
    await c.query("DELETE FROM codigos_dos_pasos WHERE usuario_id = $1", [yo]);
    await c.query("DELETE FROM codigos_recuperacion WHERE usuario_id = $1", [yo]);
    // Las fotos que mandó por el chat: los mensajes se conservan, las fotos no
    const { rows: fotosChat } = await c.query<{ foto_url: string }>(
      "UPDATE mensajes_chat m SET foto_url = NULL FROM (SELECT mensaje_id, foto_url FROM mensajes_chat WHERE remitente_id = $1 AND foto_url IS NOT NULL FOR UPDATE) v WHERE m.mensaje_id = v.mensaje_id RETURNING v.foto_url",
      [yo]
    );
    return {
      correo: cuenta.correo_electronico,
      fotosChat: fotosChat.map((f) => f.foto_url),
      documentos,
      fotos: [...fotos.map((f) => f.foto_url), ...ofertas.flatMap((o) => leerFotosAntiguas(o.fotos)), ...(perfil?.foto_perfil_url ? [perfil.foto_perfil_url] : [])],
      habiaSubastas: activas.length > 0,
      avisosGrupos,
    };
  });

  await borrarFotos(r.fotos);
  await borrarFotosChat(r.fotosChat);
  await borrarDocumentos(r.documentos);
  await revocarTiempoReal(yo);
  if (r.habiaSubastas) aTodos("subastas:cambio", { motivo: "cuenta-eliminada" });
  if (r.avisosGrupos.length) {
    await enviarNotificaciones(r.avisosGrupos);
    aTodos("grupos:cambio", { motivo: "cuenta-eliminada" });
  }
  return r.correo;
}
