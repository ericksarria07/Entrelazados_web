// Métricas, usuarios, moderación de ofertas y categorías del panel de administración
"use client";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { api, conJSON } from "@/lib/cliente/api";
import type { Pagina } from "@/lib/cliente/cargar";
import Paginacion from "./Paginacion";
import { cerrarSesion } from "@/lib/cliente/sesion";
import { olvidarCategorias } from "@/lib/cliente/categorias";
import { avisar, avisarAlLlegar, confirmar, pedirSuspension, pedirTexto } from "@/lib/cliente/avisos";
import { LARGO_MOTIVO, OPCIONES_DIAS } from "@/lib/suspension-reglas";

type Metricas = {
  totalUsuarios?: number;
  totalProveedores?: number;
  totalEmprendedores?: number;
  totalOfertas?: number;
  correosInvalidos?: number;
  cuentasSinVerificar?: number;
};
type UsuarioAdmin = {
  UsuarioID: number;
  NombreRazonSocial: string | null;
  CorreoElectronico: string;
  TipoRol: string | null;
  NombreDepartamento: string | null;
  EstadoCuenta: string | null;
  CorreoValido: boolean;
  CorreoVerificado: boolean;
  ProveedorVerificado: boolean;
  DosPasos: "app" | "correo" | null;
  MotivoSuspension: string | null;
  SuspendidaHasta: string | null;
};
type OfertaAdmin = { OfertaID: number; TituloMaterial: string; NombreCategoria: string | null; Precio: string; UnidadMedida: string };

// La API de admin responde 403 si la cuenta ya no es administradora
async function apiAdmin(url: string, opciones?: RequestInit) {
  const res = await api(url, opciones);
  if (url.includes("/api/admin/") && res.status === 403) {
    await cerrarSesion();
    avisarAlLlegar("Esta sección es solo para administradores.", true);
    window.location.href = new URL("/login", window.location.origin).href;
  }
  return res;
}

async function mensaje(res: Response) {
  try {
    return ((await res.json()) as { message?: string; error?: string }).message ?? "";
  } catch {
    return "";
  }
}

const avisarRespuesta = async (res: Response) =>
  avisar((await mensaje(res)) || (res.ok ? "Listo." : "No se pudo completar la acción."), !res.ok);

const cuentas = (n: number) => `${n} cuenta${n === 1 ? "" : "s"}`;

export default function PanelAdmin() {
  const [metricas, setMetricas] = useState<Metricas>({});
  const [usuarios, setUsuarios] = useState<Pagina<UsuarioAdmin> | null>(null);
  const [ofertas, setOfertas] = useState<Pagina<OfertaAdmin> | null>(null);
  const [buscar, setBuscar] = useState("");
  const [soloProblemas, setSoloProblemas] = useState(false);
  const [catNombre, setCatNombre] = useState("");
  const [catDesc, setCatDesc] = useState("");
  const paginaUsuarios = useRef(1);
  const paginaOfertas = useRef(1);
  const pausa = useRef<ReturnType<typeof setTimeout>>(undefined);

  // 1. MÉTRICAS
  const cargarMetricas = useCallback(async () => {
    try {
      const res = await apiAdmin("/api/admin/metricas");
      if (!res.ok) throw new Error("Error al obtener métricas");
      setMetricas(await res.json());
    } catch (err) {
      console.error("Error métricas:", err);
    }
  }, []);

  // 2. USUARIOS (20 por página, con búsqueda)
  const cargarUsuarios = useCallback(
    async (pagina = paginaUsuarios.current, texto = buscar, problemas = soloProblemas): Promise<void> => {
      const pedir = async (p: number): Promise<void> => {
        paginaUsuarios.current = p;
        const params = new URLSearchParams({ pagina: String(p), porPagina: "20" });
        if (texto.trim()) params.set("buscar", texto.trim());
        if (problemas) params.set("problemas", "1");
        const res = await apiAdmin(`/api/admin/usuarios?${params}`);
        const datos = (await res.json()) as Pagina<UsuarioAdmin>;
        // Se borró lo último de la última página: se muestra la anterior
        if (datos.datos.length === 0 && datos.total > 0 && p > 1) return pedir(datos.paginas);
        setUsuarios(datos);
      };
      try {
        await pedir(pagina);
      } catch (err) {
        console.error("Error usuarios:", err);
      }
    },
    [buscar, soloProblemas]
  );

  // 3. OFERTAS (15 por página, las más nuevas primero)
  const cargarOfertas = useCallback(async (pagina = paginaOfertas.current): Promise<void> => {
    const pedir = async (p: number): Promise<void> => {
      paginaOfertas.current = p;
      const res = await api(`/api/ofertas?pagina=${p}&porPagina=15`);
      const datos = (await res.json()) as Pagina<OfertaAdmin>;
      if (datos.datos.length === 0 && datos.total > 0 && p > 1) return pedir(datos.paginas);
      setOfertas(datos);
    };
    try {
      await pedir(pagina);
    } catch (err) {
      console.error("Error ofertas:", err);
    }
  }, []);

  useEffect(() => {
    const t = setTimeout(() => {
      cargarMetricas();
      cargarUsuarios(1);
      cargarOfertas(1);
    }, 0);
    return () => clearTimeout(t);
    // Solo al abrir la página
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function alBuscar(texto: string) {
    setBuscar(texto);
    clearTimeout(pausa.current);
    pausa.current = setTimeout(() => cargarUsuarios(1, texto, soloProblemas), 300);
  }

  // Corrige un correo mal escrito (p. ej. "erick@gmail" sin ".com"): confírmalo antes con la persona
  async function corregirCorreo(id: number, actual: string) {
    const correo = await pedirTexto({
      titulo: `Corregir el correo del usuario #${id}`,
      texto: "Confírmalo antes con la persona: con él iniciará sesión y recuperará su contraseña.",
      etiqueta: "Correo nuevo",
      valor: actual,
      unaLinea: true,
      aceptar: "Guardar correo",
    });
    if (correo === null || correo === actual) return;
    try {
      const res = await apiAdmin(`/api/admin/usuarios/${id}/correo`, conJSON("PUT", { correo }));
      await avisarRespuesta(res);
      if (res.ok) {
        cargarUsuarios();
        cargarMetricas();
      }
    } catch {
      avisar("Error al actualizar el correo.", true);
    }
  }

  async function confirmarCorreo(id: number) {
    const seguir = await confirmar({
      titulo: `¿Dar por confirmado el correo del usuario #${id}?`,
      texto: "Hazlo solo si comprobaste que el correo es suyo.",
      aceptar: "Confirmar correo",
    });
    if (!seguir) return;
    try {
      const res = await apiAdmin(`/api/admin/usuarios/${id}/verificar`, { method: "PUT" });
      await avisarRespuesta(res);
      if (res.ok) {
        cargarUsuarios();
        cargarMetricas();
      }
    } catch {
      avisar("Error al actualizar la cuenta.", true);
    }
  }

  // La insignia "Verificado" de sus publicaciones (distinto de confirmar el correo)
  async function cambiarVerificacion(id: number, nombre: string, verificado: boolean) {
    const seguir = await confirmar(
      verificado
        ? {
            titulo: `¿Verificar a ${nombre}?`,
            texto: 'Sus publicaciones mostrarán la insignia "Verificado". Hazlo solo si comprobaste que el negocio es real.',
            aceptar: "Verificar",
          }
        : { titulo: `¿Quitarle la verificación a ${nombre}?`, texto: "Sus publicaciones dejarán de mostrar la insignia.", aceptar: "Quitar verificación" }
    );
    if (!seguir) return;
    try {
      const res = await apiAdmin(`/api/admin/usuarios/${id}/verificacion`, conJSON("PUT", { verificado }));
      await avisarRespuesta(res);
      if (res.ok) cargarUsuarios();
    } catch {
      avisar("Error al actualizar la verificación.", true);
    }
  }

  async function cambiarEstado(id: number, nombre: string, nuevoEstado: string) {
    if (!nuevoEstado) return;
    let suspension = {};
    if (nuevoEstado === "Suspendido") {
      const s = await pedirSuspension(nombre, { ...LARGO_MOTIVO, dias: OPCIONES_DIAS });
      if (!s) return;
      suspension = s;
    }
    try {
      const res = await apiAdmin(`/api/admin/usuarios/${id}/estado`, conJSON("PUT", { nuevoEstado, ...suspension }));
      await avisarRespuesta(res);
      cargarUsuarios();
    } catch {
      avisar("Error al actualizar el estado del usuario.", true);
    }
  }

  // Soporte: perdió el teléfono, el correo y los códigos de respaldo
  async function quitarDosPasos(id: number, nombre: string) {
    const seguir = await confirmar({
      titulo: `¿Quitarle la verificación en dos pasos a ${nombre}?`,
      texto: "Hazlo solo si la persona lo pidió y confirmaste que es ella. Se cerrarán sus sesiones y le avisaremos por correo.",
      aceptar: "Quitar verificación",
      peligro: true,
    });
    if (!seguir) return;
    try {
      const res = await apiAdmin(`/api/admin/usuarios/${id}/dos-pasos`, { method: "DELETE" });
      await avisarRespuesta(res);
      if (res.ok) cargarUsuarios();
    } catch {
      avisar("Error al quitar la verificación en dos pasos.", true);
    }
  }

  async function eliminarUsuario(id: number) {
    const seguir = await confirmar({
      titulo: `¿Eliminar el usuario #${id}?`,
      texto: "Se borrarán todas sus publicaciones y registros. No se puede deshacer.",
      aceptar: "Eliminar usuario",
      peligro: true,
    });
    if (!seguir) return;
    try {
      const res = await apiAdmin(`/api/admin/usuarios/${id}`, { method: "DELETE" });
      await avisarRespuesta(res);
      cargarUsuarios();
      cargarMetricas();
    } catch {
      avisar("Error al eliminar el usuario.", true);
    }
  }

  async function eliminarOferta(id: number) {
    const seguir = await confirmar({
      titulo: `¿Eliminar la oferta #${id}?`,
      texto: "También se cancelará su subasta, si sigue abierta. No se puede deshacer.",
      aceptar: "Eliminar oferta",
      peligro: true,
    });
    if (!seguir) return;
    try {
      const res = await apiAdmin(`/api/admin/ofertas/${id}`, { method: "DELETE" });
      await avisarRespuesta(res);
      cargarOfertas();
      cargarMetricas();
    } catch {
      avisar("Error al eliminar la oferta.", true);
    }
  }

  // 4. CATEGORÍAS
  async function crearCategoria(e: FormEvent) {
    e.preventDefault();
    try {
      const res = await apiAdmin(
        "/api/admin/categorias",
        conJSON("POST", { nombreCategoria: catNombre.trim(), descripcion: catDesc.trim() })
      );
      await avisarRespuesta(res);
      if (res.ok) {
        setCatNombre("");
        setCatDesc("");
        olvidarCategorias();
      }
    } catch {
      avisar("Error al intentar registrar la categoría.", true);
    }
  }

  // Cuentas que no pueden entrar por su correo (inválido o sin confirmar)
  const avisos: string[] = [];
  if (metricas.correosInvalidos)
    avisos.push(
      `${cuentas(metricas.correosInvalidos)} con un correo inválido (no puede${metricas.correosInvalidos === 1 ? "" : "n"} iniciar sesión)`
    );
  if (metricas.cuentasSinVerificar) avisos.push(`${cuentas(metricas.cuentasSinVerificar)} sin confirmar su correo`);

  const kpis: [string, string, string, number | undefined][] = [
    ["ti-users", "Total Usuarios", "kpi-usuarios", metricas.totalUsuarios],
    ["ti-truck", "Proveedores", "kpi-proveedores", metricas.totalProveedores],
    ["ti-shoe", "Emprendedores", "kpi-emprendedores", metricas.totalEmprendedores],
    ["ti-box", "Ofertas Publicadas", "kpi-ofertas", metricas.totalOfertas],
  ];

  return (
    <>
      {/* 1. MÉTRICAS GLOBALES */}
      <section className="metrics-grid">
        {kpis.map(([icono, titulo, id, valor]) => (
          <div className="metric-card" key={id}>
            <div className="metric-icon">
              <i className={`ti ${icono}`} aria-hidden="true" />
            </div>
            <div className="metric-info">
              <h4>{titulo}</h4>
              <p id={id}>{valor || 0}</p>
            </div>
          </div>
        ))}
      </section>

      {/* 2. GESTIÓN DE USUARIOS */}
      <section className="panel-section">
        <div className="panel-header">
          <h3 className="panel-title">
            <i className="ti ti-users-group" aria-hidden="true" /> Gestión General de Usuarios
          </h3>
        </div>
        <div className="aviso-correos" id="avisoCorreos" hidden={avisos.length === 0}>
          <i className="ti ti-alert-triangle" aria-hidden="true" /> Hay {avisos.join(" y ")}. Marca{" "}
          <strong>&quot;Solo cuentas con problemas de correo&quot;</strong> para verlas y corregirlas.
        </div>
        <div className="barra-filtros">
          <input
            type="search"
            id="buscarUsuario"
            placeholder="Buscar por nombre o correo..."
            aria-label="Buscar usuarios"
            value={buscar}
            onChange={(e) => alBuscar(e.target.value)}
          />
          <label>
            <input
              type="checkbox"
              id="soloProblemas"
              checked={soloProblemas}
              onChange={(e) => {
                setSoloProblemas(e.target.checked);
                cargarUsuarios(1, buscar, e.target.checked);
              }}
            />{" "}
            Solo cuentas con problemas de correo
          </label>
        </div>
        <div className="table-responsive">
          <table>
            <thead>
              <tr>
                <th>ID</th>
                <th>Nombre / Razón Social</th>
                <th>Correo Electrónico</th>
                <th>Rol</th>
                <th>Departamento</th>
                <th>Estado</th>
                <th>Acciones</th>
              </tr>
            </thead>
            <tbody id="tabla-usuarios-body">
              {!usuarios ? (
                <tr>
                  <td colSpan={7} style={{ textAlign: "center" }}>
                    Cargando usuarios...
                  </td>
                </tr>
              ) : !usuarios.datos.length ? (
                <tr>
                  <td colSpan={7} style={{ textAlign: "center" }}>
                    {buscar.trim() || soloProblemas ? "Ningún usuario coincide con la búsqueda." : "No hay usuarios registrados."}
                  </td>
                </tr>
              ) : (
                usuarios.datos.map((u) => {
                  const est = (u.EstadoCuenta || "Activo").toLowerCase();
                  const clase = est === "activo" ? "badge-activo" : est === "suspendido" ? "badge-suspendido" : "badge-inactivo";
                  const id = Number(u.UsuarioID);
                  return (
                    <tr key={id}>
                      <td>#{id}</td>
                      <td>
                        <strong>{u.NombreRazonSocial || "Sin Nombre"}</strong>
                        {u.ProveedorVerificado && (
                          <span className="badge-status badge-activo" style={{ marginLeft: 6 }}>
                            Verificado
                          </span>
                        )}
                        {u.DosPasos && (
                          <span className="badge-status badge-activo" style={{ marginLeft: 6 }} title={`Verificación en dos pasos por ${u.DosPasos}`}>
                            2 pasos
                          </span>
                        )}
                      </td>
                      <td>
                        {u.CorreoElectronico}
                        {!u.CorreoValido && (
                          <span
                            className="etiqueta-correo invalido"
                            title="Le falta el dominio completo (ej. .com): no puede iniciar sesión"
                          >
                            Correo inválido
                          </span>
                        )}
                        {!u.CorreoVerificado && (
                          <span className="etiqueta-correo pendiente" title="No ha abierto el enlace de confirmación">
                            Sin confirmar
                          </span>
                        )}
                      </td>
                      <td>{(u.TipoRol || "Miembro").toUpperCase()}</td>
                      <td>{u.NombreDepartamento || "Managua"}</td>
                      <td>
                        <span className={`badge-status ${clase}`}>{u.EstadoCuenta || "Activo"}</span>
                        {est === "suspendido" && (
                          <small className="motivo-suspension" data-motivo-suspension={id}>
                            {u.MotivoSuspension || "Sin motivo"} ·{" "}
                            {u.SuspendidaHasta
                              ? `hasta el ${new Date(u.SuspendidaHasta).toLocaleString("es-NI", { dateStyle: "medium", timeStyle: "short" })}`
                              : "sin fecha de fin"}
                          </small>
                        )}
                      </td>
                      <td>
                        <select
                          value=""
                          aria-label={`Cambiar estado del usuario #${id}`}
                          onChange={(e) => cambiarEstado(id, u.NombreRazonSocial || `#${id}`, e.target.value)}
                          style={{ fontSize: 11, padding: 3 }}
                        >
                          <option value="">Cambiar estado...</option>
                          <option value="Activo">Activo</option>
                          <option value="Inactivo">Inactivo</option>
                          <option value="Suspendido">Suspendido</option>
                        </select>
                        <button
                          onClick={() => corregirCorreo(id, u.CorreoElectronico || "")}
                          className="btn-action btn-correo"
                          style={{ marginLeft: 4 }}
                          title="Corregir correo"
                          aria-label="Corregir correo"
                        >
                          <i className="ti ti-mail-cog" aria-hidden="true" />
                        </button>
                        {!u.CorreoVerificado && (
                          <button
                            onClick={() => confirmarCorreo(id)}
                            className="btn-action btn-correo"
                            style={{ marginLeft: 4 }}
                            title="Dar el correo por confirmado"
                            aria-label="Dar el correo por confirmado"
                          >
                            <i className="ti ti-mail-check" aria-hidden="true" />
                          </button>
                        )}
                        {(u.TipoRol || "").toLowerCase() === "proveedor" && (
                          <button
                            onClick={() => cambiarVerificacion(id, u.NombreRazonSocial || `#${id}`, !u.ProveedorVerificado)}
                            className="btn-action btn-correo"
                            style={{ marginLeft: 4 }}
                            title={u.ProveedorVerificado ? "Quitar la verificación" : "Verificar proveedor"}
                            aria-label={u.ProveedorVerificado ? "Quitar la verificación" : "Verificar proveedor"}
                            data-verificar={id}
                          >
                            <i className={`ti ${u.ProveedorVerificado ? "ti-shield-off" : "ti-shield-check"}`} aria-hidden="true" />
                          </button>
                        )}
                        {u.DosPasos && (
                          <button
                            onClick={() => quitarDosPasos(id, u.NombreRazonSocial || `#${id}`)}
                            className="btn-action btn-correo"
                            style={{ marginLeft: 4 }}
                            title="Quitar la verificación en dos pasos"
                            aria-label="Quitar la verificación en dos pasos"
                            data-quitar-dos-pasos={id}
                          >
                            <i className="ti ti-lock-open" aria-hidden="true" />
                          </button>
                        )}
                        <button
                          onClick={() => eliminarUsuario(id)}
                          className="btn-action btn-delete"
                          style={{ marginLeft: 4 }}
                          title="Eliminar usuario"
                          aria-label="Eliminar usuario"
                        >
                          <i className="ti ti-trash" aria-hidden="true" />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
        <Paginacion datos={usuarios} ir={(p) => cargarUsuarios(p)} id="paginacion-usuarios" />
      </section>

      {/* 3. MODERACIÓN DE OFERTAS Y PUBLICACIONES */}
      <section className="panel-section">
        <div className="panel-header">
          <h3 className="panel-title">
            <i className="ti ti-shopping-bag" aria-hidden="true" /> Moderación de Insumos / Ofertas
          </h3>
        </div>
        <div className="table-responsive">
          <table>
            <thead>
              <tr>
                <th>ID Oferta</th>
                <th>Título Material</th>
                <th>Categoría</th>
                <th>Precio (C$)</th>
                <th>Unidad</th>
                <th>Acciones</th>
              </tr>
            </thead>
            <tbody id="tabla-ofertas-body">
              {!ofertas ? (
                <tr>
                  <td colSpan={6} style={{ textAlign: "center" }}>
                    Cargando ofertas...
                  </td>
                </tr>
              ) : !ofertas.datos.length ? (
                <tr>
                  <td colSpan={6} style={{ textAlign: "center" }}>
                    No hay ofertas disponibles.
                  </td>
                </tr>
              ) : (
                ofertas.datos.map((o) => (
                  <tr key={o.OfertaID}>
                    <td>#{o.OfertaID}</td>
                    <td>
                      <strong>{o.TituloMaterial}</strong>
                    </td>
                    <td>{o.NombreCategoria || "General"}</td>
                    <td>C$ {o.Precio}</td>
                    <td>{o.UnidadMedida}</td>
                    <td>
                      <button onClick={() => eliminarOferta(o.OfertaID)} className="btn-action btn-delete">
                        <i className="ti ti-trash" aria-hidden="true" /> Eliminar
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <Paginacion datos={ofertas} ir={(p) => cargarOfertas(p)} id="paginacion-ofertas" />
      </section>

      {/* 4. GESTIÓN DE CATEGORÍAS */}
      <section className="panel-section">
        <div className="panel-header">
          <h3 className="panel-title">
            <i className="ti ti-category" aria-hidden="true" /> Agregar Nueva Categoría de Materiales
          </h3>
        </div>
        <form onSubmit={crearCategoria} className="form-grid">
          <div className="form-group">
            <label htmlFor="catNombre">Nombre de Categoría</label>
            <input
              type="text"
              id="catNombre"
              className="form-control"
              placeholder="Ej. Hilos y Costuras"
              required
              value={catNombre}
              onChange={(e) => setCatNombre(e.target.value)}
            />
          </div>
          <div className="form-group">
            <label htmlFor="catDesc">Descripción (Opcional)</label>
            <input
              type="text"
              id="catDesc"
              className="form-control"
              placeholder="Hilos de nylon, cera o reforzados"
              value={catDesc}
              onChange={(e) => setCatDesc(e.target.value)}
            />
          </div>
          <button type="submit" className="btn-submit">
            <i className="ti ti-plus" aria-hidden="true" /> Guardar
          </button>
        </form>
      </section>
    </>
  );
}
