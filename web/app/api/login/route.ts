// POST /api/login: guarda la sesión (JWT de 8 h) en la cookie httpOnly "sesion" y devuelve
// los datos que guarda la página (id, nombre, rol...) y cuándo vence. El token ya no va en el
// cuerpo: JavaScript de la página no puede leerlo (ROADMAP 2.1).
// Solo los intentos fallidos gastan el límite de LIMITE_LOGIN.
// Con verificación en dos pasos (lib/dos-pasos.ts) la contraseña correcta NO abre la sesión:
// responde { dosPasos: true, metodo } y deja la cookie "dos_pasos"; la abre /api/login/codigo.
import { createHash } from "node:crypto";
import bcrypt from "bcryptjs";
import { cookies } from "next/headers";
import { rondasBcrypt } from "@/lib/config";
import { contrasenaCoincide, esHashBcrypt } from "@/lib/cuentas";
import { COOKIE_DOS_PASOS, firmarDesafio, mandarCodigoCorreo, opcionesCookieDesafio } from "@/lib/dos-pasos";
import { ErrorHttp, json, leerCuerpo, ruta } from "@/lib/http";
import { abrirSesion, cuentaParaEntrar } from "@/lib/inicio-sesion";
import { ipDe, limite } from "@/lib/limites";
import { exigirNoSuspendida } from "@/lib/sesion";
import { REGEX_EMAIL, textoLimpio } from "@/lib/utilidades";

// Dos límites de intentos fallidos: por IP y por cuenta. El de la cuenta frena a quien prueba
// contraseñas contra un mismo correo desde muchas IPs. Su clave es un hash del correo (no se
// guarda el correo en limites_uso ni en los registros) y cuenta igual exista o no la cuenta,
// para que la respuesta no revele qué correos están registrados.
export const POST = ruta(async (req) => {
  const b = await leerCuerpo(req);
  const porIp = limite("login", ipDe(req));
  const correo = textoLimpio(b.email).toLowerCase();
  const porCuenta = correo ? limite("loginCuenta", claveDeCorreo(correo)) : null;
  const entrar = () => iniciarSesion(b);
  return porIp.intentar(
    // Solo la contraseña equivocada cuenta contra la cuenta (no un correo mal escrito ni el 403)
    () => (porCuenta ? porCuenta.intentar(entrar, (err) => esError(err, 401)) : entrar()),
    // Si lo frenó el límite de la cuenta no se probó ninguna contraseña: no gasta el de la IP
    (err) => !esError(err, 429)
  );
});

const esError = (err: unknown, status: number) => err instanceof ErrorHttp && err.status === status;

const claveDeCorreo = (correo: string) => createHash("sha256").update(correo).digest("hex").slice(0, 32);

let hashFalso: Promise<string> | undefined;
const hashDeMentira = () => (hashFalso ??= bcrypt.hash("cuenta-que-no-existe", rondasBcrypt));

async function iniciarSesion(b: Awaited<ReturnType<typeof leerCuerpo>>) {
  const emailLimpio = textoLimpio(b.email);
  const passIngresada = b.password || b.contrasena;

  if (!emailLimpio || !REGEX_EMAIL.test(emailLimpio)) throw new ErrorHttp(400, "Ingresá un correo electrónico válido.");
  if (!passIngresada) throw new ErrorHttp(400, "Ingresá tu contraseña.");

  const usuario = await cuentaParaEntrar("correo", emailLimpio);

  const incorrecto = new ErrorHttp(401, "Correo o contraseña incorrectos.");
  if (!usuario) {
    // Se compara igual contra un hash de mentira: así la respuesta tarda lo mismo exista o
    // no la cuenta, y medir el tiempo no revela qué correos están registrados
    await bcrypt.compare(String(passIngresada), await hashDeMentira());
    throw incorrecto;
  }

  const hashGuardado: string = usuario.contrasena_hash || "";
  // Solo hashes bcrypt. Si lo guardado no lo es (nunca debería pasar), se compara igual contra el
  // hash de mentira para que tarde lo mismo, y se rechaza.
  if (!esHashBcrypt(hashGuardado)) {
    await bcrypt.compare(String(passIngresada), await hashDeMentira());
    throw incorrecto;
  }
  if (!(await contrasenaCoincide(String(passIngresada), hashGuardado))) throw incorrecto;

  exigirNoSuspendida(usuario);

  // Cuenta nueva que todavía no abrió el enlace de confirmación
  if (usuario.correo_verificado === false) {
    throw new ErrorHttp(
      403,
      "Antes de entrar, confirmá tu correo: abrí el enlace que te enviamos al registrarte. Si no te llegó (revisá también Spam), pedí otro aquí.",
      { verificacionPendiente: true }
    );
  }

  if (usuario.dos_pasos_metodo) {
    (await cookies()).set(COOKIE_DOS_PASOS, firmarDesafio(usuario), opcionesCookieDesafio());
    let message = usuario.dos_pasos_metodo === "app" ? "Escribí el código de 6 dígitos de tu app de autenticación." : "";
    if (usuario.dos_pasos_metodo === "correo") {
      // Si el correo no sale (o ya se mandaron muchos), igual se puede usar un código de respaldo
      message = await mandarCodigoCorreo(usuario, "entrar").then(
        () => "Te enviamos un código de 6 dígitos a tu correo. Revisá también la carpeta de Spam.",
        (err: unknown) => {
          if (err instanceof ErrorHttp && err.status === 429) return "Ya te enviamos varios códigos: usá el último que te llegó o un código de respaldo.";
          console.error("❌ No se pudo enviar el código de dos pasos:", (err as Error)?.message);
          return "No pudimos enviarte el código por correo. Usá un código de respaldo o intentalo en unos minutos.";
        }
      );
    }
    return json({ dosPasos: true, metodo: usuario.dos_pasos_metodo, message });
  }

  return json(await abrirSesion(usuario));
}
