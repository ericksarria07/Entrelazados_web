// ==========================================================================
// CHAT: contactos, conversación, Kan dentro del chat y vista de celular
// - Los mensajes nuevos llegan por tiempo real ("chat:mensaje"); si no hay conexión
//   en vivo, se pregunta cada 2 s (y de respaldo cada 15 s aunque la haya).
// - Con la pestaña oculta no se consulta nada: así "Visto" significa que alguien lo vio.
// - La lista trae solo a quienes ya hablaron conmigo; el buscador encuentra a los demás.
// - /chat?contacto=ID abre directamente esa conversación, aunque sea la primera vez.
// - Todo el texto lo escapa JSX: lo único con formato es **negrita** en lo que dice Kan.
// ==========================================================================
"use client";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import Denunciar from "@/componentes/sitio/Denunciar";
import { conNegritas } from "@/componentes/sitio/Kan";
import { useEventoTiempoReal, useSitio } from "@/componentes/sitio/ProveedorSitio";
import { api, apiJSON, conJSON, mensajeDeError } from "@/lib/cliente/api";
import { avisar } from "@/lib/cliente/avisos";
import { bloquearPersona, desbloquearPersona } from "@/lib/cliente/bloqueos";
import { conAnteriores, CONVERSACION_VACIA, conUltimos, type Conversacion, type Mensaje } from "@/lib/cliente/chat";
import FotoOferta from "@/componentes/FotoOferta";
import { reducirFoto } from "@/lib/cliente/fotos";
import { preguntarAKan, type MensajeHistorialKan } from "@/lib/cliente/kan";
import ImagenFija from "@/componentes/ImagenFija";
import KanVacio from "@/componentes/sitio/KanVacio";
import { POSES_KAN, type PoseKan } from "@/componentes/imagenes-fijas";

type Contacto = {
  UsuarioID: number;
  NombreRazonSocial: string | null;
  FotoPerfilURL?: string | null;
  TipoRol: string;
  NombreDepartamento: string | null;
  NoLeidos?: number;
  Bloqueada?: boolean; // yo la bloqueé
};
type MensajeKan = { texto: string; mio: boolean; hora: string };

type Pose = Exclude<PoseKan, "durmiendo">;

const SEGUIMIENTO_KAN = "¿Tienes alguna otra pregunta o duda?";

// Preguntas rápidas de Kan en el chat: [botón, pregunta, respuesta]
const OPCIONES_KAN: Record<"proveedor" | "emprendedor", { saludo: string; opciones: [string, string, string][] }> = {
  proveedor: {
    saludo: "¡Hola! 👋 Soy **Kan**. ¿Quieres ayuda para saber cómo publicar ofertas de materia prima o abrir una subasta?",
    opciones: [
      [
        "➕ ¿Cómo publicar ofertas?",
        "¿Cómo publico mi materia prima?",
        "Si eres proveedor, dirígete al **Mercado** y presiona el botón **+ Publicar Oferta** arriba a la derecha. Añade el título, precio, categoría y fotos.",
      ],
      [
        "🔨 ¿Cómo crear subastas?",
        "¿Cómo abro una subasta de lotes?",
        "En el Mercado, ve a la pestaña **Subastas Activas** y presiona **+ Crear Subasta** para ofrecer materiales al mejor postor.",
      ],
      [
        "📍 Envíos y entregas",
        "¿Cómo se coordinan las entregas?",
        "El costo y método de entrega se negocia libremente entre emprendedor y proveedor mediante los mensajes privados.",
      ],
    ],
  },
  emprendedor: {
    saludo: "¡Hola! 👋 Soy **Kan**. ¿Quieres ayuda para encontrar insumos de calzado, pujar en subastas o contactar proveedores?",
    opciones: [
      [
        "🛍️ ¿Cómo comprar insumos?",
        "¿Cómo puedo comprar materiales de calzado?",
        "Para comprar, ingresa a la sección **Mercado**. Ahí verás los lotes e insumos publicados. Puedes seleccionar **Contactar Proveedor** para coordinar detalles directamente por este chat.",
      ],
      [
        "🔨 ¿Cómo pujar en subastas?",
        "¿Cómo realizo una puja en las subastas?",
        "Dirígete a la pestaña **Subastas Activas** dentro del Mercado, coloca un monto superior a la oferta actual y presiona **Pujar**.",
      ],
      [
        "🗺️ Ver mapa de proveedores",
        "¿Cómo ubico curtiembres o talleres cercanos?",
        "Ingresa a la pestaña **Mapa de Proveedores** en el Mercado para ver los talleres y curtiembres en Nicaragua.",
      ],
    ],
  },
};

const horaAhora = () => new Date().toLocaleTimeString("es-NI", { hour: "2-digit", minute: "2-digit", hour12: true });
const iniciales = (nombre: string) =>
  nombre
    .split(" ")
    .map((p) => p[0])
    .join("")
    .substring(0, 2)
    .toUpperCase();

// fotos: si se pueden mandar fotos (en Vercel, solo con el Blob store privado: lib/fotos-chat.ts)
export default function Chat({ fotos = false }: { fotos?: boolean }) {
  const { usuario, conectado, noLeidos, actualizarNoLeidos } = useSitio();
  const miId = usuario?.id ?? 0;
  const miRol = (usuario?.rol || "").toLowerCase().trim();
  const params = useSearchParams();
  const contactoInicial = Number(params.get("contacto")) || null;

  const [contactos, setContactos] = useState<Contacto[] | null>(null);
  const [errorContactos, setErrorContactos] = useState(false);
  const [seleccion, setSeleccion] = useState<"kan" | number | null>(null);
  const [movil, setMovil] = useState(false);
  const [contacto, setContacto] = useState<Contacto | null>(null);
  const [busqueda, setBusqueda] = useState("");
  // Resultados de la última búsqueda terminada; lista = null si falló
  const [resultados, setResultados] = useState<{ q: string; lista: Contacto[] | null } | null>(null);
  const [conversacion, setConversacion] = useState<Conversacion>(CONVERSACION_VACIA);
  const [cargandoAnteriores, setCargandoAnteriores] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const entradaFoto = useRef<HTMLInputElement>(null);
  const [kan, setKan] = useState<MensajeKan[]>([]);
  // Mientras llega la respuesta de la IA no se manda otra pregunta a Kan
  const [kanEscribiendo, setKanEscribiendo] = useState(false);
  const [pose, setPose] = useState<Pose>("saludando");
  const [poseVisible, setPoseVisible] = useState(true);
  const [texto, setTexto] = useState("");
  const [avisoNoLeidos, setAvisoNoLeidos] = useState(false);
  const area = useRef<HTMLDivElement>(null);
  const ultimaCarga = useRef(0);
  const abrioInicial = useRef(false);
  const conectadoRef = useRef(conectado);
  useEffect(() => {
    conectadoRef.current = conectado;
  }, [conectado]);

  // La conversación abierta ahora mismo: una respuesta que llega tarde no se mezcla con otra
  const abierta = useRef<"kan" | number | null>(null);
  const q = busqueda.trim();
  const buscando = q.length >= 2;
  const kanTextos = OPCIONES_KAN[miRol === "proveedor" ? "proveedor" : "emprendedor"];

  const cargarContactos = useCallback(async () => {
    try {
      setContactos(await apiJSON<Contacto[]>("/api/chat/contactos"));
      setErrorContactos(false);
    } catch (error) {
      console.error("Error al cargar contactos:", error);
      setErrorContactos(true);
    }
  }, []);

  useEffect(() => {
    const t = setTimeout(cargarContactos, 0);
    return () => clearTimeout(t);
  }, [cargarContactos]);

  // Alguien que no estaba en la lista me escribió (también sin tiempo real, cada 30 s)
  useEventoTiempoReal<{ porContacto?: Record<string, number> }>("no-leidos", (d) => {
    setAvisoNoLeidos(true);
    const ids = Object.keys(d?.porContacto ?? {}).map(Number);
    if (contactos && ids.some((id) => !contactos.some((c) => c.UsuarioID === id))) cargarContactos();
  });

  // Buscador: espera a que se deje de escribir y descarta las respuestas viejas
  useEffect(() => {
    if (!buscando) return;
    let vigente = true;
    const t = setTimeout(async () => {
      const lista = await apiJSON<Contacto[]>(`/api/chat/contactos?q=${encodeURIComponent(q)}`).catch(() => null);
      if (vigente) setResultados({ q, lista });
    }, 300);
    return () => {
      vigente = false;
      clearTimeout(t);
    };
  }, [q, buscando]);

  const cargarMensajes = useCallback(
    async (id: number, primera = false) => {
      // Pedir los mensajes los marca como vistos: con la pestaña oculta se espera a que vuelva
      if (document.hidden) return;
      ultimaCarga.current = Date.now();
      try {
        const res = await api(`/api/chat/mensajes?destinatarioId=${id}`);
        if (!res.ok) return;
        const pagina = (await res.json()) as Mensaje[];
        if (abierta.current !== id) return;
        setConversacion((c) => conUltimos(c, pagina));
        // Al abrir la conversación sus mensajes quedan leídos: se actualiza el contador del menú
        if (primera) actualizarNoLeidos();
      } catch (error) {
        console.error("Error sincronizando chat:", error);
      }
    },
    [actualizarNoLeidos]
  );

  // Conversación abierta: primera carga y respaldo por si no hay tiempo real
  useEffect(() => {
    if (typeof seleccion !== "number") return;
    const t = setTimeout(() => cargarMensajes(seleccion, true), 0);
    const reloj = setInterval(() => {
      if (conectadoRef.current && Date.now() - ultimaCarga.current < 15000) return;
      cargarMensajes(seleccion);
    }, 2000);
    const alVolver = () => cargarMensajes(seleccion, true);
    document.addEventListener("visibilitychange", alVolver);
    return () => {
      clearTimeout(t);
      clearInterval(reloj);
      document.removeEventListener("visibilitychange", alVolver);
    };
  }, [seleccion, cargarMensajes]);

  // Baja al último mensaje si ya estaba abajo. Al agregar anteriores arriba, se queda en el
  // mismo mensaje: se conserva la distancia hasta el final.
  const estabaAbajo = useRef(true);
  const distanciaAlFinal = useRef<number | null>(null);
  useLayoutEffect(() => {
    const el = area.current;
    if (!el) return;
    if (distanciaAlFinal.current !== null) {
      el.scrollTop = el.scrollHeight - distanciaAlFinal.current;
      distanciaAlFinal.current = null;
    } else if (estabaAbajo.current) el.scrollTop = el.scrollHeight;
  }, [conversacion, kan, seleccion]);

  async function verAnteriores() {
    const antes = conversacion.mensajes[0]?.MensajeID;
    if (typeof seleccion !== "number" || !antes || cargandoAnteriores) return;
    setCargandoAnteriores(true);
    try {
      const pagina = await apiJSON<Mensaje[]>(`/api/chat/mensajes?destinatarioId=${seleccion}&antes=${antes}`);
      if (abierta.current !== seleccion) return;
      const el = area.current;
      if (el) {
        estabaAbajo.current = false;
        distanciaAlFinal.current = el.scrollHeight - el.scrollTop;
        // El botón se mueve o desaparece: el teclado sigue en la conversación
        el.focus({ preventScroll: true });
      }
      setConversacion((c) => conAnteriores(c, pagina, antes));
    } catch {
      avisar("No se pudieron cargar los mensajes anteriores. Inténtalo de nuevo.", true);
    } finally {
      setCargandoAnteriores(false);
    }
  }

  // /chat?contacto=ID abre esa conversación
  useEffect(() => {
    if (abrioInicial.current || !contactos || !contactoInicial) return;
    const t = setTimeout(async () => {
      abrioInicial.current = true;
      const conocido = contactos.find((c) => c.UsuarioID === contactoInicial);
      if (conocido) {
        abrir(conocido);
        document.getElementById(`contacto-${contactoInicial}`)?.scrollIntoView({ block: "nearest" });
        return;
      }
      try {
        const [persona] = await apiJSON<Contacto[]>(`/api/chat/contactos?id=${contactoInicial}`);
        // Si mientras tanto abrió otra conversación, no se la cambia
        if (persona && abierta.current === null) abrir(persona);
        else if (!persona) avisar("No encontramos a esa persona.", true);
      } catch {
        avisar("No se pudo abrir la conversación. Inténtalo de nuevo.", true);
      }
    }, 0);
    return () => clearTimeout(t);
  }, [contactos, contactoInicial]);

  // TIEMPO REAL: llegó un mensaje (o lo envié desde otra pestaña)
  useEventoTiempoReal<{ remitenteId?: number; destinatarioId?: number }>("chat:mensaje", (d) => {
    const otro = d?.remitenteId === miId ? d?.destinatarioId : d?.remitenteId;
    if (typeof seleccion === "number" && (otro === seleccion || !otro)) cargarMensajes(seleccion);
    // Alguien que todavía no estaba en la lista de contactos
    if (otro && contactos && !contactos.some((c) => c.UsuarioID === otro)) cargarContactos();
  });

  function abrir(c: Contacto) {
    estabaAbajo.current = true;
    // Volver a tocar la conversación abierta no la vacía
    if (abierta.current !== c.UsuarioID) setConversacion(CONVERSACION_VACIA);
    abierta.current = c.UsuarioID;
    setContacto(c);
    setSeleccion(c.UsuarioID);
    setBusqueda("");
    setMovil(true);
  }

  // Bloquear o desbloquear a la persona de la conversación abierta
  async function cambiarBloqueo(c: Contacto) {
    const nombre = c.NombreRazonSocial || "esta persona";
    const listo = c.Bloqueada ? await desbloquearPersona(c.UsuarioID) : await bloquearPersona(c.UsuarioID, nombre);
    if (!listo) return;
    const marcar = (x: Contacto) => (x.UsuarioID === c.UsuarioID ? { ...x, Bloqueada: !c.Bloqueada } : x);
    setContacto((x) => x && marcar(x));
    setContactos((l) => l && l.map(marcar));
    // El botón que se usó desaparece: el foco va al campo o al botón que lo reemplaza
    setTimeout(() => document.getElementById(c.Bloqueada ? "chat-text" : "btn-desbloquear")?.focus(), 0);
  }

  function abrirKan() {
    estabaAbajo.current = true;
    abierta.current = "kan";
    setSeleccion("kan");
    setMovil(true);
    setKan([]);
    cambiarPose("saludando");
  }

  function cambiarPose(nueva: Pose) {
    setPoseVisible(false);
    setTimeout(() => {
      setPose(nueva);
      setPoseVisible(true);
    }, 150);
  }

  const agregarKan = (t: string, mio: boolean) => setKan((k) => [...k, { texto: t, mio, hora: horaAhora() }]);

  function secuenciaKan(respuesta: string) {
    cambiarPose("telefono");
    setTimeout(() => {
      cambiarPose("respondiendo");
      agregarKan(respuesta, false);
      setTimeout(() => {
        cambiarPose("dudando");
        agregarKan(SEGUIMIENTO_KAN, false);
      }, 3000);
    }, 700);
  }

  async function enviar() {
    const t = texto.trim();
    if (!t) return;
    estabaAbajo.current = true;
    if (seleccion === "kan") {
      if (kanEscribiendo) return;
      // Lo hablado antes (sin la pregunta de seguimiento), para que Kan recuerde la conversación
      const historial: MensajeHistorialKan[] = kan
        .filter((m) => m.texto !== SEGUIMIENTO_KAN)
        .slice(-10)
        .map((m) => ({ rol: m.mio ? "usuario" : "kan", texto: m.texto }));
      agregarKan(t, true);
      setTexto("");
      cambiarPose("telefono");
      setKanEscribiendo(true);
      // La respuesta aparece mientras la IA la escribe: el primer trozo crea el mensaje
      let empezo = false;
      const mostrar = (hastaAhora: string) => {
        if (!empezo) {
          empezo = true;
          cambiarPose("respondiendo");
          agregarKan(hastaAhora, false);
        } else {
          setKan((k) => [...k.slice(0, -1), { ...k[k.length - 1], texto: hastaAhora }]);
        }
      };
      try {
        mostrar(await preguntarAKan(t, historial, mostrar));
      } catch (err) {
        console.error("Error al conectar con Kan IA:", err);
        mostrar("¡Ups! Ocurrió un error al intentar conectarme con mi servidor. Inténtalo de nuevo.");
      } finally {
        setKanEscribiendo(false);
      }
      setTimeout(() => {
        cambiarPose("dudando");
        agregarKan(SEGUIMIENTO_KAN, false);
      }, 3000);
      return;
    }
    if (typeof seleccion !== "number" || enviando) return;
    setEnviando(true);
    try {
      const res = await api("/api/chat/enviar", conJSON("POST", { destinatarioId: seleccion, texto: t }));
      if (res.ok) {
        // Lo que se haya escrito mientras se enviaba no se borra
        setTexto((v) => (v.trim() === t ? "" : v));
        cargarMensajes(seleccion);
        if (!contactos?.some((c) => c.UsuarioID === seleccion)) cargarContactos();
      } else if (res.status !== 401) avisar(await mensajeDeError(res, "No se pudo enviar el mensaje."), true);
    } catch {
      avisar("No se pudo enviar el mensaje. Revisa tu conexión e inténtalo de nuevo.", true);
    } finally {
      setEnviando(false);
    }
  }

  // Foto por el chat: se reduce en el navegador (máx. 1600 px) y va con lo que esté escrito
  async function enviarFoto(archivo: File | undefined) {
    if (entradaFoto.current) entradaFoto.current.value = "";
    if (!archivo || typeof seleccion !== "number" || enviando) return;
    const t = texto.trim();
    setEnviando(true);
    estabaAbajo.current = true;
    try {
      const blob = await reducirFoto(archivo, 1600).catch(() => null);
      if (!blob) return avisar("Ese archivo no es una imagen que podamos usar. Elige una foto JPG, PNG o WebP.", true);
      const datos = new FormData();
      datos.append("destinatarioId", String(seleccion));
      if (t) datos.append("texto", t);
      datos.append("foto", blob, `foto.${blob.type === "image/webp" ? "webp" : "jpg"}`);
      const res = await api("/api/chat/foto", { method: "POST", body: datos });
      if (res.ok) {
        setTexto((v) => (v.trim() === t ? "" : v));
        cargarMensajes(seleccion);
        if (!contactos?.some((c) => c.UsuarioID === seleccion)) cargarContactos();
      } else if (res.status !== 401) avisar(await mensajeDeError(res, "No se pudo enviar la foto."), true);
    } catch {
      avisar("No se pudo enviar la foto. Revisa tu conexión e inténtalo de nuevo.", true);
    } finally {
      setEnviando(false);
    }
  }

  // Globito por contacto: la conversación abierta no cuenta (sus mensajes se marcan leídos)
  // Antes del primer aviso de /api/chat/no-leidos se usa lo que trajo la lista de contactos
  const sinLeer = (c: Contacto) => {
    if (c.UsuarioID === seleccion) return 0;
    if (!avisoNoLeidos) return c.NoLeidos || 0;
    return noLeidos.porContacto[String(c.UsuarioID)] ?? 0;
  };

  // Con 2 letras o más se ve la búsqueda; null mientras llega
  const encontrados = resultados?.q === q ? resultados : null;
  const lista = buscando ? (encontrados?.lista ?? null) : contactos;
  const fallo = buscando ? encontrados?.lista === null : errorContactos && !contactos;

  return (
    <div id="app">
      <div className={`chat-layout${movil ? " mobile-active" : ""}`} id="chat-layout-box">
        <div className="chat-sidebar">
          <div className="sidebar-header" id="rol-title">
            {miRol === "proveedor" ? "💬 Emprendedores Interesados" : "🏭 Proveedores de Materiales"}
          </div>
          <div className="buscar-contacto">
            <input
              id="buscar-contacto"
              type="search"
              placeholder="Buscar a alguien por su nombre"
              aria-label="Buscar a alguien por su nombre"
              autoComplete="off"
              maxLength={100}
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
            />
          </div>
          <div className="contact-list" id="lista-contactos">
            <div
              className={`contact-item kan-pinned-item${seleccion === "kan" ? " active" : ""}`}
              id="contacto-kan"
              role="button"
              tabIndex={0}
              onClick={abrirKan}
              onKeyDown={(e) => e.key === "Enter" && abrirKan()}
            >
              <div className="contact-avatar-side">
                <ImagenFija src={POSES_KAN.saludando} alt="Kan Avatar" width={42} height={42} sizes="42px" />
              </div>
              <div style={{ overflow: "hidden", flex: 1 }}>
                <strong
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    color: "var(--color-secundario)",
                    fontSize: 14,
                  }}
                >
                  Kan{" "}
                  <span
                    style={{ fontSize: 10, backgroundColor: "var(--color-principal)", color: "white", padding: "1px 6px", borderRadius: 10 }}
                  >
                    Asistente
                  </span>
                </strong>
                <span style={{ fontSize: 11, color: "var(--color-principal)" }}>🟢 Asistente Virtual 24/7</span>
              </div>
            </div>

            {fallo ? (
              <p className="nota-contactos" role="status">
                {buscando ? "No se pudo buscar. Inténtalo de nuevo." : "No se pudieron cargar tus conversaciones. Recarga la página."}
              </p>
            ) : !lista ? (
              <p className="nota-contactos" role="status">{buscando ? "Buscando…" : "Cargando tus conversaciones…"}</p>
            ) : !lista.length ? (
              buscando ? (
                <p className="nota-contactos" role="status">{`No encontramos a nadie con «${q}».`}</p>
              ) : (
                <div className="nota-contactos" role="status">
                  <KanVacio pose="durmiendo" tamano="chico">
                    Todavía no tienes conversaciones. Busca a alguien por su nombre para escribirle.
                  </KanVacio>
                </div>
              )
            ) : (
              // Llegan primero los que tienen mensajes sin leer y luego las conversaciones recientes
              lista.map((c) => {
                const n = sinLeer(c);
                return (
                  <div
                    key={c.UsuarioID}
                    className={`contact-item${seleccion === c.UsuarioID ? " active" : ""}`}
                    id={`contacto-${c.UsuarioID}`}
                    role="button"
                    tabIndex={0}
                    onClick={() => abrir(c)}
                    onKeyDown={(e) => e.key === "Enter" && abrir(c)}
                  >
                    <div className="contact-avatar-side">
                      {c.FotoPerfilURL ? (
                        <FotoOferta src={c.FotoPerfilURL} alt="" width={42} height={42} sizes="42px" className="foto-contacto" />
                      ) : (
                        (c.NombreRazonSocial || "").substring(0, 2).toUpperCase()
                      )}
                    </div>
                    <div style={{ overflow: "hidden", flex: 1 }}>
                      <strong
                        style={{
                          display: "block",
                          color: "var(--color-secundario)",
                          fontSize: 14,
                          whiteSpace: "nowrap",
                          textOverflow: "ellipsis",
                          overflow: "hidden",
                        }}
                      >
                        {c.NombreRazonSocial}
                      </strong>
                      <span style={{ fontSize: 11, color: "var(--color-principal)" }}>
                        {c.TipoRol} · {c.NombreDepartamento || "Nicaragua"}
                      </span>
                    </div>
                    <span className="contacto-no-leidos" id={`no-leidos-${c.UsuarioID}`} hidden={!n}>
                      {n > 99 ? "99+" : n || ""}
                    </span>
                  </div>
                );
              })
            )}
          </div>
        </div>

        <div className="chat-main-area" id="chat-principal">
          {seleccion === null ? (
            <div className="no-chat-placeholder" id="pantalla-vacia">
              <KanVacio pose="saludando">
                <strong style={{ display: "block", fontSize: 17, color: "var(--color-secundario)" }}>Tus mensajes directos</strong>
                <span style={{ fontSize: 14, color: "var(--text-muted)" }}>Elige una conversación o busca a alguien por su nombre.</span>
              </KanVacio>
            </div>
          ) : (
            <div className="chat-container" id="pantalla-activa" style={{ display: "flex" }}>
              <div className="chat-header">
                <button className="btn-back-chat" onClick={() => setMovil(false)} aria-label="Volver a los contactos">
                  <i className="ti ti-arrow-left" aria-hidden="true" />
                </button>
                <div className="chat-avatar-sm" id="chat-vendor-avatar">
                  {seleccion === "kan" ? (
                    <ImagenFija src={POSES_KAN.saludando} alt="Kan Avatar" width={40} height={40} sizes="40px" />
                  ) : contacto?.FotoPerfilURL ? (
                    <FotoOferta src={contacto.FotoPerfilURL} alt="" width={40} height={40} sizes="40px" className="foto-contacto" />
                  ) : (
                    iniciales(contacto?.NombreRazonSocial || "")
                  )}
                </div>
                <div className="chat-hinfo">
                  <div className="chat-hname" id="chat-vendor-name">
                    {seleccion === "kan" ? "Kan (Asistente Virtual)" : contacto?.NombreRazonSocial}
                  </div>
                  <div className="chat-hsub" id="chat-vendor-sub">
                    {seleccion === "kan"
                      ? "Asistente del Sistema EntreLazados"
                      : `Ubicado en ${contacto?.NombreDepartamento || "Nicaragua"}`}
                  </div>
                </div>
                {seleccion !== "kan" && contacto && (
                  <div className="chat-acciones">
                    <Denunciar
                      que={{ tipo: "Conversacion", usuarioId: contacto.UsuarioID, nombre: contacto.NombreRazonSocial || "esta persona" }}
                      className="chat-accion"
                      texto=""
                    />
                    {/* A quien administra el sitio no se le bloquea */}
                    {!["administrador", "admin"].includes((contacto.TipoRol || "").toLowerCase()) && !contacto.Bloqueada && (
                      <button
                        type="button"
                        className="chat-accion"
                        id="btn-bloquear"
                        aria-label={`Bloquear a ${contacto.NombreRazonSocial || "esta persona"}`}
                        title="Bloquear"
                        onClick={() => cambiarBloqueo(contacto)}
                      >
                        <i className="ti ti-ban" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* BANNER DE POSES DE KAN */}
              {seleccion === "kan" && (
                <div className="kan-chat-banner" id="kanChatBanner" style={{ display: "flex" }}>
                  <ImagenFija
                    src={POSES_KAN[pose]}
                    alt="Kan Pose"
                    id="imgKanChatPose"
                    width={196}
                    height={110}
                    sizes="196px"
                    style={{ opacity: poseVisible ? 1 : 0 }}
                  />
                </div>
              )}

              <div
                className="chat-messages"
                id="chat-msgs"
                role="region"
                aria-label="Mensajes"
                tabIndex={0}
                aria-busy={seleccion === "kan" ? kanEscribiendo : cargandoAnteriores}
                ref={area}
                onScroll={(e) => {
                  const el = e.currentTarget;
                  estabaAbajo.current = el.scrollHeight - el.scrollTop <= el.clientHeight + 60;
                }}
              >
                {seleccion === "kan" ? (
                  <>
                    <div className="msg them">
                      <div className="msg-bubble">
                        {conNegritas(kanTextos.saludo)}
                        <div className="kan-quick-options-chat">
                          {kanTextos.opciones.map(([boton, pregunta, respuesta]) => (
                            <button
                              key={boton}
                              className="kan-opt-btn-chat"
                              onClick={() => {
                                agregarKan(pregunta, true);
                                secuenciaKan(respuesta);
                              }}
                            >
                              {boton}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                    {kan.map((m, i) => (
                      <div className={`msg ${m.mio ? "me" : "them"}`} key={i}>
                        <div className="msg-bubble">{m.mio ? m.texto : conNegritas(m.texto)}</div>
                        <div className="msg-time">{m.hora}</div>
                      </div>
                    ))}
                  </>
                ) : (
                  <>
                  {conversacion.hayAnteriores && (
                    <button type="button" className="btn-anteriores" id="btn-anteriores" onClick={verAnteriores} aria-disabled={cargandoAnteriores}>
                      {cargandoAnteriores ? "Cargando…" : "Ver anteriores"}
                    </button>
                  )}
                  {conversacion.mensajes.map((m) => {
                    const esMio = m.RemitenteID === miId;
                    return (
                      <div className={`msg ${esMio ? "me" : "them"}`} key={m.MensajeID}>
                        <div className="msg-bubble">
                          {m.Foto && (
                            <a href={m.Foto} target="_blank" rel="noopener noreferrer" className="msg-foto" aria-label="Abrir la foto en grande">
                              {/* eslint-disable-next-line @next/next/no-img-element -- foto privada: la entrega la API con la sesión */}
                              <img src={m.Foto} alt={esMio ? "Foto que enviaste" : "Foto que te enviaron"} loading="lazy" />
                            </a>
                          )}
                          {m.ContenidoTexto}
                        </div>
                        <div className="msg-time">
                          {new Date(m.FechaEnvio).toLocaleTimeString("es-NI", { hour: "2-digit", minute: "2-digit", hour12: true })}
                          {esMio &&
                            (m.EsLeido ? (
                              <>
                                {" "}
                                <span className="visto" title="Visto">
                                  <i className="ti ti-checks" aria-hidden="true" />
                                </span>
                              </>
                            ) : (
                              <>
                                {" "}
                                <i className="ti ti-check" title="Enviado" aria-hidden="true" />
                              </>
                            ))}
                        </div>
                      </div>
                    );
                  })}
                  </>
                )}
              </div>

              {seleccion !== "kan" && contacto?.Bloqueada ? (
                <div className="chat-input-bar chat-bloqueada" role="status">
                  <span>
                    <i className="ti ti-ban" aria-hidden="true" /> Bloqueaste a esta persona.
                  </span>
                  <button type="button" className="chat-desbloquear" id="btn-desbloquear" onClick={() => cambiarBloqueo(contacto)}>
                    Desbloquear
                  </button>
                </div>
              ) : (
              <div className="chat-input-bar">
                {fotos && seleccion !== "kan" && (
                  <>
                    <input
                      ref={entradaFoto}
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      id="chat-foto"
                      hidden
                      onChange={(e) => enviarFoto(e.target.files?.[0])}
                    />
                    <button
                      type="button"
                      className="chat-adjuntar"
                      id="btn-chat-foto"
                      onClick={() => entradaFoto.current?.click()}
                      aria-label="Enviar una foto"
                      title="Enviar una foto"
                      aria-disabled={enviando}
                    >
                      <i className="ti ti-photo-plus" aria-hidden="true" />
                    </button>
                  </>
                )}
                <input
                  className="chat-input"
                  id="chat-text"
                  type="text"
                  placeholder="Escribe un mensaje..."
                  aria-label="Mensaje"
                  value={texto}
                  onChange={(e) => setTexto(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") enviar();
                  }}
                />
                <button className="chat-send" onClick={enviar} aria-label="Enviar" aria-disabled={enviando}>
                  <i className="ti ti-send" aria-hidden="true" />
                </button>
              </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
