// Denunciar y bloquear desde el perfil público (solo con sesión y en un perfil ajeno)
"use client";
import { useEffect, useState } from "react";
import Denunciar from "@/componentes/sitio/Denunciar";
import { apiJSON } from "@/lib/cliente/api";
import { bloquearPersona, desbloquearPersona } from "@/lib/cliente/bloqueos";

export default function AccionesModeracion({ id, nombre }: { id: number; nombre: string }) {
  // null mientras no se sabe (el botón no aparece hasta saberlo)
  const [bloqueada, setBloqueada] = useState<boolean | null>(null);
  useEffect(() => {
    let vivo = true;
    apiJSON<{ bloqueada: boolean }>(`/api/bloqueos/${id}`)
      .then((d) => vivo && setBloqueada(d.bloqueada))
      .catch(() => {});
    return () => {
      vivo = false;
    };
  }, [id]);

  async function cambiar() {
    const listo = bloqueada ? await desbloquearPersona(id) : await bloquearPersona(id, nombre);
    if (listo) setBloqueada(!bloqueada);
  }

  return (
    <>
      <Denunciar que={{ tipo: "Persona", usuarioId: id, nombre }} />
      {bloqueada !== null && (
        <button type="button" className="btn-sm" id="btn-bloquear-perfil" onClick={cambiar}>
          <i className={`ti ${bloqueada ? "ti-lock-open" : "ti-ban"}`} aria-hidden="true" /> {bloqueada ? "Desbloquear" : "Bloquear"}
        </button>
      )}
    </>
  );
}
