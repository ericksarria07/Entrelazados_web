// ==========================================================================
// SUSPENDER Y REACTIVAR CUENTAS (PUT /api/admin/usuarios/[id]/estado y la corrida de cada hora).
// Al suspender se guarda el motivo, que la persona ve al entrar (lib/sesion.ts, /api/login), y si
// es temporal, cuándo termina. Le llega un correo con el motivo, y otro cuando vuelve a estar activa.
// Las reglas sin base de datos están en lib/suspension-reglas.ts.
// ==========================================================================
import { type Autor, registrar } from "@/lib/bitacora";
import { correoConfigurado, enviarAviso, enviarDespues } from "@/lib/correo";
import { enTransaccion, obtenerPool } from "@/lib/db";
import { ErrorHttp } from "@/lib/http";
import { fechaSuspension, finSuspension, validarSuspension } from "@/lib/suspension-reglas";
import { revocarTiempoReal } from "@/lib/tiempo-real";

export const ESTADOS_CUENTA = ["Activo", "Inactivo", "Suspendido"];

type Cuenta = { correo_electronico: string; antes: string | null };

export async function cambiarEstadoCuenta(usuarioId: number, nuevoEstado: string, body: Record<string, unknown>, urlBase: string, autor: Autor) {
  if (!ESTADOS_CUENTA.includes(nuevoEstado)) throw new ErrorHttp(400, "Estado no válido. Valores admitidos: Activo, Inactivo, Suspendido.");
  const suspension = nuevoEstado === "Suspendido" ? validarSuspension(body) : null;
  if (suspension && "error" in suspension) throw new ErrorHttp(400, suspension.error, { campo: "motivo" });
  const hasta = suspension ? finSuspension(suspension.dias) : null;

  const cuenta = await enTransaccion(async (c) => {
    const {
      rows: [fila],
    } = await c.query<Cuenta>(
      "SELECT correo_electronico, estado_cuenta AS antes FROM usuarios WHERE usuario_id = $1 AND eliminada_en IS NULL FOR UPDATE",
      [usuarioId]
    );
    if (!fila) throw new ErrorHttp(404, "Usuario no encontrado.");
    if (suspension) {
      await c.query(
        `UPDATE usuarios SET estado_cuenta = 'Suspendido', motivo_suspension = $2, suspendida_en = now(), suspendida_hasta = $3
         WHERE usuario_id = $1`,
        [usuarioId, suspension.motivo, hasta]
      );
    } else {
      await c.query(
        "UPDATE usuarios SET estado_cuenta = $2, motivo_suspension = NULL, suspendida_en = NULL, suspendida_hasta = NULL WHERE usuario_id = $1",
        [usuarioId, nuevoEstado]
      );
    }
    await registrar(c, autor, {
      accion: "usuario_estado",
      objetivo: "Usuario",
      objetivoId: usuarioId,
      usuarioId,
      detalle: { antes: fila.antes ?? "Activo", despues: nuevoEstado, ...(suspension && { motivo: suspension.motivo, dias: suspension.dias }) },
    });
    return fila;
  });

  if (suspension) {
    await revocarTiempoReal(usuarioId);
    if (correoConfigurado()) {
      enviarDespues("Aviso de cuenta suspendida", cuenta.correo_electronico, () =>
        enviarAviso(cuenta.correo_electronico, correoSuspension(suspension.motivo, hasta))
      );
    }
    const fin = hasta ? ` hasta el ${fechaSuspension(hasta)}` : " sin fecha de fin";
    return { message: `Cuenta suspendida${fin}. Le avisamos por correo con el motivo.`, suspendidaHasta: hasta };
  }
  if (cuenta.antes === "Suspendido" && nuevoEstado === "Activo" && correoConfigurado()) {
    enviarDespues("Aviso de cuenta reactivada", cuenta.correo_electronico, () => enviarAviso(cuenta.correo_electronico, correoReactivada(urlBase)));
  }
  return { message: `Estado del usuario cambiado a '${nuevoEstado}'.`, suspendidaHasta: null };
}

// La corrida de cada hora: levanta las suspensiones temporales vencidas y avisa por correo
export async function levantarSuspensionesVencidas(urlBase: string): Promise<number> {
  const { rows } = await obtenerPool().query<{ correo_electronico: string }>(
    `UPDATE usuarios SET estado_cuenta = 'Activo', motivo_suspension = NULL, suspendida_en = NULL, suspendida_hasta = NULL
     WHERE estado_cuenta = 'Suspendido' AND suspendida_hasta <= now() AND eliminada_en IS NULL
     RETURNING correo_electronico`
  );
  if (rows.length && correoConfigurado()) {
    const envios = await Promise.allSettled(rows.map((r) => enviarAviso(r.correo_electronico, correoReactivada(urlBase))));
    const fallidos = envios.filter((e) => e.status === "rejected").length;
    if (fallidos) console.error(`❌ No se pudieron enviar ${fallidos} avisos de cuenta reactivada.`);
  }
  return rows.length;
}

function correoSuspension(motivo: string, hasta: Date | null) {
  return {
    asunto: "Tu cuenta de EntreLazados está suspendida",
    titulo: "Cuenta suspendida",
    parrafos: [
      "Un administrador de EntreLazados suspendió tu cuenta. Mientras dure la suspensión no podrás entrar al sitio.",
      `Motivo: ${motivo}`,
      hasta ? `La suspensión termina el ${fechaSuspension(hasta)} (hora de Nicaragua). Ese día te avisaremos por correo.` : "La suspensión no tiene fecha de fin.",
      "Si crees que es un error, responde a este correo y lo revisamos.",
    ],
  };
}

function correoReactivada(urlBase: string) {
  return {
    asunto: "Tu cuenta de EntreLazados está activa otra vez",
    titulo: "Cuenta reactivada",
    parrafos: ["Terminó la suspensión de tu cuenta: ya puedes volver a entrar al sitio."],
    boton: { texto: "Iniciar sesión", enlace: `${urlBase}/login` },
  };
}
