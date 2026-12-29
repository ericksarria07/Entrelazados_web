"use client";
// Registro en dos pantallas: primero solo se elige el perfil con dos tarjetas grandes del mismo
// tamaño; después, los campos de ese perfil en una sola tarjeta.
// «Cambiar» vuelve a la primera pantalla sin perder lo escrito (el formulario se queda montado).
// En la segunda pantalla, a los costados: Kan con un consejo por campo y la vista previa del perfil.
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import ImagenFija from "@/componentes/ImagenFija";
import { LOGO, POSES_KAN } from "@/componentes/imagenes-fijas";
import ConsejosKan from "./ConsejosKan";
import FormularioRegistro, { type Campos, type Rol } from "./FormularioRegistro";
import VistaPrevia from "./VistaPrevia";
import { PERFILES } from "./perfiles";
import estilos from "../registro.module.css";

export default function Registro({ revisarRobots }: { revisarRobots: boolean }) {
  const [rol, setRol] = useState<Rol | null>(null);
  const [pantalla, setPantalla] = useState<1 | 2>(1);
  const titulo1 = useRef<HTMLHeadingElement>(null);
  const titulo2 = useRef<HTMLHeadingElement>(null);
  const primeraVez = useRef(true);
  const [campo, setCampo] = useState("");
  const [campos, setCampos] = useState<Campos | null>(null);

  // Al cambiar de pantalla, el foco va al título nuevo (el lector de pantalla lo anuncia)
  useEffect(() => {
    if (primeraVez.current) {
      primeraVez.current = false;
      return;
    }
    (pantalla === 1 ? titulo1 : titulo2).current?.focus();
  }, [pantalla]);

  return (
    <div className={estilos.dosEscena}>
      <section hidden={pantalla !== 1} aria-labelledby="titulo-elegir">
        <h2
          id="titulo-elegir"
          ref={titulo1}
          tabIndex={-1}
          className={estilos.tituloGrande}
        >
          ¿Qué te describe mejor?
        </h2>
        <p className={estilos.bajadaGrande}>
          Elegí cómo vas a usar EntreLazados. Lo podés cambiar antes de
          terminar.
        </p>

        <div className={estilos.tarjetasPerfil}>
          {PERFILES.map((p) => (
            <button
              key={p.rol}
              type="button"
              id={p.id}
              className={estilos.tarjetaPerfil}
              aria-pressed={p.rol === rol}
              onClick={() => {
                setRol(p.rol);
                setPantalla(2);
              }}
            >
              <ImagenFija
                src={POSES_KAN[p.pose]}
                alt=""
                width={300}
                height={169}
                sizes="300px"
                className={estilos.kanTarjeta}
              />
              <span className={estilos.tarjetaRol}>
                <i className={`ti ${p.icono}`} aria-hidden="true" /> {p.rol}
              </span>
              <span className={estilos.tarjetaYo}>{p.yo}</span>
              <span className={estilos.tarjetaQuien}>{p.quien}</span>
              <span className={estilos.tarjetaVentajas}>
                {p.ventajas.map((v) => (
                  <span key={v.texto}>
                    <i className={`ti ${v.icono}`} aria-hidden="true" />
                    {v.texto}
                  </span>
                ))}
              </span>
              <span className={estilos.tarjetaAccion}>
                Registrarme como {p.rol.toLowerCase()}{" "}
                <i className="ti ti-arrow-right" aria-hidden="true" />
              </span>
            </button>
          ))}
        </div>

        <p className={estilos.yaTengo}>
          ¿Ya tenés cuenta?{" "}
          <Link href="/login" className="register-link">
            Iniciá sesión aquí
          </Link>
        </p>
      </section>

      {rol && (
        <div className={estilos.pantallaDatos} hidden={pantalla !== 2}>
          <ConsejosKan
            campo={campo}
            rol={rol}
            className={estilos.ladoConsejos}
          />
          <div className={`register-card ${estilos.tarjetaDatos}`}>
            <p className={estilos.plaquita}>
              <i
                className={`ti ${PERFILES.find((p) => p.rol === rol)!.icono}`}
                aria-hidden="true"
              />
              <span>
                Te registrás como <strong>{rol}</strong>
              </span>
              <button
                type="button"
                className={estilos.enlaceBoton}
                onClick={() => setPantalla(1)}
              >
                Cambiar
              </button>
            </p>

            <ImagenFija
              src={LOGO}
              alt="Logo EntreLazados"
              className="register-logo logo-marca"
              width={80}
              height={73}
            />
            <h2 ref={titulo2} tabIndex={-1}>
              Completá tus datos
            </h2>
            <p className="subtitle">
              Son los datos con los que te van a encontrar en el mercado.
            </p>

            <FormularioRegistro
              rol={rol}
              revisarRobots={revisarRobots}
              alEnfocar={setCampo}
              alCambiar={setCampos}
            />

            <div className="divider">
              <span>¿Ya tenés cuenta?</span>
            </div>
            <p style={{ fontSize: 13 }}>
              <Link href="/login" className="register-link">
                Iniciá sesión aquí
              </Link>
            </p>
          </div>
          {campos && (
            <VistaPrevia
              rol={rol}
              campos={campos}
              className={estilos.ladoVista}
            />
          )}
        </div>
      )}
    </div>
  );
}
