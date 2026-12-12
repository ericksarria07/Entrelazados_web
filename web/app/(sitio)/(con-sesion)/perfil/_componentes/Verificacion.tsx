"use client";
// «Verificación» en Mi perfil (solo proveedores, lib/verificacion.ts): mandar una foto de la cédula o
// el RUC y una selfie sosteniéndola para pedir la insignia «Verificado». Es voluntaria. Las fotos se
// reducen en el navegador y son privadas: solo las ve la administración, y se borran 30 días después
// de revisarlas.
import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { api, mensajeDeError } from "@/lib/cliente/api";
import { avisar } from "@/lib/cliente/avisos";
import { reducirFoto } from "@/lib/cliente/fotos";
import type { MiVerificacion } from "@/lib/verificacion";
import { TEXTO_ESTADO, puedeEnviar } from "@/lib/verificacion-reglas";

const SIN_CONEXION = "No se pudo conectar al servidor. Intenta de nuevo en unos minutos.";
const fecha = (f: string) => new Date(f).toLocaleDateString("es-NI", { dateStyle: "long" });

const CLASE_ESTADO = {
  "sin-enviar": "estado-sin-enviar",
  "en-revision": "estado-en-revision",
  verificado: "estado-verificado",
  rechazado: "estado-rechazado",
} as const;

function Documento({ id, etiqueta, ayuda, elegir }: { id: string; etiqueta: string; ayuda: string; elegir: (f: File | null) => void }) {
  // La vista previa se crea al elegir la foto y se libera al cambiarla o al cerrar el formulario
  const [vista, setVista] = useState<string | null>(null);
  const actual = useRef<string | null>(null);
  useEffect(() => () => void (actual.current && URL.revokeObjectURL(actual.current)), []);

  function cambiar(archivo: File | null) {
    if (actual.current) URL.revokeObjectURL(actual.current);
    actual.current = archivo ? URL.createObjectURL(archivo) : null;
    setVista(actual.current);
    elegir(archivo);
  }

  return (
    <div className="documento">
      <label htmlFor={id} className="info-label">
        {etiqueta}
      </label>
      <small id={`${id}-ayuda`} className="nota-campo">
        {ayuda}
      </small>
      {vista && (
        // eslint-disable-next-line @next/next/no-img-element -- vista previa local (blob:), no pasa por next/image
        <img src={vista} alt={`Vista previa: ${etiqueta}`} className="documento-vista" />
      )}
      <input
        id={id}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        aria-describedby={`${id}-ayuda`}
        onChange={(e) => cambiar(e.target.files?.[0] ?? null)}
      />
    </div>
  );
}

export default function Verificacion({ inicial, disponible }: { inicial: MiVerificacion; disponible: boolean }) {
  const [estado, setEstado] = useState(inicial);
  const [abierto, setAbierto] = useState(false);
  const [identidad, setIdentidad] = useState<File | null>(null);
  const [selfie, setSelfie] = useState<File | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const titulo = useRef<HTMLHeadingElement>(null);

  async function enviar(e: FormEvent) {
    e.preventDefault();
    if (!identidad || !selfie) return setError("Elige las dos fotos: tu cédula o RUC y la selfie.");
    setError(null);
    setEnviando(true);
    try {
      const reducidas = await Promise.all([identidad, selfie].map((f) => reducirFoto(f, 1600).catch(() => null)));
      if (reducidas.some((b) => !b)) return setError("Una de las fotos no es una imagen que podamos usar. Elige fotos JPG, PNG o WebP.");
      const datos = new FormData();
      reducidas.forEach((b, i) => datos.append("documento", b!, `${i ? "selfie" : "identidad"}.${b!.type === "image/webp" ? "webp" : "jpg"}`));
      const res = await api("/api/cuenta/verificacion", { method: "POST", body: datos });
      if (!res.ok) return setError(await mensajeDeError(res, "No se pudieron enviar tus documentos."));
      const r = (await res.json()) as MiVerificacion & { message: string };
      setEstado({ estado: r.estado, motivo: r.motivo, enviada: r.enviada, revisada: r.revisada });
      setAbierto(false);
      setIdentidad(null);
      setSelfie(null);
      avisar(r.message);
      titulo.current?.focus();
    } catch {
      setError(SIN_CONEXION);
    } finally {
      setEnviando(false);
    }
  }

  return (
    <section className="verificacion" id="verificacion" aria-labelledby="titulo-verificacion">
      <h2 className="section-header" id="titulo-verificacion" ref={titulo} tabIndex={-1}>
        <i className="ti ti-rosette-discount-check" aria-hidden="true" /> Verificación
        <span className={`estado-verificacion ${CLASE_ESTADO[estado.estado]}`} id="estado-verificacion">
          {TEXTO_ESTADO[estado.estado]}
        </span>
      </h2>

      {estado.estado === "verificado" && (
        <p>Tu cuenta tiene la insignia «Verificado»: se ve en tus publicaciones y en tu perfil público.</p>
      )}
      {estado.estado === "en-revision" && (
        <p>
          Recibimos tus documentos{estado.enviada && <> el {fecha(estado.enviada)}</>}. Te avisamos en la campana y por correo cuando los revisemos.
        </p>
      )}
      {estado.estado === "rechazado" && (
        <p className="verificacion-rechazo" role="note">
          <strong>No pudimos verificar tu cuenta.</strong> Motivo: {estado.motivo || "sin detalle"}. Puedes mandar tus documentos otra vez.
        </p>
      )}
      {estado.estado === "sin-enviar" && (
        <p>
          Es <strong>opcional</strong>: puedes publicar y vender sin ella. Si nos mandas una foto de tu cédula o RUC y una selfie sosteniéndola, revisamos que
          seas quien dices y tus publicaciones muestran la insignia «Verificado».
        </p>
      )}

      {puedeEnviar(estado.estado) &&
        (!disponible ? (
          <p className="nota-campo">La verificación con documentos todavía no está disponible.</p>
        ) : !abierto ? (
          <div className="cuenta-botones">
            <button type="button" className="btn-perfil" id="btn-abrir-verificacion" onClick={() => setAbierto(true)}>
              <i className="ti ti-id" aria-hidden="true" /> {estado.estado === "rechazado" ? "Mandar otra vez" : "Pedir la verificación"}
            </button>
          </div>
        ) : (
          <form className="form-verificacion" id="form-verificacion" onSubmit={enviar} noValidate>
            <div className="documentos">
              <Documento
                id="doc-identidad"
                etiqueta="Foto de tu cédula o RUC"
                ayuda="Que se lean el nombre y el número. Sin reflejos."
                elegir={setIdentidad}
              />
              <Documento
                id="doc-selfie"
                etiqueta="Selfie sosteniendo el documento"
                ayuda="Tu cara y el documento, en la misma foto."
                elegir={setSelfie}
              />
            </div>
            <p className="nota-campo">
              Solo las ve la administración, nunca otras personas. Las borramos 30 días después de revisarlas o si eliminas tu cuenta. Más en la{" "}
              <Link href="/privacidad#verificacion">política de privacidad</Link>.
            </p>
            {error && (
              <p className="perfil-error" role="alert" id="error-verificacion">
                <i className="ti ti-alert-circle" aria-hidden="true" /> {error}
              </p>
            )}
            <div className="cuenta-botones">
              <button type="submit" className="btn-perfil" id="btn-enviar-verificacion" disabled={enviando}>
                <i className="ti ti-send" aria-hidden="true" /> {enviando ? "Enviando…" : "Enviar documentos"}
              </button>
              <button type="button" className="btn-perfil btn-secundario" disabled={enviando} onClick={() => (setAbierto(false), setError(null))}>
                Cancelar
              </button>
            </div>
          </form>
        ))}
    </section>
  );
}
