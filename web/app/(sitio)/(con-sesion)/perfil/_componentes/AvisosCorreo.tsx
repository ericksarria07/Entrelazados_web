"use client";
// Casilla de Mi perfil: correo si tengo mensajes del chat sin leer (lib/avisos-chat.ts).
// Se guarda al cambiarla; si falla, vuelve como estaba.
import { useState } from "react";
import { api, conJSON, mensajeDeError } from "@/lib/cliente/api";
import { avisar } from "@/lib/cliente/avisos";

export default function AvisosCorreo({ inicial }: { inicial: boolean }) {
  const [encendido, setEncendido] = useState(inicial);
  const [guardando, setGuardando] = useState(false);

  async function cambiar(valor: boolean) {
    setEncendido(valor);
    setGuardando(true);
    try {
      const res = await api("/api/cuenta/avisos", conJSON("PUT", { chatPorCorreo: valor }));
      if (!res.ok) {
        setEncendido(!valor);
        return avisar(await mensajeDeError(res, "No se pudo guardar el cambio."), true);
      }
      avisar(((await res.json()) as { message: string }).message);
    } catch {
      setEncendido(!valor);
      avisar("No se pudo conectar al servidor. Intenta de nuevo en unos minutos.", true);
    } finally {
      setGuardando(false);
    }
  }

  return (
    <label className="casilla-aviso" htmlFor="avisos-chat-correo">
      <input
        type="checkbox"
        id="avisos-chat-correo"
        checked={encendido}
        disabled={guardando}
        onChange={(e) => cambiar(e.target.checked)}
        aria-describedby="avisos-chat-ayuda"
      />
      <span>
        Avisarme por correo si tengo mensajes sin leer
        <small id="avisos-chat-ayuda">
          Después de 1 hora sin leerlos y como mucho una vez al día. El correo no incluye lo que te escribieron.
        </small>
      </span>
    </label>
  );
}
