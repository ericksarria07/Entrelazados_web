// Reduce una foto en el navegador antes de subirla. Con "cuadrada" recorta el centro (fotos de
// perfil). WebP si el navegador lo genera; si no (Safari antiguo), JPG.
export function reducirFoto(archivo: File, ladoMaximo: number, cuadrada = false): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(archivo);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      const { naturalWidth: an, naturalHeight: al } = img;
      const lado = Math.min(an, al);
      const [sx, sy, sw, sh] = cuadrada ? [(an - lado) / 2, (al - lado) / 2, lado, lado] : [0, 0, an, al];
      const escala = Math.min(1, ladoMaximo / Math.max(sw, sh));
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(sw * escala);
      canvas.height = Math.round(sh * escala);
      canvas.getContext("2d")!.drawImage(img, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
      canvas.toBlob(
        (blob) => {
          if (blob && blob.type === "image/webp") return resolve(blob);
          canvas.toBlob((jpg) => (jpg ? resolve(jpg) : reject(new Error("No se pudo procesar la foto"))), "image/jpeg", 0.85);
        },
        "image/webp",
        0.82
      );
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("El archivo no es una imagen válida"));
    };
    img.src = url;
  });
}
