// /privacidad. Base: Ley 787 de protección de datos personales (arts. 6 a 19) y su reglamento.
// Describe lo que el código hace de verdad: si cambia qué se guarda o a quién se envía, cambia
// este texto y VERSION_LEGAL (lib/legal.ts). La sección de cookies (#cookies) es a la que lleva
// el aviso de componentes/AvisoCookies.tsx.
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
          <strong>Tu foto de perfil (opcional):</strong> la que subas en Mi Perfil. Se ve en tu perfil público, en tus publicaciones y en el chat.
        </li>
        <li id="verificacion">
          <strong>Tus documentos para la verificación (opcional, solo proveedores):</strong> una foto de tu cédula o RUC y una selfie sosteniéndola, si
          pides la insignia «Verificado». Sirven para comprobar que eres quien dices. No tienen una dirección pública: solo las ve la administración, y las
          borramos 30 días después de revisarlas. Queda guardado si te verificamos o, si no, el motivo.
        </li>
        <li>
          <strong>Tu punto en el mapa (opcional):</strong> sirve para calcular distancias. Las demás personas ven la distancia, nunca el punto. Si no lo marcas, usamos la
          cabecera de tu departamento.
        </li>
        <li>
          <strong>Lo que haces en el sitio:</strong> publicaciones y fotos, subastas, pujas, tratos, mensajes y las fotos que mandas por el chat,
          calificaciones, favoritos, alertas, los proveedores que sigues, pedidos de cotización y cotizaciones, compras en grupo, lo que tu taller usa de cada material en la calculadora y tu inventario de materiales, con sus movimientos (las compras completadas se suman solas; solo lo ves tú), cuándo te avisamos que te toca reponer un material (según tu inventario y cada cuánto lo compras) y avisos. Sirve para que el sitio funcione. Un proveedor ve cuántas personas lo
          siguen, no quiénes. Un pedido de cotización lo ven los proveedores (con tu nombre, tu departamento y la distancia); el precio que cotiza un proveedor solo lo ve quien pidió.
          En una compra en grupo, los demás talleres ven cuántos son y cuánto llevan, nunca quiénes participan; para saber si puedes sumarte usamos la distancia entre tu
          ubicación y la de quien la abrió. Si el grupo se logra, el proveedor recibe tu solicitud de compra como cualquier otra.
        </li>
        <li>
          <strong>Denuncias y bloqueos:</strong> a quién denuncias o bloqueas, el motivo, lo que nos cuentas y una copia de lo denunciado (la publicación, el
          perfil o los últimos 30 mensajes de la conversación). Sirven para moderar el sitio y hacer cumplir el bloqueo.
        </li>
        <li>
          <strong>Si suspendemos tu cuenta:</strong> el motivo, desde cuándo y hasta cuándo. Te lo mostramos al entrar y te llega por correo. Lo borramos
          cuando la cuenta vuelve a estar activa.
        </li>
        <li>
          <strong>Lo que hace la administración sobre tu cuenta:</strong> cuando un administrador cambia el estado de tu cuenta, corrige tu correo,
          revisa tu verificación, abre las fotos de tus documentos o retira una publicación tuya, queda registrado qué hizo, cuándo, quién lo hizo y desde
          qué dirección IP. Sirve para revisar que el acceso de administración se use bien.
        </li>
        <li>
          <strong>Datos técnicos:</strong> tu dirección IP, para frenar abusos, y datos de visitas y velocidad de las páginas, para mejorar el sitio.
        </li>
        <li>
          <strong>Tus preferencias de avisos:</strong> si quieres el correo por mensajes sin leer y cuándo te mandamos el último.
        </li>
        <li>
          <strong>La versión de estos textos que aceptaste y cuándo,</strong> como constancia.
        </li>
      </ul>

      <h2>3. Quién ve tus datos</h2>
      <ul>
        <li>
          <strong>Cualquier persona:</strong> tu perfil público (nombre, foto, departamento, descripción del negocio y calificaciones) y tus
          publicaciones, aunque no tenga cuenta. Cada publicación tiene su propia página que se puede compartir y que los buscadores, como Google, pueden
          mostrar. No se muestran tu correo, teléfono, RUC ni tu punto en el mapa.
        </li>
        <li>
          <strong>Con quien tienes un trato:</strong> el comprobante le muestra tu nombre, correo, teléfono, dirección y, si vendes, tu RUC. En una compra
          directa, solo después de que el proveedor la acepta.
        </li>
        <li>
          <strong>Con quien conversas:</strong> los mensajes y las fotos que le envías. Las fotos del chat no tienen una dirección pública: solo
          las ven ustedes dos.
        </li>
        <li>
          <strong>Quienes administran el sitio:</strong> los datos de las cuentas y los tratos, para dar soporte y moderar. No leen tus mensajes ni ven
          tus fotos del chat, salvo cuando alguien de la conversación la denuncia: entonces ven sus últimos 30 mensajes, con sus fotos, tuyos y de la otra
          persona. Ven también los documentos que mandes para la verificación, solo para revisarla. Lo que hacen sobre tu cuenta queda registrado.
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
          <strong>Vercel:</strong> aloja el sitio y las fotos (las del chat, en un almacenamiento privado), y mide las visitas sin cookies.
          Al crear una cuenta revisa señales técnicas de tu navegador para comprobar que no seas un robot.
        </li>
        <li>
          <strong>Neon:</strong> guarda la base de datos.
        </li>
        <li>
          <strong>GitHub:</strong> guarda las copias de seguridad, ya cifradas: no puede leerlas.
        </li>
        <li>
          <strong>Ably:</strong> entrega los avisos al instante.
        </li>
        <li>
          <strong>Google:</strong> envía los correos del sitio, como el aviso de mensajes sin leer, que no incluye lo que te escribieron. Su servicio Gemini recibe lo que le escribes a Kan y los textos y fotos que mandas a las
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
        Mientras tengas tu cuenta. Al eliminarla borramos tu nombre, correo, teléfono, ubicación, foto de perfil, datos del negocio, publicaciones, fotos (también las
        que mandaste por el chat y las de la verificación), favoritos, alertas, a quién sigues (o quiénes te siguen), tus pedidos de cotización y las cotizaciones que mandaste, lo que guardaste en la calculadora, tu inventario y tu participación en compras en grupo (las que abriste y siguen abiertas se cancelan y avisamos a los demás). Si no confirmas tu correo en 7 días, borramos la cuenta. Las fotos de la verificación las borramos antes: 30 días después de revisarlas. Los tratos, mensajes, calificaciones y pujas que también son de otras personas se conservan a nombre de «Cuenta eliminada», junto con el
        departamento y las fechas. El texto de tus mensajes y comentarios no cambia: si escribiste ahí un dato tuyo y quieres quitarlo, pídenoslo.
      </p>
      <p>
        Las denuncias se guardan hasta revisarlas, aunque alguna de las dos cuentas se elimine antes. Seis meses después de revisarlas borramos la copia de lo
        denunciado y lo que nos contaste; queda solo el registro de que hubo una denuncia y cómo se cerró. Los bloqueos duran hasta que los quites o
        elimines tu cuenta.
      </p>
      <p>
        El registro de lo que hace la administración se guarda 2 años, aunque elimines tu cuenta, para poder responder a un reclamo; después se borra.
      </p>
      <p>
        Todos los días hacemos una copia de seguridad de la base de datos y, una vez por semana, también de las fotos, por si hay que recuperar el sitio. Va cifrada, así que
        solo la puede abrir quien administra el sitio, y se borra sola: la diaria a los 30 días y la semanal a los 90. Por eso, lo que elimines puede seguir en esas copias hasta 90 días. Las fotos
        de tus documentos de verificación no se copian. Los registros técnicos de las empresas que nos ayudan también pueden tardar un tiempo en borrarse.
      </p>

      <h2 id="cookies">6. Cookies y lo que guarda tu navegador</h2>
      <p>No usamos cookies de publicidad ni de seguimiento, ni compartimos con nadie lo que haces en el sitio para mostrarte anuncios.</p>
      <ul>
        <li>
          <strong>Una cookie necesaria, «sesion»:</strong> mantiene tu sesión abierta después de entrar. Solo la lee el servidor del sitio y vence a
          las 8 horas o al cerrar sesión. Sin ella no se puede iniciar sesión.
        </li>
        <li>
          <strong>Lo que guarda tu navegador (almacenamiento local):</strong> si prefieres el modo claro u oscuro, que ya viste el aviso de cookies,
          tu nombre, rol y departamento para mostrar el menú más rápido, y la conversación con Kan mientras dura tu sesión. No sale de tu navegador
          salvo cuando tú lo envías. Al cerrar sesión se borra todo menos el modo de color y el aviso de cookies; para borrarlo todo, limpia los datos
          del navegador.
        </li>
        <li>
          <strong>Medición de visitas:</strong> Vercel cuenta las visitas y la velocidad de las páginas sin cookies y sin identificarte.
        </li>
        <li>
          <strong>Servicios de otras empresas:</strong> al ver el mapa, OpenStreetMap recibe tu dirección IP; no instala cookies.
        </li>
      </ul>

      <h2>7. Tus derechos</h2>
      <p>La Ley 787 te permite saber qué datos tuyos tenemos, corregirlos, pedir que los borremos y retirar tu permiso. Puedes hacerlo así:</p>
      <ul>
        <li>
          <strong>Ver y descargar:</strong> en <Link href="/perfil">Mi Perfil</Link>, «Descargar mis datos». Incluye lo que hizo la administración sobre tu cuenta y cuándo.
        </li>
        <li>
          <strong>Corregir:</strong> en Mi Perfil, «Editar perfil». Para cambiar el correo, escríbenos.
        </li>
        <li>
          <strong>Eliminar y retirar tu permiso:</strong> en Mi Perfil, «Eliminar mi cuenta». Tu foto de perfil la puedes quitar ahí mismo cuando
          quieras.
        </li>
        <li>
          <strong>Dejar de recibir el correo por mensajes sin leer:</strong> en Mi Perfil, «Tu cuenta y tus datos».
        </li>
        <li>
          <strong>Por correo:</strong> escribe a <CorreoContacto />. Respondemos las consultas sobre tus datos en 10 días hábiles y las correcciones o
          eliminaciones en 5 días hábiles. Es gratis.
        </li>
      </ul>

      <h2>8. Cómo los cuidamos</h2>
      <p>
        La conexión con el sitio va cifrada, las contraseñas se guardan cifradas, limitamos los intentos de entrar y solo tú puedes ver tu perfil completo,
        además de quienes administran el sitio. Ningún sistema es perfecto: si algo pone en riesgo tus datos, te avisaremos.
      </p>

      <h2>9. Cambios</h2>
      <p>
        Si cambiamos esta política, te avisaremos antes. Si el cambio da a tus datos un uso nuevo, te pediremos permiso otra vez. Las reglas para usar el sitio
        están en los <Link href="/terminos">términos y condiciones</Link>.
      </p>
    </>
  );
}
