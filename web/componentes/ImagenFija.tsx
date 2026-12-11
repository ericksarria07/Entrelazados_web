"use client";
// Imágenes fijas del sitio (logo, poses de Kan, volcán) con next/image e import estático: el
// navegador baja una versión AVIF/WebP del tamaño en que se muestra en vez del archivo completo
// (las poses de Kan miden 960 px y se ven a 40–230 px; el logo, 330 px para mostrarse a 56–110).
// Como FotoOferta: si la versión optimizada falla (por ejemplo, el plan Hobby agotó sus
// transformaciones del mes y responde 402), se muestra el archivo original.
import Image, { type ImageProps, type StaticImageData } from "next/image";
import { useState } from "react";

export default function ImagenFija({ src, alt, ...resto }: Omit<ImageProps, "src"> & { src: StaticImageData }) {
  const [original, setOriginal] = useState(false);
  return <Image {...resto} src={src} alt={alt} unoptimized={original} onError={() => setOriginal(true)} />;
}
