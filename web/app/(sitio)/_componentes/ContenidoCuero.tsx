/* eslint-disable @next/next/no-img-element -- fotos de Unsplash, igual que antes */
// Contenido de cuero de la portada (/) y de /inicio: el panel de
// cuero con pespunte, "Lo que encontrás", "Cómo comprás", "Lo más buscado" y, sin sesión,
// la invitación para proveedores. Cada página pone su cabecera y su sub-barra.
// Esas secciones van con voseo y con datos reales del sitio (lib/portada-datos.ts): cuántas
// publicaciones hay y de qué departamentos, lo más guardado esta semana y de dónde son los
// proveedores. Si la base no responde, se muestran los textos fijos.
// Los estilos son de portada.module.css: la página que lo usa pone su clase .pagina.
import Link from "next/link";
import { connection } from "next/server";
import { fotoUnsplash } from "@/lib/unsplash";
import PortadaMaterial from "@/componentes/sitio/PortadaMaterial";
import { registrarError } from "@/lib/errores";
import { type DatosPortada, datosDeLaPortada } from "@/lib/portada-datos";
import { type Grupo, listaDeLugares } from "@/lib/portada-reglas";
import type { DatosSesion } from "@/lib/sesion";
import estilos from "../portada.module.css";

export const UNSPLASH = "auto=format&fit=crop&ixlib=rb-4.1.0&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D";

const foto = (id: string, w = 1170) => `https://images.unsplash.com/${id}?q=80&w=${w}&${UNSPLASH}`;

const CATEGORIAS: { grupo: Grupo; nombre: string; detalle: string; foto: string; alt: string; filtro: string }[] = [
  { grupo: "pieles", nombre: "Pieles", detalle: "Vacuno, gamuza, cuero grabado", foto: foto("photo-1599568723850-14196ee0f991", 1196), alt: "Cuero vacuno castaño", filtro: "Vacuno" },
  { grupo: "herrajes", nombre: "Herrajes", detalle: "Hebillas, ojetes y remaches", foto: "https://plus.unsplash.com/premium_photo-1682145989449-1e625c4982ce?q=80&w=1170&" + UNSPLASH, alt: "Hebillas y herramientas sobre la mesa de trabajo", filtro: "Herrajes" },
  { grupo: "suelas", nombre: "Suelas", detalle: "Suelas, tacones y tapas", foto: foto("photo-1699779328284-d13d2a4e6e6b", 687), alt: "Suela de una bota", filtro: "Suelas" },
  { grupo: "hilos", nombre: "Hilos y pegamentos", detalle: "Hilo encerado, cemento de contacto y látex", foto: foto("photo-1628024450128-30c4bb7507eb"), alt: "Carretes de hilo encerado", filtro: "Pegamentos" },
];

const PASOS = [
  ["Buscá cerca de tu taller", "Filtrá por categoría y mirá a cuántos kilómetros está cada proveedor."],
  ["Negociá por chat", "Pedí precio por volumen, proponé el tuyo o abrí un pedido para recibir cotizaciones."],
  ["Cerrá el trato", "Se ponen de acuerdo en el pago y la entrega por chat; los dos confirman y después se califican."],
];

const MAS_BUSCADOS = [
  [foto("photo-1599568723850-14196ee0f991", 1196), "Cuero vacuno castaño", "Cuero vacuno castaño, pie de 30 × 30 cm", "C$ 120"],
  [foto("photo-1628024450128-30c4bb7507eb"), "Carrete de hilo encerado", "Hilo encerado n.º 9 para costura a mano", "C$ 280"],
  ["https://plus.unsplash.com/premium_photo-1726769202190-ad2a3f2f360b?q=80&w=1170&" + UNSPLASH, "Hebilla metálica en un cinturón", "Hebilla metálica antioxidante de 35 mm", "C$ 45"],
  [foto("photo-1727233432290-10a382f42bb3", 688), "Botella de pegamento", "Pegamento cemento amarillo, galón", "C$ 850"],
];

const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;
// "C$ 45" si es entero; "C$ 1.50" si tiene centavos
const precioCorto = (n: number) =>
  "C$ " + n.toLocaleString("es-NI", Number.isInteger(n) ? { maximumFractionDigits: 0 } : { minimumFractionDigits: 2, maximumFractionDigits: 2 });

async function cargarDatos(): Promise<DatosPortada | null> {
  // Los datos son de cada visita: sin esto, Next.js intenta consultar la base al prerenderizar
  // (y el driver de Postgres usa la hora actual, lo que Next.js no permite ahí)
  await connection();
  try {
    return await datosDeLaPortada();
  } catch (err) {
    await registrarError(err, { metodo: "GET", ruta: "/ (datos de la portada)" });
    return null;
  }
}

// enInicio: en /inicio los botones llevan al mercado y al perfil (ya se está en el panel)
export default async function ContenidoCuero({ usuario, enInicio = false }: { usuario: DatosSesion | null; enInicio?: boolean }) {
  const datos = await cargarDatos();
  const lugaresTodos = datos ? datos.departamentos.slice(0, 3).map((d) => d.departamento) : [];
  const buscados = datos?.buscados ?? [];
  return (
    <main id="contenido-principal" tabIndex={-1}>
      <section className={estilos.cuero} aria-labelledby="titulo-portada">
        <div className={estilos.pespunte}>
          <div className={estilos.texto}>
            {usuario ? (
              <>
                <h1 id="titulo-portada" className={estilos.titulo}>
                  Hola de nuevo, {usuario.nombre}
                </h1>
                <p className={estilos.bajada}>
                  {enInicio
                    ? "Buscá cerca de tu taller, revisá tus pedidos y conversá con proveedores."
                    : "Tus tratos, pedidos y mensajes te esperan en tu panel."}
                </p>
                <div className={estilos.acciones}>
                  {enInicio ? (
                    <>
                      <Link href="/mercado" className={estilos.botonClaro}>
                        Ver el mercado
                      </Link>
                      {usuario.rol.toLowerCase() === "emprendedor" ? (
                        <Link href="/calculadora" className={estilos.botonBorde}>
                          Calcular materiales
                        </Link>
                      ) : (
                        <Link href="/perfil" className={estilos.botonBorde}>
                          Ir a mi perfil
                        </Link>
                      )}
                    </>
                  ) : (
                    <>
                      <Link href={usuario.esAdmin ? "/admin" : "/inicio"} className={estilos.botonClaro}>
                        Ir a mi panel
                      </Link>
                      <Link href="/mercado" className={estilos.botonBorde}>
                        Ver el mercado
                      </Link>
                    </>
                  )}
                </div>
              </>
            ) : (
              <>
                <h1 id="titulo-portada" className={estilos.titulo}>
                  Cuero, herrajes y suelas de proveedores de Nicaragua
                </h1>
                <p className={estilos.bajada}>
                  Para talleres de calzado y marroquinería: compara precios según la distancia a tu taller,
                  puja en subastas y negocia directo con quien vende.
                </p>
                <div className={estilos.acciones}>
                  <Link href="/mercado" className={estilos.botonClaro}>
                    Ver el mercado
                  </Link>
                  <Link href="/unirse" className={estilos.botonBorde}>
                    Crear cuenta gratis
                  </Link>
                </div>
              </>
            )}
          </div>
          <img
            {...fotoUnsplash(foto("photo-1607969892714-797a3d4c266a"), 520)}
            decoding="async"
            className={estilos.fotoTaller}
            alt="Artesano trabajando el cuero en su taller"
          />
        </div>
      </section>

      {/* Las secciones van en una hoja clara encima del fondo de la página */}
      <div className={estilos.hoja}>
        <section className={estilos.seccion} aria-labelledby="titulo-categorias">
          <div className={estilos.encabezadoFila}>
            <h2 id="titulo-categorias" className={estilos.subtitulo}>
              Lo que encontrás
            </h2>
            <p className={estilos.bajadaSeccion}>
              {lugaresTodos.length
                ? `Materia prima de talleres y curtiembres de ${listaDeLugares([...lugaresTodos, "todo el país"])}.`
                : "Materia prima de talleres y curtiembres de todo el país."}
            </p>
          </div>
          <ul className={estilos.categorias}>
            {CATEGORIAS.map((c) => {
              const g = datos?.grupos[c.grupo];
              return (
                <li key={c.nombre}>
                  <Link href={`/mercado?categoria=${encodeURIComponent(c.filtro)}`} className={estilos.categoria}>
                    <span className={estilos.marcoFoto}>
                      <img {...fotoUnsplash(c.foto, 300)} loading="lazy" decoding="async" alt="" />
                    </span>
                    <span className={estilos.categoriaNombre}>{c.nombre}</span>
                    <span className={estilos.categoriaDetalle}>{c.detalle}</span>
                    {g && (
                      <span className={estilos.categoriaDato}>
                        <i className="ti ti-map-pin" aria-hidden="true" />{" "}
                        {g.publicaciones
                          ? `${plural(g.publicaciones, "publicación", "publicaciones")}${g.lugares.length ? ` · ${listaDeLugares(g.lugares)}` : ""}`
                          : "Todavía sin publicaciones: ¡publicá la primera!"}
                      </span>
                    )}
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>

        {/* Ribete de tejido entre secciones */}
        <div className={estilos.ribete} aria-hidden="true" />

        <section className={estilos.franja} aria-labelledby="titulo-pasos">
          <div className={`${estilos.seccion} ${estilos.comoComprar}`}>
            <div>
              <h2 id="titulo-pasos" className={estilos.subtitulo}>
                Cómo comprás
              </h2>
              <ol className={estilos.pasos}>
                {PASOS.map(([titulo, texto]) => (
                  <li key={titulo}>
                    <h3>{titulo}</h3>
                    <p>{texto}</p>
                  </li>
                ))}
              </ol>
            </div>
            <aside className={estilos.origen} aria-labelledby="titulo-origen">
              <img src="/volcan.webp" alt="" className={estilos.volcan} loading="lazy" decoding="async" />
              <h3 id="titulo-origen">De dónde son los proveedores</h3>
              {datos?.departamentos.length ? (
                <ul className={estilos.lugares}>
                  {datos.departamentos.map((d) => (
                    <li key={d.departamento}>
                      <span>{d.departamento}</span>
                      <strong>{plural(d.proveedores, "proveedor", "proveedores")}</strong>
                    </li>
                  ))}
                </ul>
              ) : (
                <p>De Masaya a Estelí: los proveedores publican desde todo el país.</p>
              )}
              <p className={estilos.notaOrigen}>Todo en córdobas (C$). El pago y la entrega los acordás con el proveedor.</p>
            </aside>
          </div>
        </section>

        <section className={estilos.seccion} aria-labelledby="titulo-buscados">
          <div className={estilos.encabezadoFila}>
            <div>
              <h2 id="titulo-buscados" className={estilos.subtitulo}>
                Lo más buscado esta semana
              </h2>
              <p className={estilos.bajadaSeccion}>
                {buscados.length ? "Lo que más están guardando los talleres estos días." : "Ejemplos de lo que se consigue en el mercado."}
              </p>
            </div>
            <Link href="/mercado" className={estilos.enlace}>
              Ver todo el mercado
            </Link>
          </div>
          <ul className={estilos.repisa}>
            {buscados.length
              ? buscados.map((b) => (
                  <li key={b.id}>
                    <Link href={`/publicacion/${b.id}`} className={estilos.producto}>
                      <span className={estilos.marcoFoto}>
                        {b.foto ? (
                          <img src={b.foto} loading="lazy" decoding="async" alt={b.titulo} />
                        ) : (
                          <PortadaMaterial categoria={b.categoria} tamano="grande" />
                        )}
                      </span>
                      <span className={estilos.productoNombre}>{b.titulo}</span>
                      {b.departamento && (
                        <span className={estilos.productoLugar}>
                          <i className="ti ti-map-pin" aria-hidden="true" /> {b.departamento}
                        </span>
                      )}
                      <span className={`etiqueta-cuero ${estilos.productoPrecio}`}>
                        {precioCorto(b.precio)}
                        <small>{b.unidad}</small>
                      </span>
                    </Link>
                  </li>
                ))
              : MAS_BUSCADOS.map(([src, alt, titulo, precio]) => (
                  <li key={titulo}>
                    <Link href="/mercado" className={estilos.producto}>
                      <span className={estilos.marcoFoto}>
                        <img {...fotoUnsplash(src, 240)} loading="lazy" decoding="async" alt={alt} />
                      </span>
                      <span className={estilos.productoNombre}>{titulo}</span>
                      <span className={estilos.precio}>desde {precio}</span>
                    </Link>
                  </li>
                ))}
            {buscados.length > 0 && buscados.length < 4 && (
              <li className={estilos.cotizarLugar}>
                <Link href="/mercado#tab-pedidos" className={estilos.cotizar}>
                  <i className="ti ti-clipboard-list" aria-hidden="true" />
                  <strong>¿No encontrás lo que buscás?</strong>
                  <span>Pedí una cotización y te responden los proveedores.</span>
                </Link>
              </li>
            )}
          </ul>
        </section>

        {!usuario && (
          <section className={estilos.seccion} aria-labelledby="titulo-vender">
            <div className={estilos.vender}>
              <div>
                <h2 id="titulo-vender" className={estilos.subtitulo}>
                  ¿Vendés cuero o insumos?
                </h2>
                <p>Publicá tus productos gratis y recibí pedidos de talleres de Masaya, Granada, Estelí y todo el país.</p>
              </div>
              <Link href="/unirse" className={estilos.botonOscuro}>
                Registrarme como proveedor
              </Link>
            </div>
          </section>
        )}
      </div>
    </main>
  );
}
