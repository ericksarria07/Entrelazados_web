// /terminos. Base: Ley 842 de protección de consumidores (arts. 33 a 37 y 77 a 82) y su reglamento
// (arts. 40 a 42). Al cambiar el texto, cambia VERSION_LEGAL (lib/legal.ts).
import type { Metadata } from "next";
import Link from "next/link";
import { CorreoContacto, DatosResponsable } from "../Responsable";

export const metadata: Metadata = {
  title: "Términos y condiciones",
  description: "Las reglas para comprar, vender y subastar materiales en EntreLazados.",
};

export default function PaginaTerminos() {
  return (
    <>
      <h1>Términos y condiciones</h1>
      <p>Estas son las reglas para usar EntreLazados. Al crear una cuenta las aceptas, así que léelas antes.</p>

      <h2>1. Quién responde por el sitio</h2>
      <DatosResponsable />

      <h2>2. Qué es EntreLazados</h2>
      <p>
        Es un sitio donde proveedores de materia prima y emprendedores del calzado de Nicaragua se encuentran, conversan y acuerdan tratos. Quien vende es
        cada proveedor. EntreLazados no es dueño de los materiales, no cobra ni guarda el dinero de los tratos y no hace las entregas.
      </p>
      <p>Hoy crear una cuenta, publicar y comprar en el sitio no tiene costo.</p>

      <h2>3. Tu cuenta</h2>
      <ul>
        <li>Necesitas tener capacidad legal para hacer contratos.</li>
        <li>Los datos que des deben ser verdaderos y estar al día.</li>
        <li>Cuida tu contraseña y no la compartas. Si crees que alguien entró a tu cuenta, cámbiala y escríbenos.</li>
        <li>Puedes eliminar tu cuenta cuando quieras desde Mi Perfil, si no tienes tratos ni subastas a medias.</li>
      </ul>

      <h2>4. Si vendes</h2>
      <ul>
        <li>Publica solo materiales que tengas y puedas vender legalmente.</li>
        <li>Describe el material de forma clara, completa y verdadera, con fotos que le correspondan.</li>
        <li>Si indicas la cantidad disponible, mantenla al día. Cuando ya no tengas, márcala como agotada para no recibir solicitudes que no puedas cumplir.</li>
        <li>El precio va en córdobas y con los impuestos incluidos. Antes de cerrar el trato, informa el costo del envío y la fecha de entrega.</li>
        <li>Identifícate ante quien te compra y dile dónde puede reclamarte.</li>
        <li>Cumple las garantías que ofrezcas y las que exija la ley, y entrega la factura que corresponda.</li>
      </ul>

      <h2>5. Compras directas</h2>
      <p>
        Cuando pides un material, envías una solicitud con la cantidad y el precio publicado. Si el proveedor indicó cuánto tiene, no puedes pedir más de
        eso, y una publicación agotada no recibe solicitudes. El trato queda acordado cuando el proveedor la acepta; entonces esa cantidad se descuenta de lo
        disponible y vuelve si el trato se cancela. Antes de eso, puedes retirarla y el proveedor puede rechazarla. El pago y la entrega los acuerdan entre
        ustedes.
      </p>

      <h2>6. Subastas</h2>
      <ul>
        <li>Cada puja debe superar el precio actual. Puja solo si de verdad quieres comprar: las pujas no se retiran.</li>
        <li>Al cerrar la subasta gana la puja más alta y se abre un trato entre las dos personas.</li>
        <li>Nadie puede pujar en sus propias subastas ni usar otra cuenta para subir el precio.</li>
        <li>Si se cancela una subasta con pujas, avisamos a quienes pujaron y no tienen nada que pagar.</li>
      </ul>

      <h2>7. Devoluciones y reclamos</h2>
      <p>
        Si la ley te protege como consumidor y compraste a distancia, puedes arrepentirte de la compra dentro de los <strong>5 días hábiles</strong>{" "}
        después de recibir el material, cuando no sea como te lo ofrecieron o tenga algún defecto. Puedes hacerlo con un aviso por escrito al proveedor o devolviéndole
        el material (Ley 842, art. 81, y su reglamento, arts. 41 y 42).
      </p>
      <p>
        Reclama primero al proveedor; el chat guarda lo que acordaron y en tu dashboard está el comprobante del trato. Ese comprobante no es una factura.
        También puedes acudir a la Dirección General de Protección de los Derechos de las Personas Consumidoras y Usuarias (DIPRODEC).
      </p>

      <h2>8. Calificaciones, mensajes y fotos</h2>
      <p>
        Al completar un trato, cada parte puede calificar a la otra. Cuenta lo que pasó de verdad y con respeto. Las calificaciones se ven en el perfil público.
      </p>
      <p>
        Por el chat puedes mandar fotos de materiales, muestras o pedidos. Manda solo fotos que tengas derecho a compartir: nada de fotos de otras personas
        sin su permiso ni de contenido sexual, violento o que humille a alguien. La foto de perfil debe ser tuya, de tu logo o de tu negocio.
      </p>

      <h2>9. Lo que no se permite</h2>
      <ul>
        <li>Engañar, hacerse pasar por otra persona o publicar materiales falsos, robados o prohibidos.</li>
        <li>Insultar, amenazar, acosar o mandar publicidad que nadie pidió.</li>
        <li>Usar los datos de otras personas para algo distinto al trato que tienen contigo.</li>
        <li>Intentar dañar el sitio, entrar en cuentas ajenas o copiar sus datos en masa.</li>
      </ul>
      <p>
        Si ves algo así, denúncialo con el botón «Denunciar» de la publicación, del perfil o de la conversación: lo revisa quien administra el sitio y la otra
        persona no sabe que fuiste tú. También puedes bloquear a alguien desde su perfil o el chat: no podrán escribirse, pedirse compras nuevas ni pujar en
        sus subastas. Los tratos que ya tengan abiertos siguen y se completan o cancelan en tu dashboard.
      </p>
      <p>
        Podemos quitar publicaciones y suspender cuentas que incumplan estas reglas. Si crees que nos equivocamos, escríbenos a <CorreoContacto /> y lo
        revisamos.
      </p>

      <h2>10. Kan y las ayudas con inteligencia artificial</h2>
      <p>
        Kan, la sugerencia de precio y la descripción automática pueden equivocarse. Revisa lo que proponen antes de usarlo: no son asesoría legal ni
        financiera.
      </p>

      <h2>11. Lo que publicas</h2>
      <p>
        Tus textos y fotos siguen siendo tuyos. Nos permites mostrarlos en el sitio mientras estén publicados, también en la página de cada publicación que
        cualquiera puede abrir y compartir. Publica solo lo que tengas derecho a usar.
      </p>

      <h2>12. De qué responde cada quien</h2>
      <p>
        El proveedor responde por lo que vende y por lo que ofreció. EntreLazados responde por el funcionamiento del sitio y por el cuidado de tus datos. El
        sitio puede fallar o detenerse por mantenimiento. Nada de lo escrito aquí te quita derechos que te da la ley ni nos libera de responsabilidades que
        la ley nos da.
      </p>

      <h2>13. Cambios</h2>
      <p>
        Si cambiamos estos términos, te avisaremos antes y te pediremos aceptar la versión nueva: no tomamos tu silencio como aceptación. Los tratos que ya
        tengas siguen con las reglas de cuando los hiciste.
      </p>

      <h2>14. Ley que se aplica</h2>
      <p>
        Se aplican las leyes de Nicaragua. Cómo usamos tus datos está en la <Link href="/privacidad">política de privacidad</Link>.
      </p>
    </>
  );
}
