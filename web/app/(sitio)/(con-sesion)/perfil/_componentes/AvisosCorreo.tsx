"use client";
// Casillas de Mi perfil: correo si tengo mensajes del chat sin leer (lib/avisos-chat.ts) y, para el
// emprendedor, correo cuando le toca reponer material (tipo "reposicion", lib/reposicion.ts).
// Se guarda al cambiarla; si falla, vuelve como estaba.
import { useState } from "react";
import { api, conJSON, mensajeDeError } from "@/lib/cliente/api";
import { avisar } from "@/lib/cliente/avisos";

const TEXTOS = {
  chat: {
    campo: "chatPorCorreo",
    id: "avisos-chat-correo",
    etiqueta: "Avisarme por correo si tengo mensajes sin leer",
    ayuda: "Después de 1 hora sin leerlos y como mucho una vez al día. El correo no incluye lo que te escribieron.",
  },
  reposicion: {
    campo: "reposicionPorCorreo",
    id: "avisos-reposicion-correo",
    etiqueta: "Avisarme por correo cuando me toca reponer material",
    ayuda: "Cuando tu inventario baja del mínimo o ya pasó el tiempo con que solés comprar algo. En la campana te avisamos igual.",
  },
} as const;

export default function AvisosCorreo({ inicial, tipo = "chat" }: { inicial: boolean; tipo?: keyof typeof TEXTOS }) {
  const t = TEXTOS[tipo];
  const [encendido, setEncendido] = useState(inicial);
  const [guardando, setGuardando] = useState(false);

  async function cambiar(valor: boolean) {
    setEncendido(valor);
    setGuardando(true);
    try {
      const res = await api("/api/cuenta/avisos", conJSON("PUT", { [t.campo]: valor }));
      if (!res.ok) {
        setEncendido(!valor);
        return avisar(await mensajeDeError(res, "No se pudo guardar el cambio."), true);
      }
      avisar(((await res.json()) as { message: string }).message);
    } catch {
      setEncendido(!valor);
      avisar("No se pudo conectar al servidor. Intentá de nuevo en unos minutos.", true);
    } finally {
      setGuardando(false);
    }
  }

  return (
    <label className="casilla-aviso" htmlFor={t.id}>
      <input
        type="checkbox"
        id={t.id}
        checked={encendido}
        disabled={guardando}
        onChange={(e) => cambiar(e.target.checked)}
        aria-describedby={`${t.id}-ayuda`}
      />
      <span>
        {t.etiqueta}
        <small id={`${t.id}-ayuda`}>{t.ayuda}</small>
      </span>
    </label>
  );
}
