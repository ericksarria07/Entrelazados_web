// Preguntas frecuentes de /ayuda. Cuentan lo que el sitio ya hace (ver README, «Funcionalidades»):
// si cambia una función, se cambia aquí también. En voseo, como el resto del sitio.
export type Pregunta = { p: string; r: string[] };
export type Grupo = { id: string; titulo: string; icono: string; preguntas: Pregunta[] };

export const GRUPOS: Grupo[] = [
  {
    id: "empezar",
    titulo: "Empezar",
    icono: "ti-flag",
    preguntas: [
      {
        p: "¿Qué es EntreLazados?",
        r: [
          "Un mercado en línea de Nicaragua para comprar y vender cuero, herrajes, suelas, hilos y pegamentos. Los proveedores publican sus materiales y los talleres de calzado y marroquinería comparan precios según la distancia, negocian por chat y cierran tratos.",
        ],
      },
      {
        p: "¿Cuesta algo usarlo?",
        r: ["Crear la cuenta, publicar y comprar es gratis. EntreLazados no cobra comisión ni guarda el dinero de los tratos: el pago y la entrega los acuerdan las dos partes."],
      },
      {
        p: "¿Me registro como proveedor o como emprendedor?",
        r: [
          "Elegí **Proveedor** si vendés materia prima (curtiembres, distribuidores, ferreterías de herrajes). Elegí **Emprendedor** si tenés un taller y comprás materiales.",
          "Con el perfil de proveedor publicás y abrís subastas; con el de emprendedor comprás, pujás y pedís cotizaciones.",
        ],
      },
      {
        p: "No me llegó el correo para confirmar la cuenta",
        r: [
          "Revisá las carpetas de Spam y Promociones. Si no está, en la pantalla para entrar podés pedir otro enlace. Cada enlace dura 24 horas.",
          "Si pasan 7 días sin confirmar, la cuenta se borra sola y podés registrarte otra vez con el mismo correo.",
        ],
      },
    ],
  },
  {
    id: "comprar",
    titulo: "Comprar",
    icono: "ti-shopping-bag",
    preguntas: [
      {
        p: "¿Cómo busco un material cerca de mi taller?",
        r: [
          "En el **Mercado** escribí lo que buscás o elegí una categoría, y mové el radio de cercanía. Para que la distancia sea exacta, marcá tu taller en el mapa de **Mi perfil**: los kilómetros se miden por carretera. Nadie más ve ese punto, y para medirle la distancia a otra persona se usa redondeado a 1 km.",
        ],
      },
      {
        p: "¿Cómo compro una publicación?",
        r: [
          "Tocá **Solicitar compra**, escribí la cantidad y enviala. Si la publicación tiene precio por cantidad, se aplica solo. También podés proponer otro precio por unidad.",
          "Cuando el proveedor la acepta, se abre el trato: coordinan el pago y la entrega por el chat y lo siguen desde tu dashboard.",
        ],
      },
      {
        p: "¿Cuánto material necesito para mi pedido?",
        r: [
          "Usá la **Calculadora de materiales** (/calculadora): elegí qué vas a fabricar y cuántos, o contáselo a Kan con tus palabras. Te dice cuánto cuero, forro, suelas, hilo, pegamento y herrajes necesitás, con un margen para el desperdicio, y te muestra publicaciones del mercado con su precio por cantidad.",
          "Te pide cuánto material usás por zapato (o por pieza en carteras, cinturones y demás). Viene lleno con un ejemplo aproximado: cambialo por lo de tu taller. Si iniciaste sesión, se guarda en tu cuenta y la próxima vez ya aparece lo tuyo.",
        ],
      },
      {
        p: "¿Cómo llevo el inventario de mi taller?",
        r: [
          "En tu **Dashboard**, en «Mi inventario», anotá cuánto tenés de cada material (cuero, forro, suelas, hilo, pegamento y herrajes) y, si querés, desde cuánto avisarte.",
          "Cuando un trato de compra queda completado, lo comprado se suma solo (si la unidad se puede convertir: pie², m², pares, docenas, metros, gramos, kilos o libras; las subastas no, porque no guardan cantidad). Cuando fabricás, tocá **Ya lo fabriqué** en la calculadora y se resta lo que usaste. Con el inventario, la calculadora te muestra solo lo que te falta comprar.",
        ],
      },
      {
        p: "¿Me avisan cuando se me acaba un material?",
        r: [
          "Sí. Si en «Mi inventario» ponés un mínimo, te avisamos cuando bajás de ahí. Y si comprás un material cada cierto tiempo (por ejemplo, suelas cada mes), te preguntamos «¿Te toca pedir suelas?» cuando ya pasó ese tiempo y no tenés un pedido abierto.",
          "El aviso llega a la campana y por correo, con el botón **Volver a pedir** la última publicación. No se repite antes de una semana. El correo lo podés apagar en **Mi perfil**.",
        ],
      },
      {
        p: "No encuentro lo que necesito",
        r: [
          "Abrí un **pedido de cotización** en la pestaña *Pedidos* del Mercado: decís qué material, cuánto y en cuántos días querés respuestas. Les avisamos a los proveedores de esa categoría, te mandan su precio y elegís el que más te conviene.",
          "También podés crear una **alerta de búsqueda** para que te avisemos cuando alguien publique lo que buscás.",
        ],
      },
      {
        p: "¿Cómo funciona la compra en grupo?",
        r: [
          "Si una publicación tiene precio por cantidad (por ejemplo, «desde 100 pie²: C$ 40») y vos necesitás menos, tocá **Comprar en grupo**: ponés tu cantidad (hasta el 70 % de la meta), el plazo (3 a 14 días) y a cuántos kilómetros pueden estar los talleres que se sumen. Les avisamos a los talleres cercanos y cada uno se suma con lo suyo en la pestaña *En grupo* del Mercado.",
          "Si entre todos llegan a la cantidad, a cada uno le sale su solicitud de compra con el precio rebajado; el proveedor las acepta y cada uno acuerda su pago y su entrega. Si al cerrar el plazo no llegan, no se compra nada. Nadie ve quiénes participan: solo cuántos son y cuánto llevan.",
        ],
      },
      {
        p: "¿Cómo funcionan las subastas?",
        r: [
          "Pujás por encima del precio actual. Si alguien puja en los últimos 5 minutos, el cierre se alarga 5 minutos más, así nadie gana pujando en el último segundo. Algunas subastas tienen un precio mínimo: si ninguna puja llega, cierran sin venta.",
          "Si ganás, se crea el trato con el proveedor y se abre el chat entre los dos.",
        ],
      },
    ],
  },
  {
    id: "vender",
    titulo: "Vender",
    icono: "ti-building-store",
    preguntas: [
      {
        p: "¿Cómo publico un material?",
        r: [
          "Desde el **Mercado** o tu **dashboard**, con título, precio, unidad, categoría y hasta 5 fotos. Si querés, el asistente de IA propone el título, la descripción y un precio a partir de una foto; vos revisás todo antes de publicar.",
        ],
      },
      {
        p: "¿Puedo dar precios por volumen?",
        r: ["Sí. Al publicar o editar, *Agregar precio por cantidad* pone hasta 3 precios del tipo «desde 50: C$ 400 c/u». Cada uno tiene que ser más barato que el anterior."],
      },
      {
        p: "¿Cómo abro una subasta?",
        r: [
          "Al publicar podés dejar marcada la casilla para abrir también una subasta de 7 días, o crear una desde el Mercado de 1 a 14 días, con precio mínimo opcional. Mientras no tenga pujas, podés cambiar la duración o cancelarla.",
        ],
      },
      {
        p: "Se me acabó el material",
        r: ["Indicá la cantidad disponible al publicar o tocá *Agotada* en tu publicación: deja de recibir solicitudes sin borrarla. Con *Volver a vender* la activás de nuevo."],
      },
    ],
  },
  {
    id: "tratos",
    titulo: "Pagos, entregas y tratos",
    icono: "ti-truck-delivery",
    preguntas: [
      {
        p: "¿Cómo se paga y cómo se entrega?",
        r: [
          "Lo acuerdan el comprador y el proveedor por el chat: efectivo, transferencia, retiro en el taller o envío. EntreLazados no cobra, no guarda el dinero y no hace las entregas.",
        ],
      },
      {
        p: "¿Cómo sigo un trato?",
        r: [
          "En tu dashboard, cada trato pasa de *Pendiente* a *En proceso* y a *Completado*, o se cancela. La otra parte recibe un aviso en el chat cada vez que cambia.",
          "Para completarlo confirman los dos. Si uno lo marca y el otro no responde en 7 días, se completa solo.",
        ],
      },
      {
        p: "¿Me dan un comprobante?",
        r: ["Cada trato aceptado tiene un **Comprobante** con folio, los datos de las dos partes y el monto, que podés guardar como PDF. No es una factura fiscal."],
      },
    ],
  },
  {
    id: "confianza",
    titulo: "Confianza y seguridad",
    icono: "ti-shield-check",
    preguntas: [
      {
        p: "¿Qué significa la insignia «Verificado»?",
        r: [
          "Que el proveedor mandó una foto de su cédula o RUC y una selfie con el documento, y la administración la revisó. Es opcional. Las fotos son privadas y se borran 30 días después de la revisión.",
        ],
      },
      {
        p: "¿Cómo funcionan las calificaciones?",
        r: ["Al completar un trato, cada parte califica a la otra una vez, de 1 a 5 estrellas y con un comentario opcional. El promedio se ve junto al proveedor en el Mercado y en su perfil público."],
      },
      {
        p: "Alguien me trató mal o publicó algo engañoso",
        r: [
          "Usá **Denunciar** en la publicación, en su perfil o en la conversación: la administración lo revisa. Con **Bloquear** esa persona ya no te puede escribir, pedirte compras ni pujar en tus subastas.",
        ],
      },
    ],
  },
  {
    id: "cuenta",
    titulo: "Tu cuenta",
    icono: "ti-user-circle",
    preguntas: [
      {
        p: "Olvidé mi contraseña",
        r: ["En la pantalla para entrar tocá *¿Olvidaste tu contraseña?*: te mandamos un enlace que dura 1 hora para crear una nueva."],
      },
      {
        p: "¿Cómo protejo más mi cuenta?",
        r: [
          "Activá la **verificación en dos pasos** en Mi perfil: además de la contraseña, te pide un código de una app de autenticación o de tu correo. Guardá los códigos de respaldo por si perdés el teléfono.",
        ],
      },
      {
        p: "Quiero mis datos o borrar mi cuenta",
        r: [
          "En Mi perfil podés **descargar** una copia de todo lo que guardamos de vos y **eliminar tu cuenta** con tu contraseña. No se puede eliminar mientras tengas tratos abiertos o una subasta con pujas.",
        ],
      },
    ],
  },
];
