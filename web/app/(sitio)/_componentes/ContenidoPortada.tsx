/* eslint-disable @next/next/no-img-element -- fotos de Unsplash, igual que antes */
// Tarjetas de categorías y repisa de "más buscados", compartidas por la portada (/) y /inicio.
// La primera tarjeta (la de bienvenida o la de iniciar sesión) la pone cada página.
import Link from "next/link";
import type { ReactNode } from "react";
import { fotoUnsplash } from "@/lib/unsplash";

export const UNSPLASH = "auto=format&fit=crop&ixlib=rb-4.1.0&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D";
export const FOTO_BIENVENIDA = `https://images.unsplash.com/photo-1605733160314-4fc7dac4bb16?q=80&w=1190&${UNSPLASH}`;

const MAS_BUSCADOS = [
  [`https://images.unsplash.com/photo-1599568723850-14196ee0f991?q=80&w=1196&${UNSPLASH}`, "Cuero Vacuno", "Cuero Vacuno Castaño (Pie de 30x30 cm)", "C$ 120.00 NIO"],
  [`https://images.unsplash.com/photo-1628024450128-30c4bb7507eb?q=80&w=1170&${UNSPLASH}`, "Hilo Encerado", "Hilo Encerado N° 9 para Costura Manual", "C$ 280.00 NIO"],
  [`https://plus.unsplash.com/premium_photo-1726769202190-ad2a3f2f360b?q=80&w=1170&${UNSPLASH}`, "Hebilla Metálica", "Hebilla Metálica Antioxidante 35mm", "C$ 45.00 NIO"],
  [`https://images.unsplash.com/photo-1727233432290-10a382f42bb3?q=80&w=688&${UNSPLASH}`, "Trabajo en Taller", "Pegamento Cemento Amarillo", "C$ 850.00 NIO"],
];

const PIELES = [
  ["https://images.unsplash.com/photo-1553062407-98eeb64c6a62?w=200", "Vacuno", "Vacuno Flor"],
  ["https://images.unsplash.com/photo-1590874103328-eac38a683ce7?w=200", "Gamuza", "Gamuza / Suede"],
  [`https://images.unsplash.com/photo-1699779328284-d13d2a4e6e6b?q=80&w=687&${UNSPLASH}`, "Suela", "Suela Gruesa"],
  ["https://images.unsplash.com/photo-1608256246200-53e635b5b65f?w=200", "Grabado", "Cuero Grabado"],
];

// conCategorias: con sesión, "Pieles" y "Herrajes" abren el mercado ya filtrado
export default function ContenidoPortada({ bienvenida, conCategorias = false }: { bienvenida: ReactNode; conCategorias?: boolean }) {
  return (
    <main className="main-content" id="contenido-principal" tabIndex={-1}>
      <div className="amazon-grid">
        <div className="amazon-card" id="loginCard">
          {bienvenida}
        </div>

        <div className="amazon-card">
          <h2>Cueros y Pieles Populares</h2>
          <div className="sub-grid">
            {PIELES.map(([foto, alt, texto]) => (
              <div className="sub-grid-item" key={texto}>
                <img {...fotoUnsplash(foto, 165)} decoding="async" alt={alt} />
                <span>{texto}</span>
              </div>
            ))}
          </div>
          <Link href={conCategorias ? "/mercado?categoria=Cuero%20Vacuno" : "/mercado"} className="amazon-card-link">
            Explorar todo en Pieles
          </Link>
        </div>

        <div className="amazon-card">
          <h2>Herrajes y Accesorios</h2>
          <img
            {...fotoUnsplash(`https://plus.unsplash.com/premium_photo-1682145989449-1e625c4982ce?q=80&w=1170&${UNSPLASH}`, 340)}
            loading="lazy"
            decoding="async"
            className="amazon-card-img"
            alt="Herrajes"
          />
          <Link href={conCategorias ? "/mercado?categoria=Herrajes" : "/mercado"} className="amazon-card-link">
            Ver Hebillas, Ojetes y Remaches
          </Link>
        </div>

        <div className="amazon-card">
          <h2>Materia Prima Directa de Curtiembres</h2>
          <p className="texto-gris" style={{ fontSize: 13, lineHeight: 1.5, marginBottom: 15 }}>
            Conecta directamente con productores de Masaya, Granada y Estelí sin intermediarios.
          </p>
          <img
            {...fotoUnsplash(`https://images.unsplash.com/photo-1607969892714-797a3d4c266a?q=80&w=1170&${UNSPLASH}`, 340)}
            loading="lazy"
            decoding="async"
            className="amazon-card-img"
            alt="Trabajador de Cuero"
          />
          <Link href="/mercado" className="amazon-card-link">
            Conocer a los Proveedores
          </Link>
        </div>
      </div>

      <section className="products-shelf">
        <h2 className="shelf-title">Insumos más buscados esta semana</h2>
        <div className="shelf-items">
          {MAS_BUSCADOS.map(([foto, alt, titulo, precio]) => (
            <div className="shelf-item" key={titulo}>
              <img {...fotoUnsplash(foto, 200)} loading="lazy" decoding="async" alt={alt} />
              <Link href="/mercado" className="shelf-item-title">
                {titulo}
              </Link>
              <div className="price-tag">{precio}</div>
            </div>
          ))}
        </div>
      </section>
    </main>
  );
}
