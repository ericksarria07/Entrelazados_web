// Imports estáticos de las imágenes fijas de public/ (los usa ImagenFija.tsx). Los archivos
// siguen en public/: los correos (lib/correo.ts), el ícono y la imagen para compartir
// (app/opengraph-image.tsx) los leen por su ruta.
import logo from "@/public/logo.png";
import dudando from "@/public/randal-dudando.webp";
import durmiendo from "@/public/randal-durmiendo.webp";
import principal from "@/public/randal-principal.webp";
import saludando from "@/public/randal-saludando.webp";
import telefono from "@/public/randal-telefono.webp";
import volcan from "@/public/volcan.webp";

export const LOGO = logo;
export const VOLCAN = volcan;

// Poses de Kan (el asistente)
export const POSES_KAN = { saludando, telefono, dudando, respondiendo: principal, durmiendo };
export type PoseKan = keyof typeof POSES_KAN;
