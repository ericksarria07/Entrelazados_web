"use client";
// Foto de perfil en Mi perfil: el círculo de la cabecera con «Cambiar foto» y «Quitar».
// Se recorta cuadrada y se reduce a 512 px en el navegador; el servidor revisa el contenido.
import { useRef, useState } from "react";
import FotoOferta from "@/componentes/FotoOferta";
import { api, mensajeDeError } from "@/lib/cliente/api";
import { avisar, confirmar } from "@/lib/cliente/avisos";
import { reducirFoto } from "@/lib/cliente/fotos";

export default function FotoPerfil({ inicial, icono, nombre }: { inicial: string | null; icono: string; nombre: string }) {
  const [foto, setFoto] = useState(inicial);
  const [ocupado, setOcupado] = useState(false);
  const entrada = useRef<HTMLInputElement>(null);

  async function subir(archivo: File | undefined) {
    if (!archivo) return;
    setOcupado(true);
    try {
      const blob = await reducirFoto(archivo, 512, true).catch(() => null);
      if (!blob) return avisar("Ese archivo no es una imagen que podamos usar. Elige una foto JPG, PNG o WebP.", true);
      const datos = new FormData();
      datos.append("foto", blob, `perfil.${blob.type === "image/webp" ? "webp" : "jpg"}`);
      const res = await api("/api/cuenta/foto", { method: "PUT", body: datos });
      if (!res.ok) return avisar(await mensajeDeError(res, "No se pudo guardar tu foto."), true);
      const r = (await res.json()) as { foto: string; message: string };
      setFoto(r.foto);
      avisar(r.message);
    } catch {
      avisar("No se pudo conectar al servidor. Intenta de nuevo en unos minutos.", true);
    } finally {
      setOcupado(false);
      if (entrada.current) entrada.current.value = "";
    }
  }

  async function quitar() {
    if (!(await confirmar({ titulo: "¿Quitar tu foto de perfil?", texto: "Volverá a verse el ícono de tu rol.", aceptar: "Quitar" }))) return;
    setOcupado(true);
    try {
      const res = await api("/api/cuenta/foto", { method: "DELETE" });
      if (!res.ok) return avisar(await mensajeDeError(res, "No se pudo quitar tu foto."), true);
      setFoto(null);
      avisar("Quitamos tu foto de perfil.");
    } catch {
      avisar("No se pudo conectar al servidor. Intenta de nuevo en unos minutos.", true);
    } finally {
      setOcupado(false);
    }
  }

  return (
    <div className="foto-perfil">
      <div className="profile-avatar">
        {foto ? (
          <FotoOferta src={foto} alt={`Foto de perfil de ${nombre}`} fill sizes="100px" id="foto-perfil-imagen" />
        ) : (
          <i className={`ti ${icono}`} id="avatar-icon" aria-hidden="true" />
        )}
      </div>
      <div className="foto-perfil-botones">
        <input
          ref={entrada}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          id="foto-perfil-archivo"
          hidden
          onChange={(e) => subir(e.target.files?.[0])}
        />
        <button type="button" className="btn-foto" id="btn-cambiar-foto" disabled={ocupado} onClick={() => entrada.current?.click()}>
          <i className="ti ti-camera" aria-hidden="true" /> {ocupado ? "Guardando…" : foto ? "Cambiar foto" : "Poner foto"}
        </button>
        {foto && (
          <button type="button" className="btn-foto" id="btn-quitar-foto" disabled={ocupado} onClick={quitar}>
            Quitar
          </button>
        )}
      </div>
    </div>
  );
}
