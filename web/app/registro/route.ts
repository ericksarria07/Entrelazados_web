// POST /registro: crea una cuenta de Proveedor o Emprendedor (nunca de administrador).
// Si hay que confirmar el correo, la cuenta nace sin verificar y con un enlace de 24 h.
import bcrypt from "bcryptjs";
import { rondasBcrypt, urlPublica, verificarCorreo } from "@/lib/config";
import { LARGO_MINIMO_CONTRASENA, enviarEnlaceVerificacion, hashToken, nuevoToken } from "@/lib/cuentas";
import { esCorreoTemporal } from "@/lib/correos-temporales";
import { enTransaccion } from "@/lib/db";
import { ubicarDepartamento } from "@/lib/departamentos";
import { ErrorHttp, json, leerCuerpo, ruta } from "@/lib/http";
import { VERSION_LEGAL } from "@/lib/legal";
import { ipDe, limite } from "@/lib/limites";
import { MENSAJE_ROBOT, pareceRobot } from "@/lib/robots";
import { REGEX_EMAIL, textoLimpio } from "@/lib/utilidades";

const ERROR_REGISTRO = "El correo ya está registrado o hubo un error.";
const opcional = (valor: unknown) => (valor === undefined || valor === null || valor === "" ? null : valor);

export const POST = ruta(async (req) => {
  await limite("registro", ipDe(req)).consumir();
  await limite("registroDia", ipDe(req)).consumir();
  if (await pareceRobot()) throw new ErrorHttp(403, MENSAJE_ROBOT);
  const b = await leerCuerpo(req);
  const nombreDepartamento = textoLimpio(b.deptoId);
  const passwordPlano = b.password || b.contrasena;
  const emailLimpio = textoLimpio(b.email);
  const rol = String(b.rol || "");

  if (!nombreDepartamento || !emailLimpio || !b.nombre || !rol || !passwordPlano) {
    throw new ErrorHttp(400, "Por favor, completa todos los campos obligatorios.");
  }
  if (typeof passwordPlano !== "string" || passwordPlano.length < LARGO_MINIMO_CONTRASENA) {
    throw new ErrorHttp(400, `La contraseña debe tener al menos ${LARGO_MINIMO_CONTRASENA} caracteres.`);
  }
  const rolMinus = rol.toLowerCase();
  if (!["proveedor", "emprendedor"].includes(rolMinus)) {
    throw new ErrorHttp(400, "Rol no válido.");
  }
  if (!REGEX_EMAIL.test(emailLimpio)) {
    throw new ErrorHttp(
      400,
      "El correo electrónico no es válido. Debe incluir el dominio completo (ejemplo: usuario@gmail.com)."
    );
  }
  if (esCorreoTemporal(emailLimpio)) {
    throw new ErrorHttp(400, "Usá un correo permanente: a los correos temporales no te llegarían los avisos de tus tratos.");
  }

  // La página manda la versión que mostró: se guarda como constancia de qué aceptó y cuándo
  if (!b.terminosVersion) throw new ErrorHttp(400, "Para crear la cuenta, aceptá los términos y la política de privacidad.");
  if (b.terminosVersion !== VERSION_LEGAL) {
    throw new ErrorHttp(409, "Los términos cambiaron mientras llenabas el formulario. Recargá la página para ver la versión nueva.");
  }

  // Uno de los 17 departamentos, con su nombre oficial ("leon" → "León")
  const departamento = ubicarDepartamento(nombreDepartamento);
  if (!departamento) throw new ErrorHttp(400, "Elegí uno de los departamentos de Nicaragua.");

  // La contraseña se guarda cifrada con bcrypt, nunca en texto plano
  const passwordHash = await bcrypt.hash(passwordPlano, rondasBcrypt);
  const confirmar = verificarCorreo();
  const tokenVerificacion = confirmar ? nuevoToken() : null;

  try {
    await enTransaccion(async (c) => {
      // El departamento se crea si todavía no existe
      const {
        rows: [depto],
      } = await c.query(
        `INSERT INTO departamentos (nombre_departamento) VALUES ($1)
         ON CONFLICT (nombre_departamento) DO UPDATE SET nombre_departamento = EXCLUDED.nombre_departamento
         RETURNING departamento_id`,
        [departamento.nombre]
      );

      const {
        rows: [usuario],
      } = await c.query(
        `INSERT INTO usuarios (correo_electronico, contrasena_hash, tipo_rol, estado_cuenta,
                               correo_verificado, token_verificacion, expiracion_verificacion,
                               terminos_version, terminos_aceptados_en)
         VALUES ($1, $2, $3, 'Activo', $4::boolean, $5, CASE WHEN $4::boolean THEN NULL ELSE now() + interval '24 hours' END, $6, now())
         RETURNING usuario_id`,
        [emailLimpio, passwordHash, rol, !confirmar, tokenVerificacion && hashToken(tokenVerificacion), VERSION_LEGAL]
      );
      const usuarioId = usuario.usuario_id;

      await c.query(
        "INSERT INTO perfiles_usuarios (usuario_id, nombre_razon_social, telefono_whatsapp, departamento_id) VALUES ($1, $2, $3, $4)",
        [usuarioId, String(b.nombre), String(b.telefono || ""), depto.departamento_id]
      );

      if (rolMinus === "proveedor") {
        await c.query(
          `INSERT INTO proveedores (usuario_id, numero_ruc, nombre_comercial, tipo_materia_prima_principal, descripcion_empresa)
           VALUES ($1, $2, $3, $4, $5)`,
          [usuarioId, opcional(b.numeroRuc), b.nombreComercial || b.nombre, opcional(b.tipoMateriaPrimaPrincipal), opcional(b.descripcionEmpresa)]
        );
      } else {
        const capacidad = parseInt(String(b.capacidadProduccionMensual), 10);
        await c.query(
          `INSERT INTO emprendedores (usuario_id, nombre_marca, especialidad_calzado, capacidad_produccion_mensual)
           VALUES ($1, $2, $3, $4)`,
          [usuarioId, b.nombreMarca || b.nombre, opcional(b.especialidadCalzado), Number.isNaN(capacidad) ? null : capacidad]
        );
      }
    });
  } catch (err) {
    // Correo duplicado (23505) o cualquier otro fallo: el mismo mensaje que Express
    if ((err as { code?: string }).code !== "23505") console.error("❌ Error en el registro:", (err as Error).message);
    throw new ErrorHttp(500, ERROR_REGISTRO);
  }

  if (!confirmar) return json({ message: "¡Registro exitoso en la plataforma!" });
  enviarEnlaceVerificacion(emailLimpio, tokenVerificacion!, urlPublica(req));
  return json({
    message: `¡Registro exitoso! Te enviamos un correo a ${emailLimpio} para confirmar tu cuenta. Abrí el enlace antes de iniciar sesión.`,
    verificacionPendiente: true,
  });
});
