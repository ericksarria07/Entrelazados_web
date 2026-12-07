"use client";
// Marcar mi ubicación en el mapa (al editar el perfil). Tres formas: tocar el mapa, usar la
// ubicación del aparato o, con el teclado, mover el mapa con las flechas y marcar el centro.
import "leaflet/dist/leaflet.css";
import type * as L from "leaflet";
import { useEffect, useRef, useState } from "react";
import { type Punto, leerPunto } from "@/lib/distancias-reglas";

const COLOR = "#7D381B";

export default function MapaUbicacion({
  punto,
  centro,
  cambiar,
}: {
  punto: Punto | null;
  // Cabecera del departamento elegido: ahí se abre el mapa si no hay punto
  centro: Punto;
  cambiar: (p: Punto | null) => void;
}) {
  const caja = useRef<HTMLDivElement>(null);
  const mapa = useRef<L.Map | null>(null);
  const leaflet = useRef<typeof L | null>(null);
  const marca = useRef<L.CircleMarker | null>(null);
  const [listo, setListo] = useState(false);
  const [aviso, setAviso] = useState("");
  const [buscando, setBuscando] = useState(false);

  function marcar(lat: number, lng: number, acercar = false) {
    const p = leerPunto({ lat, lng });
    if (!p) return setAviso("Ese punto está fuera de Nicaragua.");
    setAviso("Punto marcado. Guarda los cambios para usarlo.");
    cambiar(p);
    if (acercar) mapa.current?.setView([p.lat, p.lng], 15);
  }
  const alMarcar = useRef(marcar);
  useEffect(() => {
    alMarcar.current = marcar;
  });

  const inicio = useRef({ punto, centro });
  useEffect(() => {
    let cancelado = false;
    (async () => {
      const modulo = await import("leaflet");
      const Lf = (modulo.default ?? modulo) as typeof L;
      if (cancelado || !caja.current) return;
      leaflet.current = Lf;
      const { punto: p, centro: c } = inicio.current;
      // Sin zoom con la rueda: así la página se puede desplazar sobre el mapa
      mapa.current = Lf.map(caja.current, { scrollWheelZoom: false }).setView([(p ?? c).lat, (p ?? c).lng], p ? 15 : 12);
      Lf.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 18,
        attribution: "&copy; colaboradores de OpenStreetMap",
      }).addTo(mapa.current);
      mapa.current.on("click", (e: L.LeafletMouseEvent) => alMarcar.current(e.latlng.lat, e.latlng.lng));
      setListo(true);
    })();
    return () => {
      cancelado = true;
      mapa.current?.remove();
      mapa.current = null;
      marca.current = null;
    };
  }, []);

  // El círculo sigue al punto
  useEffect(() => {
    if (!listo || !leaflet.current || !mapa.current) return;
    marca.current?.remove();
    marca.current = punto
      ? leaflet.current
          .circleMarker([punto.lat, punto.lng], { radius: 10, color: "#fff", weight: 3, fillColor: COLOR, fillOpacity: 1 })
          .addTo(mapa.current)
      : null;
  }, [listo, punto]);

  // Sin punto, el mapa va al departamento que se elija
  useEffect(() => {
    if (listo && !punto) mapa.current?.setView([centro.lat, centro.lng], 12);
    // Solo al cambiar de departamento, no al quitar el punto
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [listo, centro.lat, centro.lng]);

  function usarMiUbicacion() {
    if (!navigator.geolocation) return setAviso("Este navegador no puede dar tu ubicación. Toca el mapa.");
    setBuscando(true);
    setAviso("Buscando tu ubicación…");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setBuscando(false);
        marcar(pos.coords.latitude, pos.coords.longitude, true);
      },
      () => {
        setBuscando(false);
        setAviso("No se pudo obtener tu ubicación. Revisa el permiso del navegador o toca el mapa.");
      },
      { enableHighAccuracy: true, timeout: 15000 }
    );
  }

  return (
    <div className="campo-perfil campo-ancho" role="group" aria-labelledby="ubicacion-titulo" aria-describedby="ubicacion-nota">
      <span className="info-label" id="ubicacion-titulo">
        <i className="ti ti-map-pin-check" aria-hidden="true" /> Ubicación del negocio (opcional)
      </span>
      <small className="nota-campo" id="ubicacion-nota">
        Toca el mapa donde está tu negocio para calcular los kilómetros por carretera. Nadie más ve el punto: las demás personas
        solo ven la distancia. Para calcularla enviamos las coordenadas, sin tu nombre, a openrouteservice. Sin punto usamos la
        cabecera de tu departamento.
      </small>
      <div className="ubicacion-botones">
        <button type="button" className="btn-perfil btn-secundario" id="btn-mi-ubicacion" onClick={usarMiUbicacion} disabled={buscando}>
          <i className="ti ti-current-location" aria-hidden="true" /> Usar mi ubicación actual
        </button>
        <button
          type="button"
          className="btn-perfil btn-secundario"
          id="btn-marcar-centro"
          disabled={!listo}
          onClick={() => {
            const c = mapa.current?.getCenter();
            if (c) marcar(c.lat, c.lng);
          }}
        >
          <i className="ti ti-focus-centered" aria-hidden="true" /> Marcar el centro del mapa
        </button>
        {punto && (
          <button
            type="button"
            className="btn-perfil btn-secundario"
            id="btn-quitar-ubicacion"
            onClick={() => {
              cambiar(null);
              setAviso("Punto quitado. Guarda los cambios.");
            }}
          >
            <i className="ti ti-map-pin-off" aria-hidden="true" /> Quitar el punto
          </button>
        )}
      </div>
      <div ref={caja} id="mapa-ubicacion" className="mapa-ubicacion" role="region" aria-label="Mapa para marcar tu ubicación" />
      <small className="nota-campo" role="status" id="ubicacion-aviso">
        {aviso || (punto ? "Tienes un punto marcado." : "Todavía no has marcado un punto.")}
      </small>
    </div>
  );
}
