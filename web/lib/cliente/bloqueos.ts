// Bloquear y desbloquear desde el chat o el perfil público. true si cambió.
import { api, apiJSON, mensajeDeError } from "@/lib/cliente/api";
import { avisar, confirmar } from "@/lib/cliente/avisos";

export async function bloquearPersona(id: number, nombre: string): Promise<boolean> {
  let tratos = 0;
  try {
    tratos = (await apiJSON<{ tratosAbiertos: number }>(`/api/bloqueos/${id}`)).tratosAbiertos;
  } catch {
    /* sin el dato, se avisa igual de lo demás */
  }
  const seguir = await confirmar({
    titulo: `¿Bloquear a ${nombre}?`,
    texto:
      "No podrán escribirse, pedirse compras nuevas ni pujar en sus subastas. No le avisaremos." +
      (tratos
        ? ` Tienen ${tratos === 1 ? "un trato abierto" : `${tratos} tratos abiertos`}: ${tratos === 1 ? "sigue" : "siguen"} en tu dashboard para completarlo o cancelarlo.`
        : ""),
    aceptar: "Bloquear",
    peligro: true,
  });
  if (!seguir) return false;
  return cambiar(id, "PUT", "No se pudo bloquear a esta persona.");
}

export const desbloquearPersona = (id: number) => cambiar(id, "DELETE", "No se pudo desbloquear a esta persona.");

async function cambiar(id: number, method: "PUT" | "DELETE", error: string): Promise<boolean> {
  try {
    const res = await api(`/api/bloqueos/${id}`, { method });
    if (!res.ok) {
      avisar(await mensajeDeError(res, error), true);
      return false;
    }
    avisar(method === "PUT" ? "Bloqueaste a esta persona." : "Desbloqueaste a esta persona.");
    return true;
  } catch {
    avisar("Error de conexión con el servidor.", true);
    return false;
  }
}
