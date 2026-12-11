"use client";
// "Verificación en dos pasos" en Mi perfil (lib/dos-pasos.ts). Opcional: cada persona elige
// recibir el código en una app (Google Authenticator, Authy...) o por correo.
//   apagada   → elegir método → (app: QR y clave | correo: código enviado) → escribir el código
//             → se activa y se muestran los 8 códigos de respaldo UNA sola vez
//   encendida → códigos de respaldo nuevos (pide la contraseña) o desactivar (contraseña + código)
// Los errores de código responden 403 (no 401): api() cerraría la sesión con un 401.
import { useRef, useState, type FormEvent } from "react";
import { flushSync } from "react-dom";
import { api, conJSON } from "@/lib/cliente/api";
import { avisar } from "@/lib/cliente/avisos";
import { ErrorCampo, useErrores } from "@/lib/cliente/errores";

type Metodo = "app" | "correo";
// obligatoria: cuenta de administrador (no la puede desactivar)
export type EstadoDosPasos = { metodo: Metodo | null; codigosRestantes: number; correoDisponible: boolean; obligatoria: boolean };
type Estado = EstadoDosPasos;
type Paso =
  | { tipo: "reposo" }
  | { tipo: "elegir" }
  | { tipo: "confirmar"; metodo: Metodo; qr?: string; secreto?: string; mensaje?: string }
  | { tipo: "codigos"; codigos: string[] }
  | { tipo: "desactivar" }
  | { tipo: "regenerar" };

const SIN_CONEXION = "No se pudo conectar al servidor. Intenta de nuevo en unos minutos.";
const NOMBRE_METODO: Record<Metodo, string> = { app: "una app de autenticación", correo: "un código por correo" };

async function leer<T>(res: Response): Promise<T & { message?: string; campo?: string }> {
  return (await res.json().catch(() => ({}))) as T & { message?: string; campo?: string };
}

// La sesión se renueva al activar o desactivar: se guardan las fechas nuevas como en CambiarClave
function guardarFechas(sesion?: { inicio: number; vence: number }) {
  if (!sesion) return;
  try {
    localStorage.setItem("sesionInicio", String(sesion.inicio));
    localStorage.setItem("sesionVence", String(sesion.vence));
  } catch {
    /* almacenamiento bloqueado: la cookie igual sirve */
  }
}

// inicial: lo arma el servidor con la página (lib/dos-pasos.ts, estadoDosPasos)
// alTerminar: se llama al cerrar la lista de códigos de respaldo (la pantalla obligatoria de los administradores recarga)
export default function DosPasos({ inicial, alTerminar }: { inicial: Estado; alTerminar?: () => void }) {
  const [estado, setEstado] = useState<Estado>(inicial);
  const [paso, setPaso] = useState<Paso>({ tipo: "reposo" });
  const [metodo, setMetodo] = useState<Metodo>("app");
  const [codigo, setCodigo] = useState("");
  const [contrasena, setContrasena] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const { errores, mostrar, limpiar, atributos } = useErrores();
  const titulo = useRef<HTMLHeadingElement>(null);

  // Después de activar, desactivar o crear códigos nuevos
  async function cargar() {
    try {
      const res = await api("/api/cuenta/dos-pasos");
      if (res.ok) setEstado(await leer<Estado>(res));
    } catch {
      /* sin conexión: queda lo último que se sabía */
    }
  }

  // Cambia de paso y lleva el foco al título del bloque nuevo (lectores de pantalla y teclado)
  function ir(nuevo: Paso) {
    flushSync(() => {
      setPaso(nuevo);
      setCodigo("");
      setContrasena("");
      mostrar({});
    });
    titulo.current?.focus();
  }

  async function enviar(url: string, cuerpo: unknown, alSalirBien: (d: Record<string, unknown>) => void | Promise<void>) {
    setOcupado(true);
    try {
      const res = await api(url, conJSON("POST", cuerpo));
      const d = await leer<Record<string, unknown>>(res);
      if (res.ok) await alSalirBien(d);
      else mostrar({ [d.campo ? `dos-pasos-${d.campo}` : "dos-pasos-general"]: d.message || "No se pudo completar." });
    } catch {
      mostrar({ "dos-pasos-general": SIN_CONEXION });
    } finally {
      setOcupado(false);
    }
  }

  const iniciar = (e: FormEvent) => {
    e.preventDefault();
    void enviar("/api/cuenta/dos-pasos/iniciar", { metodo }, (d) =>
      ir({ tipo: "confirmar", metodo, qr: d.qr as string | undefined, secreto: d.secreto as string | undefined, mensaje: d.message as string | undefined })
    );
  };

  const confirmar = (e: FormEvent) => {
    e.preventDefault();
    if (mostrar({ "dos-pasos-codigo": !codigo.trim() && "Escribe el código." })) return;
    void enviar("/api/cuenta/dos-pasos/confirmar", { codigo }, async (d) => {
      guardarFechas(d.sesion as { inicio: number; vence: number });
      ir({ tipo: "codigos", codigos: d.codigos as string[] });
      await cargar();
    });
  };

  const desactivar = (e: FormEvent) => {
    e.preventDefault();
    if (mostrar({ "dos-pasos-contrasena": !contrasena && "Escribe tu contraseña.", "dos-pasos-codigo": !codigo.trim() && "Escribe un código." })) return;
    void enviar("/api/cuenta/dos-pasos/desactivar", { contrasena, codigo }, async (d) => {
      guardarFechas(d.sesion as { inicio: number; vence: number });
      ir({ tipo: "reposo" });
      await cargar();
      avisar((d.message as string) || "Desactivaste la verificación en dos pasos.");
    });
  };

  const regenerar = (e: FormEvent) => {
    e.preventDefault();
    if (mostrar({ "dos-pasos-contrasena": !contrasena && "Escribe tu contraseña." })) return;
    void enviar("/api/cuenta/dos-pasos/codigos-respaldo", { contrasena }, async (d) => {
      ir({ tipo: "codigos", codigos: d.codigos as string[] });
      await cargar();
    });
  };

  const mandarCodigo = () =>
    void enviar("/api/cuenta/dos-pasos/enviar-codigo", {}, (d) => avisar((d.message as string) || "Te enviamos un código."));

  function descargarCodigos(codigos: string[]) {
    const texto = `Códigos de respaldo de EntreLazados\nCada uno sirve una sola vez para entrar si no tienes tu ${
      estado?.metodo === "correo" ? "correo" : "teléfono"
    }.\n\n${codigos.join("\n")}\n`;
    const enlace = document.createElement("a");
    enlace.href = URL.createObjectURL(new Blob([texto], { type: "text/plain;charset=utf-8" }));
    enlace.download = "entrelazados-codigos-de-respaldo.txt";
    enlace.click();
    URL.revokeObjectURL(enlace.href);
  }

  const campoCodigo = (etiqueta: string, ayuda?: string) => (
    <>
      <label className="campo-perfil" htmlFor="dos-pasos-codigo">
        <span className="info-label">{etiqueta}</span>
        <input
          id="dos-pasos-codigo"
          type="text"
          inputMode={paso.tipo === "desactivar" ? "text" : "numeric"}
          autoComplete="one-time-code"
          maxLength={20}
          value={codigo}
          onChange={(e) => {
            setCodigo(e.target.value);
            limpiar("dos-pasos-codigo");
          }}
          required
          {...atributos("dos-pasos-codigo")}
          {...(ayuda && !errores["dos-pasos-codigo"] ? { "aria-describedby": "dos-pasos-codigo-ayuda" } : {})}
        />
      </label>
      {ayuda && (
        <p className="ayuda-clave" id="dos-pasos-codigo-ayuda">
          {ayuda}
        </p>
      )}
      <ErrorCampo id="dos-pasos-codigo" errores={errores} />
    </>
  );

  const campoContrasena = (
    <>
      <label className="campo-perfil" htmlFor="dos-pasos-contrasena">
        <span className="info-label">Tu contraseña</span>
        <input
          id="dos-pasos-contrasena"
          type="password"
          autoComplete="current-password"
          value={contrasena}
          onChange={(e) => {
            setContrasena(e.target.value);
            limpiar("dos-pasos-contrasena");
          }}
          required
          {...atributos("dos-pasos-contrasena")}
        />
      </label>
      <ErrorCampo id="dos-pasos-contrasena" errores={errores} />
    </>
  );

  const botones = (principal: string) => (
    <>
      <ErrorCampo id="dos-pasos-general" errores={errores} />
      <div className="cuenta-botones">
        <button type="button" className="btn-perfil btn-secundario" onClick={() => ir({ tipo: "reposo" })} disabled={ocupado}>
          Cancelar
        </button>
        <button type="submit" className="btn-perfil" disabled={ocupado}>
          {ocupado ? "Un momento…" : principal}
        </button>
      </div>
    </>
  );

  return (
    <div className="dos-pasos" id="dos-pasos">
      <h3 ref={titulo} tabIndex={-1}>
        <i className="ti ti-shield-lock" aria-hidden="true" /> Verificación en dos pasos
      </h3>

      {paso.tipo === "reposo" && (
        <>
          {estado.metodo ? (
            <p id="dos-pasos-estado">
              <strong>Activa</strong>, con {NOMBRE_METODO[estado.metodo]}. Te quedan {estado.codigosRestantes} códigos de respaldo.
              {estado.obligatoria && " Es obligatoria en las cuentas de administrador."}
            </p>
          ) : (
            <p id="dos-pasos-estado">
              Además de tu contraseña, al entrar te pediremos un código. Así nadie entra a tu cuenta aunque sepa tu contraseña.
            </p>
          )}
          <div className="cuenta-botones">
            {estado.metodo ? (
              <>
                <button type="button" className="btn-perfil btn-secundario" onClick={() => ir({ tipo: "regenerar" })}>
                  <i className="ti ti-refresh" aria-hidden="true" /> Códigos de respaldo nuevos
                </button>
                {!estado.obligatoria && (
                  <button type="button" className="btn-perfil btn-secundario btn-peligro" onClick={() => ir({ tipo: "desactivar" })}>
                    <i className="ti ti-shield-off" aria-hidden="true" /> Desactivar
                  </button>
                )}
              </>
            ) : (
              <button type="button" className="btn-perfil btn-secundario" id="btn-activar-dos-pasos" onClick={() => ir({ tipo: "elegir" })}>
                <i className="ti ti-shield-check" aria-hidden="true" /> Activar
              </button>
            )}
          </div>
        </>
      )}

      {paso.tipo === "elegir" && (
        <form onSubmit={iniciar} noValidate>
          <fieldset className="dos-pasos-metodos">
            <legend className="info-label">¿Cómo quieres recibir el código?</legend>
            <label>
              <input type="radio" name="dos-pasos-metodo" value="app" checked={metodo === "app"} onChange={() => setMetodo("app")} />
              <span>
                <strong>App de autenticación</strong> (Google Authenticator, Authy, 1Password…). Funciona sin internet en el teléfono.
              </span>
            </label>
            <label>
              <input
                type="radio"
                name="dos-pasos-metodo"
                value="correo"
                checked={metodo === "correo"}
                onChange={() => setMetodo("correo")}
                disabled={!estado.correoDisponible}
              />
              <span>
                <strong>Código por correo</strong>: cada vez que entres te mandamos un código.
                {!estado.correoDisponible && " (No disponible ahora: el envío de correos está apagado.)"}
              </span>
            </label>
          </fieldset>
          {botones("Continuar")}
        </form>
      )}

      {paso.tipo === "confirmar" && (
        <form onSubmit={confirmar} noValidate>
          {paso.metodo === "app" ? (
            <>
              <p>Abre tu app de autenticación, toca «Agregar» y escanea este código:</p>
              {paso.qr && (
                // eslint-disable-next-line @next/next/no-img-element -- QR generado en el servidor (data:)
                <img className="dos-pasos-qr" src={paso.qr} alt="Código QR para agregar EntreLazados a tu app de autenticación" width={220} height={220} />
              )}
              <p>
                ¿No puedes escanearlo? Escribe esta clave en la app: <code className="dos-pasos-clave">{paso.secreto}</code>
              </p>
              {campoCodigo("Código de 6 dígitos que muestra la app")}
            </>
          ) : (
            <>
              <p>{paso.mensaje || "Te enviamos un código a tu correo."} Revisa también la carpeta de Spam.</p>
              {campoCodigo("Código de 6 dígitos del correo", "Vence en 10 minutos.")}
            </>
          )}
          {botones("Activar")}
        </form>
      )}

      {paso.tipo === "codigos" && (
        <div className="dos-pasos-respaldo">
          <p>
            <strong>Guarda estos códigos de respaldo.</strong> Cada uno sirve una sola vez para entrar si pierdes tu teléfono o tu correo. No los
            volveremos a mostrar.
          </p>
          <ul className="dos-pasos-lista" aria-label="Códigos de respaldo">
            {paso.codigos.map((c) => (
              <li key={c}>
                <code>{c}</code>
              </li>
            ))}
          </ul>
          <div className="cuenta-botones">
            <button type="button" className="btn-perfil btn-secundario" onClick={() => descargarCodigos(paso.codigos)}>
              <i className="ti ti-download" aria-hidden="true" /> Descargar
            </button>
            <button
              type="button"
              className="btn-perfil btn-secundario"
              onClick={() => navigator.clipboard?.writeText(paso.codigos.join("\n")).then(() => avisar("Códigos copiados."), () => {})}
            >
              <i className="ti ti-copy" aria-hidden="true" /> Copiar
            </button>
            <button type="button" className="btn-perfil" onClick={() => (alTerminar ? alTerminar() : ir({ tipo: "reposo" }))}>
              Ya los guardé
            </button>
          </div>
        </div>
      )}

      {paso.tipo === "desactivar" && (
        <form onSubmit={desactivar} noValidate>
          <p>Para desactivarla, escribe tu contraseña y un código{estado.metodo === "app" ? " de tu app" : " de tu correo"} o uno de respaldo.</p>
          {campoContrasena}
          {campoCodigo("Código", "De 6 dígitos, o un código de respaldo como ABCD-EFGH.")}
          {estado.metodo === "correo" && (
            <p>
              <button type="button" className="enlace-boton" onClick={mandarCodigo} disabled={ocupado}>
                Enviarme un código por correo
              </button>
            </p>
          )}
          {botones("Desactivar")}
        </form>
      )}

      {paso.tipo === "regenerar" && (
        <form onSubmit={regenerar} noValidate>
          <p>Los códigos de respaldo que tienes dejarán de servir.</p>
          {campoContrasena}
          {botones("Crear códigos nuevos")}
        </form>
      )}
    </div>
  );
}
