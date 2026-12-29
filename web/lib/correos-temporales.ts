// Correos temporales: buzones públicos que duran minutos y sirven para crear cuentas sin dueño.
// Lista corta y a propósito: solo servicios conocidos que dan una dirección a cualquiera sin
// registrarse. Los servicios de alias (como SimpleLogin o «Ocultar mi correo» de Apple) NO van
// aquí: detrás hay una persona. Aparecen dominios nuevos seguido, así que es un freno, no una
// garantía. Regla pura, sin imports (pruebas/unidad/correos-temporales.test.ts).
const DOMINIOS = new Set([
  "10minutemail.com",
  "10minutemail.net",
  "20minutemail.com",
  "dispostable.com",
  "emailondeck.com",
  "fakeinbox.com",
  "getairmail.com",
  "getnada.com",
  "grr.la",
  "guerrillamail.biz",
  "guerrillamail.com",
  "guerrillamail.de",
  "guerrillamail.info",
  "guerrillamail.net",
  "guerrillamail.org",
  "guerrillamailblock.com",
  "mail-temp.com",
  "mailcatch.com",
  "maildrop.cc",
  "mailinator.com",
  "mailinator.net",
  "mailnesia.com",
  "mintemail.com",
  "moakt.com",
  "mohmal.com",
  "mytemp.email",
  "sharklasers.com",
  "spam4.me",
  "temp-mail.io",
  "temp-mail.org",
  "tempail.com",
  "tempmail.com",
  "tempmail.net",
  "tempmailo.com",
  "tempr.email",
  "throwawaymail.com",
  "trashmail.com",
  "yopmail.com",
  "yopmail.fr",
  "yopmail.net",
]);

// true si el dominio del correo está en la lista, o es un subdominio de uno que está
export function esCorreoTemporal(correo: string): boolean {
  const partes = correo.slice(correo.lastIndexOf("@") + 1).trim().toLowerCase().replace(/\.+$/, "").split(".");
  return partes.some((_, i) => DOMINIOS.has(partes.slice(i).join(".")));
}
