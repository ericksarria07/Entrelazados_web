"use client";
// Formulario de registro. Misma lógica que la vieja unirse.html: según el perfil elegido
// (Proveedor o Emprendedor) cambian los campos de abajo y se envía a POST /registro.
import { type FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { initBotId } from "botid/client/core";
import { informar } from "@/lib/cliente/avisos";
import { ErrorCampo, type Errores, useErrores } from "@/lib/cliente/errores";
import { leerJSON, REGEX_EMAIL } from "@/lib/cliente/sesion";
import { DEPARTAMENTOS } from "@/lib/departamentos";
import { VERSION_LEGAL } from "@/lib/legal";

export type Rol = "Proveedor" | "Emprendedor";

const CAMPOS_INICIALES = {
  nombreNegocio: "",
  correo: "",
  telefono: "",
  deptoId: "",
  numeroRuc: "",
  nombreComercial: "",
  tipoMateriaPrimaPrincipal: "",
  descripcionEmpresa: "",
  nombreMarca: "",
  especialidadCalzado: "",
  capacidadProduccionMensual: "",
  password: "",
  confirmPassword: "",
};
export type Campos = typeof CAMPOS_INICIALES;

// Campo con ícono a la izquierda, como en la página vieja
function Campo({
  id,
  etiqueta,
  icono,
  valor,
  cambiar,
  errores,
  tipo = "text",
  ...resto
}: {
  id: keyof Campos;
  etiqueta: string;
  icono: string;
  valor: string;
  cambiar: (id: keyof Campos, valor: string) => void;
  errores: Errores;
  tipo?: string;
} & Omit<React.InputHTMLAttributes<HTMLInputElement>, "id" | "value" | "onChange" | "type">) {
  return (
    <div className="form-group">
      <label htmlFor={id}>{etiqueta}</label>
      <div className="input-wrapper">
        <i className={`ti ${icono}`} aria-hidden="true" />
        <input
          type={tipo}
          id={id}
          className="form-control"
          value={valor}
          onChange={(e) => cambiar(id, e.target.value)}
          aria-invalid={!!errores[id] || undefined}
          aria-describedby={errores[id] ? `${id}-error` : undefined}
          {...resto}
        />
      </div>
      <ErrorCampo id={id} errores={errores} />
    </div>
  );
}

// BotID agrega a POST /registro la revisión de que hay una persona (la lee lib/robots.ts). Se prende
// una sola vez y solo al abrir este formulario, para que el resto del sitio no cargue nada.
let robotsListo = false;
function prenderRevisionDeRobots() {
  if (robotsListo) return;
  robotsListo = true;
  initBotId({ protect: [{ path: "/registro", method: "POST", advancedOptions: { checkLevel: "basic" } }] });
}

// El perfil se elige en la primera pantalla (Registro.tsx); aquí van solo los campos, de dos en dos.
export default function FormularioRegistro({
  rol,
  revisarRobots,
  alEnfocar,
  alCambiar,
}: {
  rol: Rol;
  /** Solo en Vercel (app/unirse/page.tsx) */
  revisarRobots: boolean;
  /** Avisa qué campo tiene el foco (Kan da un consejo para ese campo) */
  alEnfocar?: (id: string) => void;
  /** Avisa lo escrito (la vista previa del perfil) */
  alCambiar?: (campos: Campos) => void;
}) {
  const [c, setC] = useState<Campos>(CAMPOS_INICIALES);
  const [acepta, setAcepta] = useState(false);
  const [enviando, setEnviando] = useState(false);
  useEffect(() => alCambiar?.(c), [c, alCambiar]);
  useEffect(() => {
    if (revisarRobots) prenderRevisionDeRobots();
  }, [revisarRobots]);
  const router = useRouter();
  const { errores, mostrar, limpiar, atributos } = useErrores();
  const cambiar = (id: keyof Campos, valor: string) => {
    setC((antes) => ({ ...antes, [id]: valor }));
    limpiar(id);
  };

  async function enviarDatos(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    const nombre = c.nombreNegocio.trim();
    const email = c.correo.trim();
    const telefono = c.telefono.trim();
    const deptoId = c.deptoId.trim();

    const hayErrores = mostrar({
      nombreNegocio: !nombre && "Escribí tu nombre o razón social.",
      correo: !REGEX_EMAIL.test(email) && "Escribí un correo válido con su dominio completo (ejemplo: usuario@gmail.com).",
      telefono: !telefono && "Escribí tu teléfono de WhatsApp.",
      deptoId: !deptoId && "Elegí tu departamento.",
      password: c.password.length < 8 && "La contraseña debe tener al menos 8 caracteres.",
      confirmPassword: (!c.confirmPassword && "Repetí la contraseña.") || (c.password !== c.confirmPassword && "Las contraseñas no coinciden."),
      acepta: !acepta && "Para crear la cuenta, aceptá los términos y la política de privacidad.",
    });
    if (hayErrores) return;

    const datos = {
      nombre,
      rol,
      email,
      telefono,
      deptoId,
      password: c.password,
      terminosVersion: VERSION_LEGAL,
      numeroRuc: c.numeroRuc.trim(),
      nombreComercial: c.nombreComercial.trim(),
      tipoMateriaPrimaPrincipal: c.tipoMateriaPrimaPrincipal.trim(),
      descripcionEmpresa: c.descripcionEmpresa.trim(),
      nombreMarca: c.nombreMarca.trim(),
      especialidadCalzado: c.especialidadCalzado.trim(),
      capacidadProduccionMensual: c.capacidadProduccionMensual.trim(),
    };

    setEnviando(true);
    try {
      const res = await fetch("/registro", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(datos),
      });
      const resultado = await leerJSON<{ message?: string }>(res);
      if (res.ok) {
        await informar({ titulo: "¡Tu cuenta está creada!", texto: resultado.message || "Ya podés iniciar sesión.", aceptar: "Ir a iniciar sesión" });
        router.push("/login");
      } else {
        mostrar({ general: resultado.message || "No se pudo crear la cuenta." });
      }
    } catch {
      mostrar({ general: "No se pudo conectar al servidor. Intentá de nuevo en unos minutos." });
    } finally {
      setEnviando(false);
    }
  }

  return (
    <form id="registerForm" className="form-columnas" onSubmit={enviarDatos} onFocus={(e) => alEnfocar?.(e.target.id)} noValidate>
      <Campo id="nombreNegocio" etiqueta="Nombre o Razón Social" icono="ti-building-store" errores={errores} valor={c.nombreNegocio} cambiar={cambiar} placeholder="Ej. Taller Jiménez" required />
      <Campo
        id="correo"
        etiqueta="Correo Electrónico"
        icono="ti-mail"
        tipo="email"
        errores={errores}
        valor={c.correo}
        cambiar={cambiar}
        placeholder="contacto@taller.com"
        pattern="^[^\s@]+@[^\s@]+\.[^\s@]{2,}$"
        title="Ingresá un correo electrónico válido con su dominio completo (ejemplo: usuario@gmail.com)"
        autoComplete="email"
        required
      />
      <Campo id="telefono" etiqueta="Teléfono WhatsApp" icono="ti-brand-whatsapp" errores={errores} valor={c.telefono} cambiar={cambiar} placeholder="Ej. +505 8888-8888" autoComplete="tel" required />
      <div className="form-group">
        <label htmlFor="deptoId">Departamento</label>
        <div className="input-wrapper">
          <i className="ti ti-map-pin" aria-hidden="true" />
          <select id="deptoId" className="form-control" value={c.deptoId} onChange={(e) => cambiar("deptoId", e.target.value)} required {...atributos("deptoId")}>
            <option value="" disabled>
              Elegí tu departamento
            </option>
            {DEPARTAMENTOS.map((d) => (
              <option key={d.nombre} value={d.nombre}>
                {d.nombre}
              </option>
            ))}
          </select>
        </div>
        <ErrorCampo id="deptoId" errores={errores} />
      </div>

      {rol === "Proveedor" ? (
        <div id="seccionProveedor" className="dynamic-section">
          <h3>
            <i className="ti ti-box" aria-hidden="true" /> Datos del Proveedor
          </h3>
          <Campo id="numeroRuc" etiqueta="Número RUC" icono="ti-id" errores={errores} valor={c.numeroRuc} cambiar={cambiar} placeholder="Ej. J0310000000000" />
          <Campo id="nombreComercial" etiqueta="Nombre Comercial" icono="ti-briefcase" errores={errores} valor={c.nombreComercial} cambiar={cambiar} placeholder="Ej. Cueros e Insumos Nicaragua" />
          <Campo
            id="tipoMateriaPrimaPrincipal"
            etiqueta="Materia Prima Principal"
            icono="ti-packages"
            errores={errores}
            valor={c.tipoMateriaPrimaPrincipal}
            cambiar={cambiar}
            placeholder="Ej. Cuero vacuno, Suelas, Sillas, Herrajes"
          />
          <div className="form-group">
            <label htmlFor="descripcionEmpresa">Descripción de la Empresa</label>
            <div className="input-wrapper">
              <i className="ti ti-notes" aria-hidden="true" />
              <textarea
                id="descripcionEmpresa"
                className="form-control"
                placeholder="Breve descripción de los insumos o servicios que ofreces..."
                value={c.descripcionEmpresa}
                onChange={(e) => cambiar("descripcionEmpresa", e.target.value)}
              />
            </div>
          </div>
        </div>
      ) : (
        <div id="seccionEmprendedor" className="dynamic-section">
          <h3>
            <i className="ti ti-cut" aria-hidden="true" /> Datos del Emprendedor
          </h3>
          <Campo id="nombreMarca" etiqueta="Nombre de la Marca" icono="ti-tag" errores={errores} valor={c.nombreMarca} cambiar={cambiar} placeholder="Ej. Calzados Artesanales M&R" />
          <Campo
            id="especialidadCalzado"
            etiqueta="Especialidad en Calzado"
            icono="ti-shoe"
            errores={errores}
            valor={c.especialidadCalzado}
            cambiar={cambiar}
            placeholder="Ej. Botas de cuero, Sandalias, Calzado formal"
          />
          <Campo
            id="capacidadProduccionMensual"
            etiqueta="Capacidad de Producción Mensual (Pares)"
            icono="ti-report-analytics"
            tipo="number"
            errores={errores}
            valor={c.capacidadProduccionMensual}
            cambiar={cambiar}
            placeholder="Ej. 250"
          />
        </div>
      )}

      <Campo id="password" etiqueta="Crear Contraseña" icono="ti-lock" tipo="password" errores={errores} valor={c.password} cambiar={cambiar} placeholder="••••••••" autoComplete="new-password" required />
      <Campo
        id="confirmPassword"
        etiqueta="Confirmar Contraseña"
        icono="ti-lock-check"
        tipo="password"
        errores={errores}
        valor={c.confirmPassword}
        cambiar={cambiar}
        placeholder="••••••••"
        autoComplete="new-password"
        required
      />

      <div className="acepta-terminos">
        <p>
          Pedimos tu nombre, correo, WhatsApp y departamento para crear la cuenta y que puedas hacer tratos. Los datos del{" "}
          {rol === "Proveedor" ? "proveedor" : "emprendedor"} son opcionales.
        </p>
        <label htmlFor="acepta">
          <input
            type="checkbox"
            id="acepta"
            checked={acepta}
            onChange={(e) => {
              setAcepta(e.target.checked);
              limpiar("acepta");
            }}
            required
            {...atributos("acepta")}
          />
          <span>
            Acepto los{" "}
            <Link href="/terminos" target="_blank" className="register-link">
              términos y condiciones
            </Link>{" "}
            y que mis datos se usen como explica la{" "}
            <Link href="/privacidad" target="_blank" className="register-link">
              política de privacidad
            </Link>{" "}
            (se abren en otra pestaña).
          </span>
        </label>
        <ErrorCampo id="acepta" errores={errores} />
      </div>

      <ErrorCampo id="general" errores={errores} />
      <button type="submit" className="btn-primary" disabled={enviando}>
        <i className="ti ti-user-plus" aria-hidden="true" /> Completar Registro
      </button>
    </form>
  );
}
