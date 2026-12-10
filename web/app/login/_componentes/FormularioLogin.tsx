"use client";
// Formulario de inicio de sesión. Misma lógica que la vieja login.html:
// - si la cookie de sesión todavía sirve (GET /api/sesion), va directo al inicio según el
//   rol; si ya no sirve, se borra lo guardado en el navegador;
// - POST /api/login deja la sesión en la cookie httpOnly y aquí se guardan los datos que
//   no son secretos (lib/cliente/sesion.ts);
// - cuenta sin confirmar: ofrece reenviar el enlace.
import { type FormEvent, useEffect, useState } from "react";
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

export default function FormularioLogin() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [enviando, setEnviando] = useState(false);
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
      const data = await leerJSON<DatosLogin & { message?: string; verificacionPendiente?: boolean }>(res);

      if (res.ok) {
        guardarSesion(correo, data);
        avisarAlLlegar(`¡Hola de nuevo, ${data.nombre}!`);
        irAlInicio(data.rol);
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

  // Lleva a la página de recuperación, con el correo ya escrito si el usuario lo puso
  function solicitarRecuperacion(evento: React.MouseEvent) {
    evento.preventDefault();
    const correo = email.trim();
    router.push("/restablecer" + (REGEX_EMAIL.test(correo) ? "?email=" + encodeURIComponent(correo) : ""));
  }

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
