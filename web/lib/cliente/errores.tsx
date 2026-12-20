// ==========================================================================
// ERRORES JUNTO A SU CAMPO. Cada clave es el id del campo en la página; "general" es
// para lo que no depende de uno solo (contraseña incorrecta, sin conexión).
//
//   const { errores, mostrar, limpiar, atributos } = useErrores();
//   if (mostrar({ correo: !valido && "Escribe un correo válido." })) return;   // enfoca el primero
//   <input id="correo" {...atributos("correo")} onChange={... limpiar("correo")} />
//   <ErrorCampo id="correo" errores={errores} />
//
// El formulario lleva noValidate: si no, el navegador muestra sus propios globos.
// ==========================================================================
"use client";
import { useState } from "react";
import { flushSync } from "react-dom";

export type Errores = Record<string, string>;

export function useErrores() {
  const [errores, setErrores] = useState<Errores>({});
  return {
    errores,
    // Cambia todos los errores y lleva el foco al primer campo. true si hay alguno
    mostrar(nuevos: Record<string, string | false | null | undefined>): boolean {
      const lista = Object.entries(nuevos).filter((e): e is [string, string] => !!e[1]);
      // Se pinta antes de mover el foco: así el lector de pantalla lee el campo con su error
      flushSync(() => setErrores(Object.fromEntries(lista)));
      const primero = lista.find(([id]) => id !== "general");
      if (primero) document.getElementById(primero[0])?.focus();
      return lista.length > 0;
    },
    // Al corregir un campo se va su error, y también el general
    limpiar(id: string) {
      setErrores((e) => {
        if (!e[id] && !e.general) return e;
        const resto = { ...e };
        delete resto[id];
        delete resto.general;
        return resto;
      });
    },
    atributos: (id: string) => (errores[id] ? { "aria-invalid": true, "aria-describedby": `${id}-error` } : {}),
  };
}

export function ErrorCampo({ id, errores }: { id: string; errores: Errores }) {
  if (!errores[id]) return null;
  return (
    <p id={`${id}-error`} className={`error-campo${id === "general" ? " general" : ""}`} role={id === "general" ? "alert" : undefined}>
      <i className="ti ti-alert-circle" aria-hidden="true" /> {errores[id]}
    </p>
  );
}
