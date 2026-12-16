"use client";
// Kan al costado del formulario del registro: su globito cuenta para qué sirve
// el campo que se está llenando. No es aria-live: el lector de pantalla ya lee la etiqueta del campo
// y repetirlo en cada cambio de foco sería ruido; el consejo es una ayuda visual extra.
import KanGlobo from "@/componentes/sitio/KanGlobo";
import type { Rol } from "./FormularioRegistro";

const CONSEJOS: Record<string, string | Record<Rol, string>> = {
  nombreNegocio: "Poné el nombre con el que te conocen: el de tu taller o tu negocio.",
  correo: "A este correo te llegan los avisos de tus pedidos y tratos.",
  telefono: "Tu WhatsApp sirve para coordinar el pago y la entrega cuando cerrás un trato.",
  deptoId: {
    Proveedor: "Con tu departamento, los talleres ven a cuántos kilómetros estás.",
    Emprendedor: "Con tu departamento te mostramos a cuántos kilómetros está cada proveedor.",
  },
  numeroRuc: "El RUC es opcional, pero ayuda a que los talleres confíen en vos.",
  nombreComercial: "Si tu negocio tiene otro nombre en el rótulo, ponelo aquí.",
  tipoMateriaPrimaPrincipal: "Contá qué vendés más, para que los talleres sepan qué esperar.",
  descripcionEmpresa: "Dos o tres líneas bastan: qué vendés, desde cuándo y si hacés entregas.",
  nombreMarca: "El nombre de tu marca de calzado o marroquinería, si tenés una.",
  especialidadCalzado: "Contá qué hacés: botas, sandalias, carteras… Así te ofrecen lo justo.",
  capacidadProduccionMensual: "Un número aproximado de pares al mes basta.",
  password: "Al menos 8 caracteres. Mezclá letras y números para que sea más segura.",
  confirmPassword: "Escribila igual otra vez, para estar seguros.",
  acepta: "Los términos y la política de privacidad se abren en otra pestaña: leelos con calma.",
};

export default function ConsejosKan({ campo, rol, className = "" }: { campo: string; rol: Rol; className?: string }) {
  const consejo = CONSEJOS[campo];
  const texto = !consejo ? "Tocá un campo y te cuento para qué sirve." : typeof consejo === "string" ? consejo : consejo[rol];
  return (
    <KanGlobo pose={campo === "password" || campo === "confirmPassword" ? "dudando" : "respondiendo"} className={className}>
      {texto}
    </KanGlobo>
  );
}
