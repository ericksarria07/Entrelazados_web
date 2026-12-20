// ==========================================================================
// ABRIR LA SESIÓN (lo comparten /api/login y /api/login/codigo)
//
// Busca la cuenta con lo que hace falta para entrar, firma el JWT, lo deja en la cookie
// httpOnly "sesion" y arma la respuesta que guarda la página (lib/cliente/sesion.ts).
// Si la cuenta tiene verificación en dos pasos, /api/login no llama a abrirSesion: deja un
// desafío (lib/dos-pasos.ts) y la sesión se abre en /api/login/codigo.
// ==========================================================================
import { cookies } from "next/headers";
import { obtenerPool } from "@/lib/db";
import type { CuentaDosPasos } from "@/lib/dos-pasos";
import { COOKIE_SESION, fechasDelToken, firmarToken, opcionesCookieSesion } from "@/lib/sesion";

export type CuentaParaEntrar = CuentaDosPasos & {
  contrasena_hash: string | null;
  tipo_rol: string;
  estado_cuenta: string | null;
  motivo_suspension: string | null;
  suspendida_hasta: Date | null;
  correo_verificado: boolean | null;
  version_sesion: number;
  nombre_razon_social: string | null;
  nombre_departamento: string | null;
};

export async function cuentaParaEntrar(condicion: "correo" | "id", valor: string | number): Promise<CuentaParaEntrar | undefined> {
  const {
    rows: [cuenta],
  } = await obtenerPool().query<CuentaParaEntrar>(
    `SELECT u.usuario_id, u.correo_electronico, u.contrasena_hash, u.tipo_rol, u.estado_cuenta, u.motivo_suspension, u.suspendida_hasta, u.correo_verificado,
            u.version_sesion, u.dos_pasos_metodo, u.dos_pasos_secreto, u.dos_pasos_ultimo_paso,
            p.nombre_razon_social, d.nombre_departamento
     FROM usuarios u
     LEFT JOIN perfiles_usuarios p ON u.usuario_id = p.usuario_id
     LEFT JOIN departamentos d ON p.departamento_id = d.departamento_id
     WHERE ${condicion === "correo" ? "u.correo_electronico" : "u.usuario_id"} = $1`,
    [valor]
  );
  return cuenta;
}

export async function abrirSesion(cuenta: CuentaParaEntrar) {
  const token = firmarToken(cuenta);
  (await cookies()).set(COOKIE_SESION, token, opcionesCookieSesion());
  return {
    id: cuenta.usuario_id,
    nombre: cuenta.nombre_razon_social || "Usuario",
    rol: cuenta.tipo_rol,
    departamento: cuenta.nombre_departamento || "Managua",
    estado: cuenta.estado_cuenta || "Activo",
    sesion: fechasDelToken(token),
  };
}
