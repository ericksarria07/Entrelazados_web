"use client";
// Formulario de inicio de sesión. Misma lógica que la vieja login.html:
// - si la cookie de sesión todavía sirve (GET /api/sesion), va directo al inicio según el
//   rol; si ya no sirve, se borra lo guardado en el navegador;
// - POST /api/login deja la sesión en la cookie httpOnly y aquí se guardan los datos que
//   no son secretos (lib/cliente/sesion.ts);
// - cuenta sin confirmar: ofrece reenviar el enlace;
// - con verificación en dos pasos ({ dosPasos: true }): pide el código de la app, del correo o
//   uno de respaldo y lo manda a /api/login/codigo, que abre la sesión (lib/dos-pasos.ts).
import { type FormEvent, useEffect, useState } from "react";
import { flushSync } from "react-dom";
import { useRouter } from "next/navigation";
import { avisarAlLlegar, confirmar, informar } from "@/lib/cliente/avisos";
import { ErrorCampo, useErrores } from "@/lib/cliente/errores";
import { rutaParaVolver } from "@/lib/volver-reglas";
import {
  cerrarSesion,
  type DatosLogin,
  guardarSesion,
  inicioSegunRol,
  leerJSON,
  REGEX_EMAIL,
  sesionGuardada,
} from "@/lib/cliente/sesion";

// Al cambiar de sesión se navega completo (no con el router del cliente): así ninguna
// página guardada de cuando no había sesión (que manda a /login) se reutiliza.
// ?volver=/publicacion/12: después de entrar vuelve a esa página. Solo rutas del propio sitio
// (lib/volver-reglas.ts), para no servir de redirección abierta.
function volverA(): string | null {
  return rutaParaVolver(new URLSearchParams(window.location.search).get("volver"), window.location.origin);
}

function irAlInicio(rol: string, reemplazar = false) {
  const destino = new URL(volverA() ?? inicioSegunRol(rol), window.location.origin).href;
  if (reemplazar) window.location.replace(destino);
  else window.location.assign(destino);
}

type SegundoPaso = { metodo: "app" | "correo"; message?: string };
type RespuestaLogin = DatosLogin & { message?: string; verificacionPendiente?: boolean; dosPasos?: boolean; metodo?: "app" | "correo" };

export default function FormularioLogin() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [segundoPaso, setSegundoPaso] = useState<SegundoPaso | null>(null);
  const [codigo, setCodigo] = useState("");
  const { errores, mostrar, limpiar, atributos } = useErrores();
  const router = useRouter();

  // GUARDIÁN: con sesión activa no tiene sentido mostrar el login. Se pregunta al servidor
  // (no basta lo guardado: la cookie pudo vencer y /inicio devolvería aquí otra vez).
  // Corre al abrir la página y también cuando el botón Atrás la saca de la memoria del
  // navegador (bfcache, "pageshow" con persisted): esa copia es de antes de entrar, así que
  // se limpia la contraseña escrita y, si ya hay sesión, se va al inicio.
  useEffect(() => {
    let vivo = true;
    const revisar = () => {
      if (!sesionGuardada()) return;
      fetch("/api/sesion")
        .then(async (res) => {
          if (!vivo) return;
          if (res.ok) irAlInicio(((await res.json()) as { rol: string }).rol, true);
          else await cerrarSesion();
        })
        .catch(() => {});
    };
    const alMostrar = (e: PageTransitionEvent) => {
      if (!e.persisted) return;
      setPassword("");
      setEnviando(false);
      revisar();
    };
    revisar();
    window.addEventListener("pageshow", alMostrar);
    return () => {
      vivo = false;
      window.removeEventListener("pageshow", alMostrar);
    };
  }, []);

  async function procesarLogin(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    const correo = email.trim();
    const clave = password.trim();
    const hayErrores = mostrar({
      "login-email": !REGEX_EMAIL.test(correo) && "Escribe un correo válido con su dominio completo (ejemplo: usuario@gmail.com).",
      "login-password": !clave && "Escribe tu contraseña.",
    });
    if (hayErrores) return;

    setEnviando(true);
    try {
      const res = await fetch("/api/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: correo, password: clave }),
      });
      const data = await leerJSON<RespuestaLogin>(res);

      if (res.ok && data.dosPasos && data.metodo) {
        setPassword("");
        flushSync(() => setSegundoPaso({ metodo: data.metodo!, message: data.message }));
        document.getElementById("login-codigo")?.focus();
        return;
      }
      if (res.ok) {
        entrar(correo, data);
        return;
      }
      if (data.verificacionPendiente) {
        // Cuenta nueva que todavía no confirmó su correo: se ofrece reenviar el enlace
        const reenviar = await confirmar({
          titulo: "Falta confirmar tu correo",
          texto: `${data.message} El enlace nuevo llegará a ${correo}.`,
          aceptar: "Enviar enlace nuevo",
          cancelar: "Cerrar",
        });
        if (reenviar) {
          const reenvio = await fetch("/api/reenviar-verificacion", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ email: correo }),
          });
          const datosReenvio = await leerJSON<{ message?: string }>(reenvio);
          await informar({ titulo: reenvio.ok ? "Revisa tu correo" : "No se pudo enviar", texto: datosReenvio.message || "Inténtalo de nuevo en unos minutos." });
        }
        return;
      }
      mostrar({ general: data.message || "Correo o contraseña incorrectos." });
    } catch {
      mostrar({ general: "Error al conectar con el servidor." });
    } finally {
      setEnviando(false);
    }
  }

  function entrar(correo: string, data: DatosLogin & { codigosRestantes?: number }) {
    guardarSesion(correo, data);
    const quedan = data.codigosRestantes;
    avisarAlLlegar(
      quedan === undefined
        ? `¡Hola de nuevo, ${data.nombre}!`
        : `¡Hola de nuevo, ${data.nombre}! Usaste un código de respaldo: te ${quedan === 1 ? "queda 1" : `quedan ${quedan}`}. Puedes crear códigos nuevos en Mi perfil.`,
      quedan !== undefined && quedan <= 2
    );
    irAlInicio(data.rol);
  }

  function volverAlPrimerPaso(mensaje?: string) {
    flushSync(() => {
      setSegundoPaso(null);
      setCodigo("");
    });
    if (mensaje) mostrar({ general: mensaje });
    document.getElementById("login-password")?.focus();
  }

  async function enviarCodigo(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    if (mostrar({ "login-codigo": !codigo.trim() && "Escribe el código." })) return;
    setEnviando(true);
    try {
      const res = await fetch("/api/login/codigo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ codigo: codigo.trim() }),
      });
      const data = await leerJSON<DatosLogin & { message?: string; reiniciar?: boolean; codigosRestantes?: number }>(res);
      if (res.ok) {
        entrar(email.trim(), data);
        return;
      }
      // El tiempo para escribir el código terminó (o se pasó el límite): se vuelve a la contraseña
      if (data.reiniciar || res.status === 429) return volverAlPrimerPaso(data.message);
      setCodigo("");
      mostrar({ "login-codigo": data.message || "El código no es correcto." });
    } catch {
      mostrar({ general: "Error al conectar con el servidor." });
    } finally {
      setEnviando(false);
    }
  }

  async function reenviarCodigo() {
    setEnviando(true);
    try {
      const res = await fetch("/api/login/codigo/reenviar", { method: "POST" });
      const data = await leerJSON<{ message?: string; reiniciar?: boolean }>(res);
      if (data.reiniciar) return volverAlPrimerPaso(data.message);
      if (res.ok) setSegundoPaso((paso) => paso && { ...paso, message: data.message });
      else mostrar({ "login-codigo": data.message || "No se pudo enviar el código." });
    } catch {
      mostrar({ general: "Error al conectar con el servidor." });
    } finally {
      setEnviando(false);
    }
  }

  // Lleva a la página de recuperación, con el correo ya escrito si el usuario lo puso
  function solicitarRecuperacion(evento: React.MouseEvent) {
    evento.preventDefault();
    const correo = email.trim();
    router.push("/restablecer" + (REGEX_EMAIL.test(correo) ? "?email=" + encodeURIComponent(correo) : ""));
  }

  if (segundoPaso)
    return (
      <form id="form-codigo" onSubmit={enviarCodigo} noValidate aria-labelledby="titulo-segundo-paso">
        <h3 id="titulo-segundo-paso" className="segundo-paso-titulo">
          <i className="ti ti-shield-lock" aria-hidden="true" /> Verificación en dos pasos
        </h3>
        <p className="segundo-paso-texto" id="segundo-paso-texto" role="status">
          {segundoPaso.message ||
            (segundoPaso.metodo === "app" ? "Escribe el código de 6 dígitos de tu app de autenticación." : "Escribe el código que te enviamos por correo.")}
        </p>
        <div className="form-group">
          <label htmlFor="login-codigo">Código</label>
          <div className="input-wrapper">
            <i className="ti ti-key" aria-hidden="true" />
            <input
              type="text"
              id="login-codigo"
              className="form-control"
              inputMode="text"
              autoComplete="one-time-code"
              autoCapitalize="characters"
              spellCheck={false}
              maxLength={20}
              placeholder="123456"
              required
              value={codigo}
              onChange={(e) => {
                setCodigo(e.target.value);
                limpiar("login-codigo");
              }}
              {...atributos("login-codigo")}
              {...(!errores["login-codigo"] ? { "aria-describedby": "login-codigo-ayuda" } : {})}
            />
          </div>
          <p className="segundo-paso-ayuda" id="login-codigo-ayuda">
            ¿No tienes {segundoPaso.metodo === "app" ? "tu teléfono" : "acceso a tu correo"}? Escribe uno de tus códigos de respaldo (como ABCD-EFGH).
          </p>
          <ErrorCampo id="login-codigo" errores={errores} />
        </div>
        <ErrorCampo id="general" errores={errores} />
        <button type="submit" id="btn-enviar-codigo" className="btn-primary" disabled={enviando}>
          {enviando ? (
            <>
              <i className="ti ti-loader" aria-hidden="true" /> Verificando...
            </>
          ) : (
            <>
              <i className="ti ti-login" aria-hidden="true" /> Entrar
            </>
          )}
        </button>
        <div className="segundo-paso-acciones">
          {segundoPaso.metodo === "correo" && (
            <button type="button" className="forgot-link enlace-boton" onClick={reenviarCodigo} disabled={enviando}>
              Enviarme otro código
            </button>
          )}
          <button type="button" className="forgot-link enlace-boton" onClick={() => volverAlPrimerPaso()} disabled={enviando}>
            Volver
          </button>
        </div>
      </form>
    );

  return (
    <form id="loginForm" onSubmit={procesarLogin} noValidate>
      <div className="form-group">
        <label htmlFor="login-email">Correo Electrónico</label>
        <div className="input-wrapper">
          <i className="ti ti-mail" aria-hidden="true" />
          <input
            type="email"
            id="login-email"
            className="form-control"
            placeholder="ejemplo@correo.com"
            pattern="^[^\s@]+@[^\s@]+\.[^\s@]{2,}$"
            title="Ingresa un correo válido con su dominio completo (ejemplo: usuario@gmail.com)"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              limpiar("login-email");
            }}
            {...atributos("login-email")}
          />
        </div>
        <ErrorCampo id="login-email" errores={errores} />
      </div>

      <div className="form-group">
        <label htmlFor="login-password">Contraseña</label>
        <div className="input-wrapper">
          <i className="ti ti-lock" aria-hidden="true" />
          <input
            type="password"
            id="login-password"
            className="form-control"
            placeholder="••••••••"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => {
              setPassword(e.target.value);
              limpiar("login-password");
            }}
            {...atributos("login-password")}
          />
        </div>
        <ErrorCampo id="login-password" errores={errores} />
        <a href="/restablecer" onClick={solicitarRecuperacion} className="forgot-link">
          ¿Olvidaste tu contraseña?
        </a>
      </div>

      <ErrorCampo id="general" errores={errores} />
      <button type="submit" id="btn-submit-login" className="btn-primary" disabled={enviando}>
        {enviando ? (
          <>
            <i className="ti ti-loader" aria-hidden="true" /> Verificando...
          </>
        ) : (
          <>
            <i className="ti ti-login" aria-hidden="true" /> Entrar a la Plataforma
          </>
        )}
      </button>
    </form>
  );
}
