// «Mis compras en grupo» en el dashboard del emprendedor: las abiertas con su avance y las que
// cerraron en los últimos 60 días. Si no está en ninguna, no se muestra.
"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { api } from "@/lib/cliente/api";

type Grupo = { grupoId: number; ofertaId: number; titulo: string; unidad: string; estado: string; cierre: string; meta: number; lleva: number; porcentaje: number; miCantidad: number | null; precioMeta: number };

const ESTADO: Record<string, string> = { Abierta: "Abierta", Lograda: "Lograda: revisá tu solicitud", Vencida: "No llegó a la meta", Cancelada: "Cancelada" };
const numero = (n: number) => n.toLocaleString("es-NI", { maximumFractionDigits: 2 });

export default function MisGrupos() {
  const [grupos, setGrupos] = useState<Grupo[]>([]);
  useEffect(() => {
    let vigente = true;
    api("/api/grupos/mios")
      .then((r) => (r.ok ? r.json() : []))
      .then((d: Grupo[]) => vigente && setGrupos(d))
      .catch(() => {});
    return () => {
      vigente = false;
    };
  }, []);
  if (!grupos.length) return null;
  return (
    <article className="card" id="cardMisGrupos">
      <div className="card-cabecera">
        <div>
          <h2>
            <i className="ti ti-users-group" aria-hidden="true" /> Mis compras en grupo
          </h2>
          <p className="card-sub">Lo que estás juntando con otros talleres para el precio por cantidad</p>
        </div>
        <Link href="/mercado#tab-grupos" className="btn btn-ghost">
          Ver en el Mercado
        </Link>
      </div>
      <ul className="lista-grupos">
        {grupos.map((g) => (
          <li key={g.grupoId}>
            <Link href={`/publicacion/${g.ofertaId}`}>{g.titulo}</Link>
            <span>
              {ESTADO[g.estado] ?? g.estado}
              {g.estado === "Abierta" ? ` · ${numero(g.lleva)} de ${numero(g.meta)} (${g.porcentaje} %) · ${g.cierre}` : ""}
              {g.miCantidad !== null ? ` · vos: ${numero(g.miCantidad)} ${g.unidad}` : ""}
            </span>
          </li>
        ))}
      </ul>
    </article>
  );
}
