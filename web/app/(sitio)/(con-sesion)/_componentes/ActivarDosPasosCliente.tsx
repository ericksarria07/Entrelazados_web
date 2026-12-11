"use client";
// La parte de cliente de ActivarDosPasos: el mismo componente de Mi perfil, y al terminar recarga.
import { cerrarSesion } from "@/lib/cliente/sesion";
import DosPasos, { type EstadoDosPasos } from "../perfil/_componentes/DosPasos";

export default function ActivarDosPasosCliente({ estado }: { estado: EstadoDosPasos }) {
  async function salir() {
    await cerrarSesion();
    window.location.replace(new URL("/login", window.location.origin).href);
  }
  return (
    <>
      <DosPasos inicial={estado} alTerminar={() => window.location.reload()} />
      <div className="cuenta-botones">
        <button type="button" className="btn-perfil btn-secundario" id="btn-salir" onClick={salir}>
          Cerrar sesión
        </button>
      </div>
    </>
  );
}
