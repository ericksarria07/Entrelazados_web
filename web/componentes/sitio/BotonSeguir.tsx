// Botón «Seguir» / «Siguiendo» de un proveedor (perfil público y página de una publicación).
// Solo lo ve un emprendedor; quien lo sigue recibe un aviso cuando publica algo (lib/seguimientos.ts).
"use client";
import { useState } from "react";
import { api } from "@/lib/cliente/api";
import { avisar } from "@/lib/cliente/avisos";

export default function BotonSeguir({
  proveedorId,
  nombre,
  loSigo: inicial,
}: {
  proveedorId: number;
  nombre: string;
  loSigo: boolean;
}) {
  const [loSigo, setLoSigo] = useState(inicial);
  const [ocupado, setOcupado] = useState(false);

  async function cambiar() {
    setOcupado(true);
    try {
      const res = await api(`/api/seguimientos/${proveedorId}`, { method: loSigo ? "DELETE" : "POST" });
      const r = (await res.json().catch(() => ({}))) as { message?: string };
      if (res.ok) setLoSigo(!loSigo);
      avisar(r.message || "No se pudo cambiar. Inténtalo de nuevo.", !res.ok);
    } catch {
      avisar("Error de conexión con el servidor.", true);
    } finally {
      setOcupado(false);
    }
  }

  // Nombre fijo y aria-pressed: el lector dice «Seguir a X, botón, presionado» cuando ya lo sigue
  return (
    <button
      type="button"
      id="btn-seguir"
      className={loSigo ? "btn-sm" : "btn-sm cta"}
      aria-pressed={loSigo}
      aria-label={`Seguir a ${nombre}`}
      title={loSigo ? "Te avisamos cuando publica algo. Pulsa para dejar de seguirlo." : "Te avisaremos cuando publique algo"}
      disabled={ocupado}
      onClick={cambiar}
    >
      <i className={`ti ${loSigo ? "ti-user-check" : "ti-user-plus"}`} aria-hidden="true" /> {loSigo ? "Siguiendo" : "Seguir"}
    </button>
  );
}
