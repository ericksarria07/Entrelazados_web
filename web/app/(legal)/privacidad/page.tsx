// /privacidad. Base: Ley 787 de protección de datos personales (arts. 6 a 19) y su reglamento.
// Describe lo que el código hace de verdad: si cambia qué se guarda o a quién se envía, cambia
// este texto y VERSION_LEGAL (lib/legal.ts). Las cookies quedaron para después.
import type { Metadata } from "next";
import Link from "next/link";
import { CorreoContacto, DatosResponsable } from "../Responsable";

export const metadata: Metadata = {
  title: "Política de privacidad",
  description: "Qué datos guarda EntreLazados, para qué los usa, quién los ve y cómo descargarlos o eliminarlos.",
};

export default function PaginaPrivacidad() {
  return (
    <>
      <h1>Política de privacidad</h1>
      <p>Aquí explicamos qué datos tuyos guardamos, para qué, quién los ve y cómo corregirlos, descargarlos o eliminarlos. No vendemos tus datos.</p>

      <h2>1. Quién es responsable de tus datos</h2>
      <DatosResponsable />

      <h2>2. Qué datos guardamos y para qué</h2>
      <ul>
        <li>
          <strong>Para crear tu cuenta (obligatorios):</strong> nombre o razón social, correo, WhatsApp, departamento, tipo de cuenta y contraseña. Sin ellos
          no podemos crearla. La contraseña se guarda cifrada: no podemos leerla.
        </li>
        <li>
          <strong>De tu negocio (opcionales):</strong> RUC, nombre comercial o marca, materia prima, especialidad, capacidad de producción y descripción. Sirven para
          que otras personas te conozcan. Puedes usar el sitio sin darlos.
        </li>
        <li>
          <strong>Tu punto en el mapa (opcional):</strong> sirve para calcular distancias. Las demás personas ven la distancia, nunca el punto. Si no lo marcas, usamos la
          cabecera de tu departamento.
        </li>
        <li>
          <strong>Lo que haces en el sitio:</strong> publicaciones y fotos, subastas, pujas, tratos, mensajes, calificaciones, favoritos, alertas y avisos. Sirve
          para que el sitio funcione.
        </li>
        <li>
          <strong>Denuncias y bloqueos:</strong> a quién denuncias o bloqueas, el motivo, lo que nos cuentas y una copia de lo denunciado (la publicación, el
          perfil o los últimos 30 mensajes de la conversación). Sirven para moderar el sitio y hacer cumplir el bloqueo.
        </li>
        <li>
          <strong>Datos técnicos:</strong> tu dirección IP, para frenar abusos, y datos de visitas y velocidad de las páginas, para mejorar el sitio.
        </li>
        <li>
          <strong>La versión de estos textos que aceptaste y cuándo,</strong> como constancia.
        </li>
      </ul>

      <h2>3. Quién ve tus datos</h2>
      <ul>
        <li>
          <strong>Cualquier persona:</strong> tu perfil público (nombre, departamento, descripción del negocio y calificaciones) y tus publicaciones. No
          muestra tu correo, teléfono, RUC ni tu punto en el mapa.
        </li>
        <li>
          <strong>Con quien tienes un trato:</strong> el comprobante le muestra tu nombre, correo, teléfono, dirección y, si vendes, tu RUC. En una compra
          directa, solo después de que el proveedor la acepta.
        </li>
        <li>
          <strong>Con quien conversas:</strong> los mensajes que le envías.
        </li>
        <li>
          <strong>Quienes administran el sitio:</strong> los datos de las cuentas y los tratos, para dar soporte y moderar. No leen tus mensajes, salvo
          cuando alguien de la conversación la denuncia: entonces ven sus últimos 30 mensajes, tuyos y de la otra persona.
        </li>
        <li>
          <strong>Nadie más sabe</strong> que denunciaste o bloqueaste a alguien: la otra persona no recibe aviso.
        </li>
        <li>
          <strong>Autoridades:</strong> solo si la ley nos obliga.
        </li>
      </ul>

      <h2>4. Empresas que nos ayudan</h2>
      <p>El sitio usa servicios de otras empresas, con servidores fuera de Nicaragua. Al aceptar esta política permites que reciban estos datos:</p>
      <ul>
        <li>
          <strong>Vercel:</strong> aloja el sitio y las fotos, y mide las visitas.
        </li>
        <li>
          <strong>Neon:</strong> guarda la base de datos.
        </li>
        <li>
          <strong>Ably:</strong> entrega los avisos al instante.
        </li>
        <li>
          <strong>Google:</strong> envía los correos del sitio. Su servicio Gemini recibe lo que le escribes a Kan y los textos y fotos que mandas a las
          ayudas para publicar. Google puede usar ese contenido para mejorar sus servicios: no escribas ahí datos privados. Usar esas ayudas es opcional.
        </li>
        <li>
          <strong>openrouteservice:</strong> recibe coordenadas, sin nombres, para calcular distancias por carretera.
        </li>
        <li>
          <strong>OpenStreetMap y Unsplash:</strong> el mapa y algunas fotos se cargan desde sus servidores, que reciben tu dirección IP.
        </li>
      </ul>

      <h2>5. Cuánto tiempo los guardamos</h2>
      <p>
        Mientras tengas tu cuenta. Al eliminarla borramos tu nombre, correo, teléfono, ubicación, datos del negocio, publicaciones, fotos, favoritos y
        alertas. Los tratos, mensajes, calificaciones y pujas que también son de otras personas se conservan a nombre de «Cuenta eliminada», junto con el
        departamento y las fechas. El texto de tus mensajes y comentarios no cambia: si escribiste ahí un dato tuyo y quieres quitarlo, pídenoslo.
      </p>
      <p>
        Las denuncias se guardan hasta revisarlas, aunque alguna de las dos cuentas se elimine antes. Seis meses después de revisarlas borramos la copia de lo
        denunciado y lo que nos contaste; queda solo el registro de que hubo una denuncia y cómo se cerró. Los bloqueos duran hasta que los quites o
        elimines tu cuenta.
      </p>
      <p>Las copias de seguridad y los registros técnicos de nuestros proveedores pueden tardar un tiempo más en borrarse.</p>

      <h2>6. Tus derechos</h2>
      <p>La Ley 787 te permite saber qué datos tuyos tenemos, corregirlos, pedir que los borremos y retirar tu permiso. Puedes hacerlo así:</p>
      <ul>
        <li>
          <strong>Ver y descargar:</strong> en <Link href="/perfil">Mi Perfil</Link>, «Descargar mis datos».
        </li>
        <li>
          <strong>Corregir:</strong> en Mi Perfil, «Editar perfil». Para cambiar el correo, escríbenos.
        </li>
        <li>
          <strong>Eliminar y retirar tu permiso:</strong> en Mi Perfil, «Eliminar mi cuenta».
        </li>
        <li>
          <strong>Por correo:</strong> escribe a <CorreoContacto />. Respondemos las consultas sobre tus datos en 10 días hábiles y las correcciones o
          eliminaciones en 5 días hábiles. Es gratis.
        </li>
      </ul>

      <h2>7. Cómo los cuidamos</h2>
      <p>
        La conexión con el sitio va cifrada, las contraseñas se guardan cifradas, limitamos los intentos de entrar y solo tú puedes ver tu perfil completo,
        además de quienes administran el sitio. Ningún sistema es perfecto: si algo pone en riesgo tus datos, te avisaremos.
      </p>

      <h2>8. Cambios</h2>
      <p>
        Si cambiamos esta política, te avisaremos antes. Si el cambio da a tus datos un uso nuevo, te pediremos permiso otra vez. Las reglas para usar el sitio
        están en los <Link href="/terminos">términos y condiciones</Link>.
      </p>
    </>
  );
}
