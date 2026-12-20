// Carga un JSON de la API al montar el componente y cada vez que cambia la URL.
// Si la respuesta llega después de cambiar la URL (o de desmontar), se ignora.
//   const { datos, error, recargar } = useCargar<Pagina<Fila>>(`/api/admin/denuncias?pagina=${pagina}`);
// Con url null no se pide nada y se conservan los datos que ya había.
"use client";
import { useCallback, useEffect, useState } from "react";
import { api } from "./api";

export type Pagina<T> = { datos: T[]; total: number; pagina: number; paginas: number };

export function useCargar<T>(url: string | null) {
  const [datos, setDatos] = useState<T | null>(null);
  const [error, setError] = useState(false);
  const [version, setVersion] = useState(0);
  const recargar = useCallback(() => setVersion((v) => v + 1), []);

  useEffect(() => {
    if (url === null) return;
    let vivo = true;
    api(url)
      .then((r) => (r.ok ? (r.json() as Promise<T>) : Promise.reject(new Error("sin datos"))))
      .then((d) => {
        if (!vivo) return;
        setDatos(d);
        setError(false);
      })
      .catch(() => vivo && setError(true));
    return () => {
      vivo = false;
    };
  }, [url, version]);

  return { datos, error, recargar };
}
