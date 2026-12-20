# 🧵 EntreLazados

**EntreLazados** es un mercado en línea de **insumos y materia prima para artesanos del cuero y el calzado en Nicaragua**. Conecta a **proveedores** de cuero, herrajes, suelas, pegamentos y otros materiales con **emprendedores** que fabrican calzado y artículos de cuero.

Los proveedores publican sus materiales, y cada publicación puede abrir una subasta. Los emprendedores comparan precios por cercanía, compran directo o pujan, y negocian por chat. **Kan**, el asistente virtual (con Google Gemini), orienta a los usuarios dentro de la plataforma.

> **Sitio en producción: https://entrelazados.ericksv.com** (Next.js en Vercel, base de datos en Neon). La versión anterior (Express + MySQL en una VM de Azure, `backend/`) ya no está en línea: la VM de la escuela venció. Sigue en el repositorio hasta cerrar la migración (ver [ROADMAP](ROADMAP.md), sección 12).

---

## Funcionalidades

### Proveedor
- Publica materiales con título, **descripción**, precio, unidad, categoría y **hasta 5 fotos**. Las fotos se reducen en el navegador antes de subirlas (una foto de celular de 5 MB queda en unos 400 KB).
- Al publicar puede abrir también una **subasta** de 7 días con el mismo precio base, que muestra sus fotos (la casilla viene marcada).
- **Solicitudes de compra**: las acepta o las rechaza desde el dashboard. Aceptar una no cancela la subasta de esa oferta: decide el proveedor.
- **Cantidad disponible y agotadas**: al publicar o editar puede indicar cuánto tiene (opcional). Baja al aceptar una solicitud y vuelve si ese trato se cancela; en 0 se ve «Agotado». El botón *Agotada* / *Volver a vender* de su tarjeta deja de recibir solicitudes nuevas sin borrar la publicación.
- **Precio por volumen**: al publicar o editar, *Agregar precio por cantidad* pone hasta 3 precios del tipo «desde 50: C$ 400 c/u». Cada uno debe ser más barato que el precio normal y que el de una cantidad menor (`web/lib/volumen-reglas.ts`, columna `ofertas.escalones_precio`). Se ven en la tarjeta, en la página de la publicación y en las respuestas de Kan.
- **Crear subastas** desde el Mercado: de una de sus publicaciones o de un lote nuevo, de 1 a 14 días, con un **precio mínimo** opcional: si ninguna puja llega, la subasta cierra **sin venta** (sin trato). Quienes pujan ven «Tiene precio mínimo» o «Precio mínimo alcanzado», nunca el monto.
- **Manejar sus subastas aparte de la publicación**: mientras no tengan pujas, *Editar subasta* cambia la duración (días desde que abrió, sin cerrar en menos de 1 hora) y el precio mínimo, y *Cancelar subasta* la cierra sin borrar la publicación. Con pujas ya no se cambia nada (`PATCH`/`DELETE /api/subastas/:id`, `web/lib/subastas-reglas.ts`).
- **Edita** sus publicaciones (título, precio, unidad, categoría y fotos): si tienen una subasta abierta, esta toma el título y la categoría nuevos.
- Elimina sus publicaciones: si su subasta sigue abierta y sin pujas, se **cancela** con ella. Si ya tiene pujas, hay que esperar a que cierre (el administrador sí puede retirarla y se avisa por el chat a quienes pujaron).
- Las **categorías** de los formularios y del buscador salen de la base de datos: una categoría nueva del administrador aparece sola.
- Su **dashboard muestra solo sus ventas**: lo vendido (tratos completados) y lo que está por cobrar (en proceso), las ventas completadas y la venta promedio, la gráfica mes a mes, lo que más vende (categorías y sus publicaciones más vendidas), sus mejores clientes y su actividad (ofertas, subastas, pujas recibidas, subastas vendidas y ventas directas). Ver [Dashboard según el perfil](#dashboard-según-el-perfil).
- **Verificación con documentos** (opcional, en *Mi perfil*): manda una foto de su cédula o RUC y una selfie sosteniéndola para pedir la insignia **Verificado**. Ve el estado (*Sin enviar*, *En revisión*, *Verificado* o *Rechazado* con el motivo) y, si se rechaza, puede mandar otra vez. Las fotos son privadas. Ver [Verificación con documentos](#verificación-con-documentos).
- **Asistente de IA al publicar** (Gemini): a partir de una foto del material (o del título) propone el título, la descripción, la categoría y la unidad. **Sugerir precio** compara con las publicaciones parecidas de la misma categoría y unidad y con las subastas cerradas: Gemini propone un precio dentro de ese rango y explica por qué; si Gemini no responde, sugiere la mediana. La IA solo propone: nada se guarda hasta que el proveedor publica.

### Emprendedor
- **Mercado** con búsqueda por palabras (cada palabra puede estar en el título, la descripción o la categoría, en cualquier orden y sin acentos; primero las que tienen más palabras en el título, `web/lib/busqueda-reglas.ts`), filtros por categoría y radio de cercanía (km), **páginas** de 10 ofertas y mapa interactivo. Cada oferta muestra al proveedor, su **calificación**, la insignia **Verificado** si un administrador lo verificó y la **distancia por carretera** desde quien mira (ver [Distancias por carretera](#distancias-por-carretera)).
- **Contactar Proveedor** abre directamente el chat con quien publicó.
- Su **dashboard muestra solo sus compras**: lo gastado (tratos completados) y lo que está en proceso, las compras completadas y el gasto promedio, la gráfica mes a mes, lo que más compra, a qué proveedores les compra más y su actividad. Ver [Dashboard según el perfil](#dashboard-según-el-perfil).
- **Solicitar compra**: escribe la cantidad, ve el total y envía la solicitud. Si la publicación tiene **precio por cantidad**, se aplica solo el que corresponde a lo que pide, y la ventana muestra qué precio se usó; el trato guarda ese precio por unidad. Si el proveedor indicó la **cantidad disponible**, no se puede pedir más de lo que queda, y una publicación **agotada** no recibe solicitudes. No se paga en el sitio: si el proveedor acepta, acuerdan el pago y la entrega por el chat. No se puede repetir una solicitud abierta ni comprar directo un material cuya subasta ya tiene pujas.
- **Volver a pedir**: en *Mis compras* del dashboard, una compra directa completada tiene *Volver a pedir*: abre el Mercado con la ventana de compra de esa publicación y la misma cantidad, con el precio de hoy. Si ya no se puede (borrada, agotada, proveedor suspendido, otra solicitud abierta o ya se vende en subasta), dice por qué (`volverAPedir` en `GET /api/tratos`).
- **Subastas**: puja por encima del precio actual. La validación es atómica: dos pujas simultáneas nunca dejan un precio menor. **Una puja en los últimos 5 minutos alarga el cierre** a 5 minutos después de ella (como mucho 12 veces), en el mismo `UPDATE`, y el contador de todas las páginas abiertas se actualiza solo: nadie gana pujando en el último segundo.
- **Mis compras** en el dashboard (subastas ganadas y compras directas), con un botón para coordinar la entrega por chat (de a 5, con *Anterior / Siguiente*).
- **Favoritos**: guarda publicaciones con el corazón y las ve en la pestaña *Favoritos y Alertas*. Si una publicación guardada **baja de precio**, llega una notificación.
- **Seguir a un proveedor**: botón *Seguir* en su perfil público y en la página de cada publicación suya. Cuando publica algo nuevo llega un aviso a la campana (y por correo, como mucho uno al día por proveedor); si esa publicación también cumple una alerta, llega un solo aviso. La lista *Proveedores que sigo* está en *Favoritos y Alertas*. Los bloqueos valen en los dos sentidos, y el proveedor solo ve cuántos lo siguen, no quiénes (`web/lib/seguimientos.ts`, `/api/seguimientos`).
- **Negociar el precio**: al pedir una compra directa, el comprador puede *Proponer otro precio por unidad* (menor que el de la publicación). En *Mis tratos* responde siempre quien no hizo la última propuesta: *Aceptar precio* (el trato queda en proceso con ese precio y el total recalculado), *Rechazar precio* (queda el de la publicación) o *Contraofertar*, hasta 3 propuestas en total. Cada respuesta avisa por el chat y la campana, y el comprobante dice si el precio se negoció (`web/lib/negociacion.ts`, `PUT /api/tratos/{id}/propuesta`).
- **Pedidos de cotización**: en la pestaña *Pedidos* del Mercado, un emprendedor pide un material que no encuentra (cantidad, unidad, precio máximo opcional y de 1 a 30 días para recibir precios). Les avisamos a los proveedores que publican en esa categoría (como mucho 50; por correo, uno al día), que lo ven con la distancia y mandan su precio por unidad; cada uno puede cambiarlo mientras el pedido siga abierto y no ve el de los demás. Quien pidió ve las cotizaciones de la más barata a la más cara, puede cancelar el pedido y *elige* una (también después de que venza el plazo). Si el proveedor cambió su precio desde que se mostró, avisa con el precio nuevo y no elige (`precioVisto`); si no, se crea el trato ya en proceso, con la cantidad y el precio cotizados, y se avisa al elegido y a los demás. Al vencer, la corrida de cada hora lo cierra y le avisa. En el dashboard las cotizaciones cuentan junto a las compras y ventas directas (`web/lib/cotizaciones.ts`, `/api/pedidos`).
- **Alertas de búsqueda**: "avísame cuando publiquen *cuero café* en *Cuero vacuno* por menos de C$500" (palabra clave, categoría y precio máximo; hasta 10). Cuando alguien publica algo que cumple, llega a la campana y por correo. El botón **Avísame de nuevas** crea la alerta con lo que está escrito en el buscador.
- **Perfil público** (`/perfil-publico?id=N`): el nombre de cada proveedor en el Mercado, en el mapa y en los tratos lleva a su página, con sus publicaciones, subastas activas, tratos completados, calificación (con cuántas de cada estrella) y reseñas. Se puede **compartir** y se ve sin iniciar sesión; nunca muestra correo, teléfono, dirección ni RUC. Desde *Mi perfil* cada uno ve el suyo.
- **Foto de perfil**: desde *Mi perfil* se pone, cambia o quita. El navegador la recorta cuadrada y la reduce a 512 px; el servidor revisa que sea JPG, PNG o WebP (máximo 5 MB, 10 cambios por hora con `LIMITE_FOTO_PERFIL`). Se ve en Mi perfil, en el perfil público (también al compartirlo), en la página de cada publicación y en el chat. Se guarda en Vercel Blob en la carpeta `perfiles/` (en disco, `/uploads/perfiles/`); al cambiarla, quitarla o eliminar la cuenta se borra el archivo.
- **Página de cada publicación** (`/publicacion/N`): el título de cada tarjeta del Mercado lleva a ella. Tiene sus fotos, precio, cantidad disponible, descripción y proveedor, y un botón *Compartir*. Se ve sin iniciar sesión, y al compartirla en WhatsApp sale el título, el precio y la primera foto. *Solicitar compra* abre el Mercado con la ventana de compra lista; sin sesión, *Inicia sesión para comprar* vuelve a la publicación después de entrar (`/login?volver=`). No muestra las de cuentas suspendidas.
- **Tu cuenta y tus datos** (en *Mi perfil*): **cambiar la contraseña** (pide la actual, cierra las sesiones de otros dispositivos y avisa por correo), **descargar** una copia de todo lo que el sitio guarda de ti y **eliminar tu cuenta** con tu contraseña. Ver [Cuenta y privacidad](#cuenta-y-privacidad).
- **Denunciar y bloquear**: el botón *Denunciar* de una publicación, un perfil público o una conversación avisa a los administradores (campana y correo) con un motivo y una copia de lo denunciado. *Bloquear* (en el chat o el perfil) impide escribirse, pedirse compras nuevas y pujar en las subastas de la otra persona; los tratos abiertos siguen. Ver [Denuncias y bloqueos](#denuncias-y-bloqueos).
- **Mapa de proveedores**: un círculo por departamento (crece con la cantidad de proveedores) con la lista de quién vende ahí, sus publicaciones y su calificación; respeta la categoría elegida en el buscador. *Ver publicaciones* filtra el Mercado por ese proveedor.

### Seguimiento de tratos
Cada subasta ganada y cada solicitud de compra es un trato que proveedor y comprador avanzan desde el dashboard:

`Pendiente` → `En proceso` (pago y entrega acordados) → `Completado`, o `Cancelado` (con motivo opcional) mientras no esté completado.

Cualquiera de los dos puede cambiarlo; la otra parte recibe un aviso automático en el chat y un correo. **Completar lo confirman los dos** (`lib/tratos.ts`, migración 0023): quien pulsa *Marcar completado* lo pide (el trato sigue en su estado, con «Esperando que <nombre> confirme») y la otra parte ve *Confirmar completado* y *Falta algo*. *Falta algo* pide qué falta (5 a 300 caracteres), lo deja en el chat y borra la petición (`POST /api/tratos/:id/falta-algo`). Si nadie responde en 7 días, la corrida de cada hora lo completa y avisa a los dos. Solo con el trato completado se puede calificar. Los tratos cancelados no cuentan en "subastas ganadas / vendidas".

En una **compra directa**, `Pendiente` es una solicitud: solo el proveedor la acepta y no se puede completar (ni calificar) sin aceptarla. Hasta entonces no cuenta como venta ni tiene comprobante, porque este trae los datos de contacto. El trato guarda la cantidad, la unidad y el precio acordados, aunque después se edite la publicación.

**Comprobante**: cada trato tiene un botón *Comprobante* (`/comprobante?trato=ID`) con folio (`EL-000042`), los datos de las dos partes, el lote, el precio base, las pujas, el monto en número y en letras y el estado (si se cancela queda "ANULADO"). Se guarda como **PDF** con la impresión del navegador. Aclara que no es una factura fiscal.

### Calificaciones
Al completar un trato, cada parte califica a la otra **una vez** (1 a 5 estrellas y un comentario opcional). El promedio aparece junto al proveedor en el Mercado y como "Mi calificación" en el dashboard.

### Administrador
- Métricas de la plataforma, lista de usuarios **con búsqueda y páginas**, suspender o reactivar cuentas, eliminar usuarios o publicaciones y crear categorías.
- **Suspender con motivo** (`lib/suspension.ts`): al elegir *Suspendido* en la lista de usuarios (o *Suspender cuenta* en una denuncia) se abre una ventana que pide el motivo (10 a 300 caracteres) y la duración: 1, 3, 7, 15, 30 o 90 días, o hasta reactivarla. La persona recibe un correo con el motivo; si intenta entrar, el login le responde «Tu cuenta está suspendida: <motivo>. La suspensión termina el <fecha>» (o «no tiene fecha de fin»). Si tenía la sesión abierta, la API le responde 403 con `suspendida: true` y la página la lleva al login con ese mensaje. La corrida de cada hora levanta las suspensiones temporales vencidas y le avisa por correo; una vencida deja entrar aunque la corrida todavía no haya pasado. Reactivar a mano también avisa. La lista de usuarios muestra el motivo y hasta cuándo, y al reactivar se borran el motivo y las fechas (columnas `motivo_suspension`, `suspendida_en` y `suspendida_hasta` de `usuarios`, migración 0021).
- **Correos con problemas**: el panel avisa de las cuentas con un correo inválido (p. ej. `erick@gmail`, que no pueden entrar) o sin confirmar, y permite **corregir el correo** o darlo por confirmado.
- Si retira una publicación o da de baja a un proveedor con subastas abiertas, quienes pujaron reciben un aviso en el chat (y por correo).
- **Bitácora de administración** (`lib/bitacora.ts`, sección *Bitácora* de `/admin`): cada acción de un administrador que cambia algo (estado, correo, insignia, dos pasos o eliminación de una cuenta; revisar verificaciones y denuncias; retirar publicaciones; crear categorías; resolver errores; cerrar subastas a mano) y cada vez que abre una foto de verificación queda en la tabla `bitacora_admin` (migración 0022): quién, cuándo, desde qué IP, sobre qué y sobre quién, con lo de antes y lo que quedó (`detalle`, sin contraseñas ni documentos). Se guarda **en la misma transacción** que la acción: si la acción falla no queda registro, y si el registro falla la acción se deshace (la foto no se muestra). El cierre manual de subastas se anota después, porque cierra en sus propias transacciones. La sección filtra por administrador, acción, usuario afectado y fechas (hora de Nicaragua), y descarga en Excel hasta 5000 filas (`GET /api/admin/bitacora`). La corrida de cada hora borra lo de hace más de 2 años. *Descargar mis datos* trae qué hizo la administración sobre la cuenta y cuándo, sin quién y sin las denuncias.
- **Verificaciones**: revisa los documentos que mandan los proveedores y los aprueba o los rechaza con un motivo (sección *Verificaciones* de `/admin`). La insignia también se puede seguir dando o quitando a mano desde la lista de usuarios.

### Cierre automático de subastas
Las subastas vencidas se cierran solas. En Vercel no hay un servidor encendido, así que el cierre es **perezoso** (al consultar subastas, tratos o el dashboard se cierran las vencidas) y además corre **cada hora** con Vercel Schedules (`web/vercel.json`; en el plan Hobby, dentro de los primeros 15 minutos de la hora), así que una subasta que nadie mira se cierra y avisa al ganador a más tardar ~1 h 15 min después de vencer; en la versión Express era un temporizador de cada minuto. Si hubo pujas, gana la más alta:
- la subasta pasa a `Finalizada` y el trato queda registrado en `TratosCerrados` (estado `Pendiente`). Si tenía precio mínimo y la puja más alta no llega, no hay trato: el proveedor y quienes pujaron reciben el aviso de que terminó sin venta, y en los reportes cuenta como «Sin venta»;
- se abre el chat entre proveedor y ganador con un mensaje automático;
- ambos reciben un correo (si el correo está configurado). Si no hubo pujas, el proveedor recibe un aviso.

### Tiempo real
Las páginas abiertas reciben los cambios al instante (con **Ably**; la versión Express usaba Socket.IO), sin recargar:
- en el **Mercado**, el precio y el número de pujas de cada subasta cambian solos cuando alguien puja (indicador "En vivo"), y la lista se actualiza cuando se crea, cancela o cierra una subasta;
- en el **Chat**, los mensajes nuevos aparecen enseguida (antes la página preguntaba cada 2 segundos; ahora eso queda solo de respaldo);
- el contador de mensajes sin leer del menú se actualiza al llegar cada mensaje.

### Notificaciones
Una **campana** en el menú de todas las páginas, con el número sin leer. Avisa cuando:
- **te superan en una puja** (también por correo),
- tu subasta recibe una puja nueva,
- **ganas** una subasta, o termina o se cancela una en la que pujaste,
- termina tu subasta (con o sin ganador),
- alguien **solicita comprar** una de tus ofertas,
- la otra parte cambia el estado de un trato o te **califica**,
- se publica algo que cumple una de tus **alertas de búsqueda** (también por correo),
- una publicación que guardaste en **favoritos baja de precio**.

Las nuevas aparecen al instante con un aviso flotante. Si ya tienes un aviso sin leer de la misma subasta, se actualiza en vez de repetirse (una "guerra de pujas" no llena la campana). Al hacer clic se marca como leída y lleva a la página correspondiente.

### Reportes
Página **Reportes** (`/reportes`) con gráficas y tablas del periodo elegido (3, 6 o 12 meses). Se abre desde el dashboard con **Ver reporte completo** (ya no está en la barra de secciones):
- el **proveedor** ve sus ventas, el **emprendedor** sus compras y el **administrador** toda la plataforma;
- ventas por mes, resultado de las subastas (con ganador, sin pujas, canceladas, en curso), **materiales más pedidos**, **precio promedio por categoría** mes a mes, lotes más disputados y el detalle de los tratos;
- se exporta a **Excel** (6 hojas) y a **PDF** (con la opción "Guardar como PDF" del navegador; funciona también en el celular).

### Para todos
- **Dashboard según el perfil** (ver abajo) con **exportación a Excel**, y **Consultar precios**: eliges un material y ves cuántas publicaciones disponibles hay y su precio mínimo, promedio y máximo por unidad, con un enlace al mercado ya filtrado.

#### Calculadora de materiales (`/calculadora`)
Un taller elige qué va a fabricar (botas, botines, zapato formal, sandalias, tenis de cuero, carteras, billeteras, cinturones o mochilas) y cuántos, o se lo cuenta a Kan con sus palabras («50 pares de botas y 20 carteras»). La página responde cuánto cuero, forro, suelas, plantillas, hilo, pegamento y herrajes necesita, con 3 publicaciones del mercado para cada material y el **costo estimado**.
- **Tabla fija** (`lib/calculadora-reglas.ts`): consumos aproximados por par o por pieza más un margen de desperdicio (15 % en cueros y forros, 10 % en hilo y pegamento, 5 % en herrajes), redondeado hacia arriba. Siempre da lo mismo y no depende de Gemini. La página pide cuánto usa el taller de cada material (en calzado, **por zapato**; la cuenta va por par) y trae el ejemplo de la tabla ya escrito. Con sesión se guarda en la cuenta (tabla `consumos_taller`, migración 0025, solo lo distinto del ejemplo; `GET`/`PUT /api/calculadora/consumos`).
- **Kan solo interpreta el texto** (`interpretarPedido` en `lib/asistente-ia.ts`, `POST /api/calculadora/interpretar`, con sesión y el límite del asistente de IA). Si Gemini no responde, queda el selector.
- **Publicaciones** (`lib/calculadora.ts`, `POST /api/calculadora`, pública): las disponibles de la categoría de cada material, con el **precio por cantidad** aplicado. Con sesión van primero las más cercanas; sin sesión, las más baratas. Se comparan pie², pares, piezas, metros y gramos, y se convierten docenas, m², kilos y libras. Una publicación con otra unidad («por carrete») sale sin subtotal.
- **Acciones:** *Solicitar compra* abre el Mercado con la ventana de compra y la cantidad calculada. *Pedí una cotización* abre el pedido ya lleno (`/mercado?pedir=1&titulo=…&cantidad=…&unidad=…#tab-pedidos`).
- Se llega desde el inicio y el Mercado del emprendedor, desde Kan y desde `/ayuda`. Está en el sitemap.

#### Inventario del taller (dashboard «Mi inventario»)
El emprendedor anota cuánto tiene de cada material de la calculadora (en su unidad: pie², pares, metros, gramos o piezas) y, si quiere, un **mínimo**. Tablas `inventario_taller` e `inventario_movimientos` (migración 0026); reglas en `lib/inventario-reglas.ts`, servidor en `lib/inventario.ts`.
- **Las compras se suman solas:** cuando un trato queda *Completado* (al confirmarlo o cuando se completa solo a los 7 días), `sumarCompra` busca la categoría de la publicación o del pedido de cotización, la pasa a un material y convierte la unidad (m², docenas, kilos, libras). Una sola vez por trato (índice único). No se suman las subastas (no guardan cantidad) ni las unidades que no se pueden convertir («por carrete»).
- **Lo fabricado se descuenta** desde la calculadora («Ya lo fabriqué»): la misma cuenta, con el desperdicio, sin bajar de 0.
- **La calculadora** muestra «Tenés X · te faltan Y» y busca en el mercado solo lo que falta (también *Solicitar compra* y *Pedí una cotización*).
- API: `GET /api/inventario`, `PUT /api/inventario/{material}` (`cantidad`, `minimo`) y `POST /api/inventario/fabricado`. Se incluye en *Mis datos* y se borra al eliminar la cuenta.

#### Recordatorio de reposición
La corrida de cada hora (`avisarReposicion`, `lib/reposicion.ts`) avisa al emprendedor «¿Te toca pedir suelas?»:
- **Mínimo:** su inventario de un material bajó del mínimo que fijó.
- **Costumbre:** con 2 compras completadas o más de un material en los últimos 12 meses, si ya pasó el intervalo promedio entre ellas (7 días como mínimo) desde la última y no tiene un trato abierto de eso.
El aviso va a la campana (tipo `Reposicion`) y por correo si no lo apagó en Mi perfil (`usuarios.avisos_reposicion_correo`, `PUT /api/cuenta/avisos` con `reposicionPorCorreo`). Lleva a *Volver a pedir* la última publicación si sigue disponible; si no, al Mercado con su categoría. Un aviso por material, no repetido antes de max(intervalo, 7 días): tabla `recordatorios_reposicion` (migración 0027), marcada antes de avisar para que dos corridas juntas no avisen dos veces. Reglas en `lib/reposicion-reglas.ts`.

#### Compra en grupo
Talleres cercanos juntan sus cantidades para llegar al **precio por cantidad** de una publicación (`lib/grupos.ts`, reglas en `lib/grupos-reglas.ts`, migración 0024).
- **Abrir:** en la tarjeta de una publicación con precio por cantidad, *Comprar en grupo* (o desde la calculadora, cuando la cantidad queda debajo de un escalón). Quien la abre elige el escalón (la meta y el precio), su propia cantidad (menor que la meta), el plazo (3 a 14 días) y el radio (10 a 100 km). Se avisa por la campana a los emprendedores dentro del radio, medido por carretera desde quien la abrió (como mucho 50).
- **Sumarse:** en la pestaña *En grupo* del Mercado, con una barra de avance que se actualiza sola (`grupos:cambio`). Solo dentro del radio. La suma no pasa de la cantidad disponible. Se puede cambiar la cantidad o salir; quien la abrió la cancela.
- **Lograda:** al llegar a la meta, en la misma transacción (`SELECT … FOR UPDATE` sobre el grupo: si dos completan a la vez, se logra una sola vez) se crea una **solicitud de compra por participante** (trato `Pendiente` de tipo `Oferta`, al precio de la meta, con `compra_grupo_id`) y un aviso en el chat. El proveedor recibe un resumen y las acepta en su dashboard como cualquier solicitud. Cada uno acuerda su pago y su entrega.
- **Sin compra:** si vence sin llegar, la corrida de cada hora la cierra *Vencida*. Si borran o agotan la publicación, o cambia el precio por cantidad al que apuntaba, se cancela. En todos los casos se avisa a los participantes.
- **Privacidad:** los participantes ven cuántos son y cuánto llevan, nunca quiénes. Al eliminar una cuenta se cancelan sus grupos abiertos (y los de sus publicaciones) y se borran sus participaciones. *Descargar mis datos* las incluye (`comprasEnGrupo`).
- La publicación muestra si tiene un grupo abierto, y el dashboard del emprendedor, *Mis compras en grupo*.
- `/privacidad` las menciona (qué ven los demás, la distancia que se usa y qué se borra al eliminar la cuenta); por eso `VERSION_LEGAL` pasó a `2026-12-17` y cada cuenta acepta otra vez al entrar.

#### Primeros pasos en /inicio
Una tarjeta de cuero arriba del inicio, «Dejá tu cuenta lista · 2 de 4», con una barra de avance y lo que falta según el perfil. **Proveedor:** foto de perfil, ubicación en el mapa, primera publicación y la insignia «Verificado» (mandar los documentos). **Emprendedor:** foto, ubicación, primer pedido de cotización y primera alerta de búsqueda. Cada paso se marca solo con lo que hay en la base (`lib/primeros-pasos.ts`, una consulta; reglas en `lib/primeros-pasos-reglas.ts`) y lleva a donde se hace: el enlace del mapa abre *Editar perfil* con el mapa a la vista (`/perfil?editar=ubicacion#ubicacion`). La tarjeta desaparece al completar los cuatro, y *Ocultar* la esconde en ese navegador (`localStorage`). El administrador no la ve; si la base falla, no sale.

#### Dashboard según el perfil
- **Proveedor y emprendedor ven solo sus datos** (`miResumen` en `GET /api/dashboard`, `web/lib/resumen-perfil.ts`): ni cuántos usuarios hay ni la actividad de los demás. Cuentan los tratos del periodo elegido (3, 6 o 12 meses, por su fecha de cierre). *Completado* son los tratos completados; *en proceso*, los que están en proceso y las subastas ganadas que aún no se acuerdan. No cuentan los cancelados ni las solicitudes de compra que el proveedor no ha aceptado. La categoría de cada trato sale de lo que lo originó: la oferta, la subasta o el pedido de cotización. Su Excel trae 4 hojas: *Resumen*, *Por mes*, *Categorías* y *Precios del mercado*.
- **Solo el administrador** ve el dashboard de toda la plataforma: 8 indicadores, gráficas (Chart.js), usuarios por departamento, precios de referencia por categoría, subastas en curso, pujas recientes con el nombre de quien pujó y un Excel de 6 hojas. Para un proveedor o un emprendedor, esos datos no salen del servidor.
- **Kan**, el asistente virtual con IA:
  - la respuesta aparece mientras se escribe (streaming), en el widget y en el chat;
  - la conversación sigue al cambiar de página (se guarda en el navegador hasta cerrar sesión o que venza la sesión);
  - recuerda los últimos 10 mensajes al contestar;
  - consulta el mercado real con **herramientas** (*tool calling*, `web/lib/kan-herramientas.ts`) en vez de recibir todo el inventario en el mensaje: `buscarOfertas` (por texto o categoría), `subastasActivas` (las que cierran antes primero), `misSubastas` (las del proveedor, o en las que pujó el emprendedor y si va ganando) y `preciosDeReferencia` (mínimo, mediana y máximo de una categoría). Solo leen; el usuario de "mis subastas" sale de la sesión. En los registros de Vercel queda qué herramientas usó cada respuesta (`Kan consultó: ...`).

  `POST /api/chat/ia` responde JSON por defecto y texto en trozos con `Accept: text/plain`.
- **Chat** directo entre proveedores y emprendedores, con **contador de mensajes no leídos** en el menú de todas las páginas y en cada contacto, y la marca "Visto" (solo se pone si la pestaña está a la vista). La lista muestra a las personas con quienes ya hablaste y un buscador por nombre encuentra a las demás; cada conversación abre con los últimos 50 mensajes y *Ver anteriores*. Máximo 20 mensajes por minuto (`LIMITE_CHAT`).
- **Fotos en el chat**: el botón de la foto junto al campo de escribir manda una foto (con el texto escrito, si hay). Son **privadas**: solo las ven las dos personas de la conversación y la administración al revisar una denuncia, siempre por `/api/chat/foto/ID`, que pide la sesión. Se guardan en un Blob store **privado** aparte (`BLOB_PRIVADO_READ_WRITE_TOKEN`); en tu máquina y en las pruebas, en disco y fuera de `/uploads`. Sin esa variable, en Vercel el botón no aparece. 30 fotos por hora (`LIMITE_FOTOS_CHAT`). Al eliminar la cuenta se borran las fotos que mandó (`web/lib/fotos-chat.ts`).
- **Correo por mensajes sin leer**: si un mensaje lleva más de 1 hora sin leer, la corrida de cada hora manda un correo con cuántos mensajes y de cuántas personas, sin el texto ni quién escribió. Como mucho uno al día, y solo por mensajes llegados después del último aviso; los de personas bloqueadas no cuentan. Se apaga en *Mi perfil* → *Tu cuenta y tus datos* (`web/lib/avisos-chat.ts`).
- **Confirmación del correo al registrarse**: enlace de 24 horas; sin confirmarlo no se puede entrar (se puede pedir otro enlace desde el login).
- **Recuperación de contraseña por correo**: enlace de un solo uso que vence en 1 hora.
- Diseño adaptado a celular.
- **Páginas de error en español:** una dirección que no existe muestra un aviso 404 con enlaces a la portada y al mercado, y un fallo inesperado muestra "Algo salió mal" con **Reintentar** (y el código del error para buscarlo en los registros de Vercel). Con el estilo del sitio y en modo oscuro (`app/not-found.tsx`, `app/error.tsx`, `app/global-error.tsx`).
- **Modo oscuro**: la primera vez sigue el modo del sistema; el botón redondo de abajo a la izquierda lo cambia y la elección se recuerda en el navegador (también al cerrar sesión). Al imprimir o guardar un PDF siempre se usa el modo claro.
- **Accesibilidad**:
  - foco visible al navegar con el teclado y enlace "Saltar al contenido";
  - etiquetas en los campos y en los botones que solo tienen un ícono;
  - ventanas con `role="dialog"`; el foco entra al abrirlas, `Tab` no se escapa y al cerrar vuelve al botón (`useFocoModal`);
  - pestañas con `role="tab"`, imágenes con texto alternativo y menos animaciones si el sistema lo pide;
  - contraste de colores WCAG AA en modo claro y oscuro, revisado con axe en cada push.

---

## Tecnologías

**Versión actual (`web/`, en producción)**

| Parte | Tecnología |
|---|---|
| App | **Next.js 16** (App Router, `cacheComponents` y prefetch parcial) con **React 19** y **TypeScript**, sobre **Node 26** |
| Páginas | Server Components para lo que se arma en el servidor (portada, perfiles) y componentes `"use client"` para lo interactivo; CSS Modules sobre el CSS de siempre; íconos Tabler |
| Librerías del navegador | Chart.js 4.4.1, ExcelJS 4.4.0 y Leaflet 1.9.4, de npm con versión fija y cargadas bajo demanda |
| API | Rutas `app/api/**/route.ts` con SQL a mano (`pg`); documentación en `/api/docs` (Swagger UI) |
| Base de datos | **Neon** (Postgres 18); esquema y migraciones con **Drizzle** (`db/esquema.ts`) |
| Sesión y seguridad | `jsonwebtoken` en una cookie `httpOnly`, `bcryptjs`, protección CSRF en `proxy.ts`, encabezados y CSP en `next.config.ts`, límites de intentos en Postgres (tabla `limites_uso`) |
| Tiempo real | **Ably** (`@ably/pubsub-device` en el navegador, `@ably/pubsub-server` en el servidor) |
| Fotos | **Vercel Blob** (en local, a disco) |
| Correo | `nodemailer` (Gmail con contraseña de aplicación u otro SMTP) |
| IA | Gemini con el **Vercel AI SDK** (`ai` + `@ai-sdk/google`): Kan responde en streaming (`streamText`) y consulta la base con herramientas (`tool` + Zod, hasta 4 pasos con `stopWhen`); el asistente de publicación y el precio sugerido piden un objeto validado con un esquema Zod (`generateText` + `Output.object`) |
| Pruebas | `node` para la API, **Playwright 1.57.0** para los E2E y el recorrido |
| Producción | **Vercel** (dominio en Cloudflare), rama de producción `migracion-nextjs`, CD con migraciones automáticas |

**Versión anterior (`backend/`, Express; se archiva al cerrar la migración)**

| Parte | Tecnología |
|---|---|
| Frontend | HTML, CSS y JavaScript sin frameworks; Chart.js, ExcelJS, Leaflet, Tabler Icons |
| Backend | Node.js 22 + Express 5 |
| Tiempo real | Socket.IO (en el mismo servidor y puerto) |
| Base de datos | MySQL 8 (`mysql2`) |
| Seguridad | `bcrypt` (contraseñas), `jsonwebtoken` (sesiones), `dotenv` (claves), `express-rate-limit` (límite de intentos) |
| Fotos | `multer` (recibir archivos); se guardan en disco, no en la base de datos |
| Correo | `nodemailer` (Gmail con contraseña de aplicación u otro SMTP) |
| IA | `@google/genai` (Gemini) |
| Producción | VM Ubuntu 24.04 en Azure, PM2 y MySQL en la misma máquina (ya vencida) |

---

## Estructura del proyecto

```text
Entrelazados_web/
├── README.md
├── ROADMAP.md                    # plan de migración a Next.js + Vercel + Neon
├── .github/
│   ├── workflows/pruebas.yml     # GitHub Actions: lint, tipos, build, pruebas de la API y E2E en cada push y PR
│   ├── workflows/humo.yml        # prueba de humo después de cada despliegue en Vercel
│   ├── workflows/limpiar-neon.yml # borra la rama preview/<rama> de Neon al cerrar su PR
│   ├── workflows/respaldo.yml    # respaldo semanal cifrado de la base y las fotos (ver «Respaldos»)
│   └── dependabot.yml            # actualizaciones semanales de las dependencias de web/
├── web/                          # la app actual: Next.js 16 en Vercel
│   ├── app/                      # rutas de Next.js
│   │   ├── layout.tsx            # layout raíz: letra, íconos, tema oscuro, "Saltar al contenido"
│   │   ├── (sitio)/              # páginas con la cabecera común (portada, perfil público)
│   │   │   └── (con-sesion)/     # inicio, perfil, admin, reportes, dashboard, chat, mercado (exigen sesión)
│   │   ├── (legal)/              # /terminos y /privacidad
│   │   ├── login/, unirse/, restablecer/, verificar/, comprobante/   # páginas de cuenta
│   │   ├── api/**/route.ts       # toda la API (la de Express ya está portada)
│   │   └── estilos/              # tema.css (modo oscuro), base.css y los .module.css compartidos
│   ├── componentes/sitio/        # cabecera, buscador, campana, Kan, tiempo real (ProveedorSitio)...
│   ├── lib/                      # lógica del servidor: sesion.ts, http.ts, db.ts, subastas.ts, tratos.ts, kan.ts...
│   ├── lib/cliente/              # ayudas del navegador: api.ts, sesion.ts, graficas.ts, excel.ts...
│   ├── proxy.ts                  # protección CSRF de /api/* y /registro
│   ├── instrumentation.ts        # guarda los errores de las páginas en errores_servidor (ver «Monitoreo»)
│   ├── next.config.ts            # encabezados de seguridad, CSP y redirecciones de las URLs .html
│   ├── db/esquema.ts             # las 18 tablas en Drizzle: fuente única del esquema
│   ├── db/migraciones/           # SQL generado por drizzle-kit (+ 0001_extras.sql escrito a mano)
│   ├── drizzle.config.ts         # drizzle-kit: conexión directa de Neon, snake_case
│   ├── scripts/                  # crear-admin.ts, probar-neon.ts, migrar-en-build.mjs, estilos-a-modulo.mjs, respaldar-fotos.mjs, restaurar-fotos.mjs
│   ├── pruebas/api/              # pruebas de integración de la API (npm run test:api), una sección por archivo
│   ├── pruebas/e2e/              # E2E con Playwright (npm run e2e)
│   ├── pruebas/recorrido/        # recorrido con capturas (npm run recorrido)
│   ├── docs/openapi.yaml         # especificación de la API (se ve en /api/docs)
│   ├── neon.ts                   # configuración de Neon (neon env pull escribe web/.env.local)
│   ├── vercel.json               # build con migraciones y el cron de cierre de subastas
│   └── public/                   # solo imágenes
└── backend/                      # versión anterior (Express + MySQL); se archiva al cerrar la migración
    ├── package.json              # dependencias y comandos: npm install, npm start, npm test
    ├── entrelazados-api/
    │   ├── index.js              # arranque: crea la base de datos, los servicios y la app, y escucha
    │   ├── app.js                # Express: middlewares, rutas, archivos estáticos y errores
    │   ├── config.js             # variables del .env, revisadas una sola vez
    │   ├── db.js                 # conexión a MySQL (async/await) y enTransaccion()
    │   ├── utilidades.js         # ErrorHttp, paginación, validaciones
    │   ├── middlewares/
    │   │   ├── autenticacion.js  # verificarToken, soloRoles, verificarAdmin (JWT)
    │   │   ├── limites.js        # límites de intentos (login, registro, Kan...)
    │   │   └── errores.js        # 404 de la API y manejador central de errores
    │   ├── docs/
    │   │   └── openapi.yaml      # especificación OpenAPI de las 54 rutas (se ve en /api/docs)
    │   ├── rutas/                # una por tema, cada una con sus URLs al principio
    │   │   ├── cuentas.js        # registro, login, recuperación y confirmación del correo
    │   │   ├── ofertas.js, subastas.js, chat.js, kan.js, tratos.js
    │   │   ├── usuarios.js       # perfil y reputación
    │   │   ├── publicas.js       # ping, categorías, estadísticas
    │   │   ├── dashboard.js
    │   │   ├── reportes.js       # ventas, compras y mercado (GET /api/reportes)
    │   │   ├── notificaciones.js # la campana: ver y marcar como leídas
    │   │   ├── favoritos.js      # favoritos y alertas de búsqueda
    │   │   ├── mapa.js           # proveedores por departamento (mapa del Mercado)
    │   │   ├── ia.js             # asistente de IA para publicar (descripción y precio)
    │   │   ├── admin.js          # panel de administrador
    │   │   └── documentacion.js  # Swagger UI en /api/docs
    │   ├── servicios/            # lógica que no depende de HTTP
    │   │   ├── correo.js         # envío de correos (recuperación, confirmación y avisos)
    │   │   ├── fotos.js          # recibir, validar, guardar y borrar fotos
    │   │   ├── ofertas.js        # validar, borrar publicaciones y crear su subasta
    │   │   ├── subastas.js       # cierre automático de subastas vencidas
    │   │   ├── tratos.js         # estados de los tratos y calificaciones
    │   │   ├── notificaciones.js # guardar avisos, empujarlos en tiempo real y por correo
    │   │   ├── tiempoReal.js     # Socket.IO: quién está conectado y a quién avisar
    │   │   ├── favoritos.js      # favoritos, alertas y sus avisos (nueva publicación, rebaja)
    │   │   ├── departamentos.js  # los 17 departamentos de Nicaragua con sus coordenadas
    │   │   ├── asistenteIA.js    # Gemini: describir una publicación y sugerir su precio
    │   │   └── kan.js            # respuestas fijas de Kan + Gemini
    │   ├── uploads/              # fotos subidas (NO se sube a git; va en los respaldos)
    │   ├── .env.example          # plantilla de variables de entorno
    │   ├── .env                  # claves reales (NO se sube a git)
    │   └── public/               # lo único que ve el navegador
    │       ├── preview.html      # portada pública (página de inicio)
    │       ├── login.html, unirse.html, restablecer.html, verificar.html
    │       ├── index.html        # inicio con sesión
    │       ├── mercado.html      # el Mercado: solo el HTML; sus estilos y su código están en:
    │       ├── mercado.css       #   estilos del Mercado (también los usa el perfil público)
    │       ├── mercado.js        #   núcleo: inicio, ofertas, subastas y pujas, pestañas, tiempo real
    │       ├── mercado-publicar.js  # fotos, publicar/editar, crear subasta y asistente de IA
    │       ├── mercado-favoritos.js # favoritos (paginados) y alertas de búsqueda
    │       ├── mercado-mapa.js   #   mapa de proveedores (Leaflet)
    │       ├── perfil-publico.html  # perfil que se comparte (?id=N), se ve sin sesión
    │       ├── chat.html, perfil.html
    │       ├── dashboard.html, reportes.html, admin.html
    │       ├── comprobante.html  # comprobante de un trato, para imprimir o guardar como PDF
    │       ├── tema.js, tema.css # modo oscuro y accesibilidad (todas las páginas)
    │       ├── panel.css         # estilos del dashboard y de los reportes
    │       ├── sesion.js         # token en cada /api, tiempo real, mensajes no leídos, esc(), cerrarSesion()
    │       ├── notificaciones.js # la campana del menú (se carga sola en las páginas con sesión)
    │       ├── kan.js, kan.css   # el asistente Kan (un solo componente para todas las páginas)
    │       ├── comun.css         # estilos que comparten las páginas internas (cabecera, menú)
    │       ├── categorias.js     # llena los <select> de categorías desde la API
    │       └── *.webp, logo.png  # imágenes
    ├── sql/
    │   ├── esquema_mysql.sql     # crea la base completa desde cero
    │   ├── migracion_v7.sql      # rol Administrador
    │   ├── migracion_v8.sql      # fotos en disco y cierre de subastas
    │   ├── migracion_v9.sql      # subastas ligadas a su publicación, estado Cancelada
    │   ├── migracion_v10.sql     # confirmar correo, calificaciones, mensajes no leídos
    │   ├── migracion_v12.sql     # notificaciones
    │   └── migracion_v13.sql     # favoritos, alertas de búsqueda y descripción de las publicaciones
    ├── scripts/
    │   ├── LEEME.md              # respaldos, correo y clave de Gemini en la VM
    │   ├── respaldo.sh           # respaldo de MySQL + fotos (rota a los 7 días)
    │   ├── restaurar.sh          # restaurar un respaldo
    │   ├── instalar_cron.sh      # programa el respaldo diario
    │   ├── configurar_correo.sh  # guarda EMAIL_USER / EMAIL_PASS / APP_URL y manda una prueba
    │   └── probar_gemini.js      # comprueba la clave de Gemini (Kan)
    └── pruebas/
        ├── LEEME.md              # cómo correr las pruebas
        ├── unidad/               # 78 pruebas unitarias (node:test, sin base de datos)
        ├── correr_pruebas.js     # npm run test:api: prepara la base de pruebas, levanta el servidor y corre todo
        ├── pruebas_api.js        # 402 pruebas de integración (incluye tiempo real con Socket.IO)
        ├── cargar_esquema.js
        └── datos_demo.js         # datos de ejemplo para el dashboard
```

### Cómo viaja una petición (versión Express)

Ejemplo: un emprendedor puja en una subasta (`POST /api/pujas`).

```
navegador ──► app.js ──► middlewares ──────────────► rutas/subastas.js ──► db.js ──► MySQL
              (JSON,     limites.api                  valida los datos,
               límites)  verificarToken (¿quién es?)   UPDATE + INSERT en
                         soloRoles('emprendedor')      una transacción
                                                            │
              middlewares/errores.js ◄── si algo falla ─────┘  (ErrorHttp → 4xx con su mensaje;
                                                                cualquier otro → 500 genérico)
```

- **Rutas** (`rutas/`): leen la petición, validan y responden. No saben de SMTP ni de archivos.
- **Servicios** (`servicios/`): la lógica que usan varias rutas o el cierre automático (correo, fotos, tratos, Kan...).
- **Dependencias inyectadas**: `index.js` crea la base de datos y los servicios y se los pasa a cada ruta al crearla; ninguna ruta usa variables globales. Así cada pieza se puede probar o cambiar por separado.
- **Errores centralizados**: las rutas lanzan `new ErrorHttp(404, 'mensaje')` y un único manejador responde. Express 5 atrapa solo los errores de las funciones `async`.
- **Transacciones** con `enTransaccion(db, async (conn) => { ... })`: o se guarda todo, o nada.

---

## Instalación local

Para correr la **versión actual** (`web/`, Next.js + Neon) mira [Correrla en tu máquina](#nextjs-en-vercel-web). Necesita Node 26 (`web/.nvmrc`) y una base de Neon; no usa MySQL.

Lo que sigue es la **versión anterior** (`backend/`, Express + MySQL).

### Requisitos
- [Node.js](https://nodejs.org) 20 o superior
- MySQL 8

### 1. Clonar e instalar dependencias

```bash
git clone https://github.com/ericksarria07/Entrelazados_web.git
cd Entrelazados_web/backend
npm install
```

### 2. Crear la base de datos

En MySQL (Workbench o consola), como root:

```sql
CREATE DATABASE entrelazadosdb CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER 'entrelazados_app'@'localhost' IDENTIFIED BY 'una_contraseña_segura';
GRANT ALL PRIVILEGES ON entrelazadosdb.* TO 'entrelazados_app'@'localhost';
```

Después carga las tablas y las 15 categorías de materiales (los departamentos se crean solos cuando alguien se registra):

```bash
mysql -u entrelazados_app -p entrelazadosdb < sql/esquema_mysql.sql
```

Si ya tienes una base de una versión anterior, en lugar del esquema completo aplica las migraciones que te falten, en orden: `sql/migracion_v7.sql`, `sql/migracion_v8.sql`, `sql/migracion_v9.sql`, `sql/migracion_v10.sql`, `sql/migracion_v12.sql` y `sql/migracion_v13.sql` (no hay v11).

### 3. Configurar el `.env`

Copia la plantilla y llena los valores:

```bash
cp entrelazados-api/.env.example entrelazados-api/.env
```

| Variable | Obligatoria | Para qué |
|---|---|---|
| `DB_HOST`, `DB_USER`, `DB_PASSWORD`, `DB_NAME` | Sí | Conexión a MySQL |
| `JWT_SECRET` | Sí | Firma las sesiones. Genera una con `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"` |
| `GEMINI_API_KEY` | No | Clave de Google AI Studio para Kan. Sin ella, Kan solo contesta sus preguntas frecuentes predefinidas. Se prueba con `node backend/scripts/probar_gemini.js` |
| `GEMINI_MODELO` | No | Modelo de Gemini (por defecto `gemini-3.8-flash`) |
| `EMAIL_USER`, `EMAIL_PASS` | No | Cuenta de Gmail y [contraseña de aplicación](https://myaccount.google.com/apppasswords) para enviar los correos de recuperación |
| `EMAIL_HOST`, `EMAIL_PORT` | No | Solo si usas otro servidor SMTP en lugar de Gmail |
| `APP_URL` | No | Dirección pública del sitio para los enlaces de los correos |
| `VERIFICAR_CORREO` | No | `1` exige confirmar el correo al registrarse, `0` no. Vacío: se exige solo si el correo está configurado |
| `LIMITE_LOGIN`, `LIMITE_LOGIN_CUENTA`, `LIMITE_CODIGO_DOS_PASOS`, `LIMITE_ENVIO_CODIGO`, `LIMITE_REGISTRO`, `LIMITE_KAN_MINUTO`… | No | Cambiar los límites de intentos (valores por defecto en `.env.example`) |
| `UPLOADS_DIR` | No | Carpeta de las fotos (por defecto `entrelazados-api/uploads`) |
| `TRUST_PROXY` | No | `1` solo si pones nginx delante, para que los límites vean la IP real |
| `CORS_ORIGENES` | No | Otros sitios que pueden usar la API. Vacío = solo el propio sitio |

Si falta una variable obligatoria, el servidor no arranca y dice cuál falta. Si no configuras el correo, el enlace de recuperación se escribe en el log del servidor.

> ⚠️ Nunca subas el `.env` a GitHub. Ya está en el `.gitignore`.

### 4. Arrancar

Desde `backend/`:

```bash
npm start
```

Abre http://localhost:3000.

Para crear el primer administrador, registra una cuenta normal y cambia su rol en MySQL:

```sql
UPDATE Usuarios SET TipoRol = 'Administrador' WHERE CorreoElectronico = 'tu_correo@ejemplo.com';
```

Para comprobar el envío de correos sin usar la página:

```bash
npm run probar:correo -- tu_correo@gmail.com
npm run probar:gemini          # comprueba la clave de Gemini (Kan)
```

---

## Pruebas

[![Pruebas](https://github.com/ericksarria07/Entrelazados_web/actions/workflows/pruebas.yml/badge.svg)](https://github.com/ericksarria07/Entrelazados_web/actions/workflows/pruebas.yml)

**Versión actual (`web/`)**, desde `web/`:

| | Qué cubre | Comando |
|---|---|---|
| **Lint y tipos** | ESLint y `tsc --noEmit` | `npm run lint` y `npm run tipos` |
| **Unitarias** (`pruebas/unidad/`) | La lógica pura de `lib/`, sin base de datos y en menos de 1 s (ver abajo) | `npm run test:unidad` |
| **API** (`pruebas/api/`) | Más de 450 comprobaciones de integración en 36 secciones, contra un Postgres de pruebas (ver [Pruebas de la API en Next.js](#pruebas-de-la-api-en-nextjs)) | `npm run build && npm run test:api` |
| **E2E** (`pruebas/e2e/`) | Los 5 flujos clave en un navegador de verdad (publicar, pujar, cerrar el trato, chatear y editar el perfil) y la accesibilidad de 12 páginas con axe | `npm run build && npm run e2e` |
| **Recorrido** (`pruebas/recorrido/`) | Todo el sitio con capturas, contra local o producción | `npm run recorrido` |

El CI de GitHub corre todo menos el recorrido en cada push y *pull request*, y la prueba de humo (`humo.yml`) revisa producción después de cada despliegue.

**Unitarias de `web/`** (`web/pruebas/unidad/*.test.ts`):
- **Cómo corren:** usan `node:test` y Node 26 corre el TypeScript directamente, sin herramientas extra.
- **Qué cubren:**
  - validar publicaciones y alertas;
  - la máquina de estados de los tratos;
  - las respuestas fijas y el historial de Kan;
  - departamentos, precios sugeridos, paginación y utilidades;
  - los enlaces viejos de las notificaciones;
  - el monto en letras del comprobante;
  - los periodos de los reportes.
- **Regla para la lógica pura:** va en módulos sin el alias `@/` ni imports de Next o de la base de datos, para que Node la pueda cargar sola. Por ejemplo `lib/alertas.ts`, `lib/tratos-estados.ts`, `lib/kan-respuestas.ts`, `lib/ofertas-reglas.ts` y `lib/lotes.ts`. Esos módulos se importan entre sí con rutas relativas `.ts`. Los módulos de siempre (`lib/favoritos.ts`, `lib/tratos.ts`, `lib/kan.ts`, `lib/ofertas.ts`, `lib/subastas.ts`) los re-exportan, así que el resto del código no cambia.

**Mensajes a la persona en `web/`:** no se usan `alert()`, `confirm()` ni `prompt()` (la regla `no-alert` de ESLint los rechaza). `lib/cliente/avisos.ts` tiene mensajes breves, confirmaciones y ventanas con texto o estrellas, y se puede llamar desde cualquier archivo del cliente. En los formularios, el error va junto a su campo con `lib/cliente/errores.tsx`.

**Versión anterior (`backend/`, Express).** Hay dos tipos de pruebas:

| | Cuántas | Qué necesitan | Comando (desde `backend/`) |
|---|---|---|---|
| **Unitarias** (`pruebas/unidad/`) | 78 | Nada: ni MySQL ni `.env`. Tardan ~1 s | `npm run test:unidad` |
| **De integración** (`pruebas/pruebas_api.js`) | 402 | La base MySQL de pruebas | `CLAVE_PRUEBAS=... npm run test:api` |

`npm test` corre las dos, una detrás de otra. `npm run test:cobertura` muestra qué porcentaje del código recorren las unitarias.

Las **unitarias** usan el corredor de pruebas que trae Node (`node:test`) y prueban piezas sueltas, cambiando la base de datos por un objeto falso:
- validaciones y utilidades (correos, paginación, publicaciones, comodines de búsqueda)
- la máquina de estados de los tratos y las respuestas fijas de Kan
- sesión y permisos: tokens falsos, vencidos o de cuentas suspendidas
- el manejador de errores, que no revela detalles de un error inesperado
- la aplicación Express completa sin MySQL: 404, 401, JSON mal escrito y que el `.env` no se pueda descargar
- que **cada ruta del código esté documentada** en `openapi.yaml` (y que no sobre ninguna)
- las notificaciones (agrupar avisos, correo una sola vez) y un servidor **Socket.IO** de verdad: quién puede conectarse y a quién le llega cada evento
- las alertas de búsqueda (sin importar tildes ni mayúsculas), los departamentos del mapa y los cálculos del asistente de precios

Las **de integración** recorren registro y confirmación del correo, login, ofertas (publicar, editar, paginar y filtrar), fotos, subastas (crear, cancelar y cerrar, con aviso a quienes pujaron), pujas, seguimiento y calificación de tratos, chat y mensajes no leídos, perfil, panel de administrador (incluida la corrección de correos), recuperación de contraseña, favoritos y alertas (a quién le llega cada aviso), comprobantes, el mapa de proveedores, el asistente de IA (con y sin Gemini), el perfil público (qué datos muestra y a quién no), la paginación de favoritos, tratos y reseñas, y límites de intentos. Usan una base MySQL **aparte** (`entrelazados_pruebas`) y nunca tocan la real.

Una vez creada la base de pruebas (paso 1 de [`backend/pruebas/LEEME.md`](backend/pruebas/LEEME.md)), se corren todas con un solo comando desde `backend/`:

```bash
CLAVE_PRUEBAS=la_clave_de_la_base_de_pruebas npm test
```

### En GitHub (integración continua)

En cada `push` y en cada *pull request* a `master` o `migracion-nextjs`, **GitHub Actions** ([`.github/workflows/pruebas.yml`](.github/workflows/pruebas.yml)) corre:

- las unitarias del backend (78) con Node 24 y 26, y sus 402 de integración contra un MySQL 8.0 nuevo en Linux;
- en `web/`, con Node 26: lint, tipos, revisión de migraciones y build; las pruebas de la API contra un Postgres 18 nuevo; y los E2E con Playwright (sobre `ubuntu-24.04`, porque Playwright 1.57.0 no soporta Ubuntu 26.04).

El resultado aparece como ✅ o ❌ junto a cada commit, en la pestaña **Actions** y en el *pull request*: si algo falla, no conviene mezclarlo a `master`.

Las instrucciones completas están en [`backend/pruebas/LEEME.md`](backend/pruebas/LEEME.md). Ahí también se explica cómo cargar datos de demostración para ver el dashboard con información.

### Dependencias al día (Dependabot)

[`.github/dependabot.yml`](.github/dependabot.yml) hace que GitHub revise cada lunes las dependencias de `web/`, y una vez al mes las acciones de los workflows. Si hay versiones nuevas, abre un *pull request* hacia `migracion-nextjs` y el CI lo prueba. Las versiones menores y los parches llegan juntos en un solo PR; las mayores, una por una.

`npm audit --omit=dev` (en `web/`) no debe dar vulnerabilidades. Las que vienen de una dependencia de otra librería y todavía no tienen arreglo se fuerzan en `overrides` de `web/package.json`:

| Override | Por qué |
|---|---|
| `@vercel/cli-config` → `zod ^4.6.7` | `@vercel/blob` 2.9.0 trae zod 4.1 (GHSA-mrhx-c7xc-m3w5) |
| `exceljs` → `uuid ^11.1.1` | exceljs 4.4.0 pide uuid 8 (GHSA-w5hq-g745-h8pq); solo usa `v4`, que no cambió |
| `exceljs` → `unzipper ^0.12.5`, `archiver ^7.0.1`, `glob ^15.0.3` | exceljs 4.4.0 trae unzipper 0.10 («Zip Slip», GHSA-2756-j7rr-9464), archiver 5 y glob 7. Son su parte de Node (leer y escribir zips en el servidor): el sitio no la usa, porque `lib/cliente/excel.ts` carga `exceljs/dist/exceljs.min.js`, la versión ya armada para el navegador (tipos en `web/exceljs-navegador.d.ts`). Cargar esa versión también evita que el build meta la de Node |

Cuando esas librerías publiquen una versión con el arreglo, el override se puede quitar. Las 4 moderadas que quedan en `npm audit` son del esbuild viejo de `drizzle-kit`, que solo se usa en desarrollo y nunca levanta el servidor de esbuild.

---

## Seguridad

- **Contraseñas** cifradas con bcrypt, de al menos 8 caracteres. Solo se aceptan hashes bcrypt: una contraseña guardada en texto plano (de la época de Express) ya no sirve para entrar; en producción no queda ninguna. El login tarda lo mismo exista o no la cuenta, así que medir el tiempo no revela qué correos están registrados.
- **Sesiones con JWT** (8 horas). En cada petición se consulta el rol y el estado actuales, así que una cuenta suspendida pierde el acceso al instante. En la versión actual el JWT vive en una **cookie `httpOnly`** (`Secure; SameSite=Lax`): ningún script de la página puede leerlo, y `localStorage` solo guarda datos que no son secretos. El token lleva la versión de la sesión (`usuarios.version_sesion`): **cerrar sesión o restablecer la contraseña** la sube y anula los tokens anteriores, aunque alguien los haya copiado (también en los demás dispositivos). Si con el botón **Atrás** el navegador muestra una página guardada en su memoria (bfcache) y desde entonces se cerró la sesión o entró otra cuenta, la página se recarga sola (`ProveedorSitio`, evento `pageshow`). Si lo que sale de la memoria es `/login` (la copia de antes de entrar), borra la contraseña escrita y, si ya hay sesión, manda al inicio.
- Las rutas usan el usuario del token, **nunca un id enviado por el navegador**. Solo los proveedores publican y solo los emprendedores pujan.
- **Consultas SQL parametrizadas** contra inyección SQL. Contra XSS, React escapa el texto (la versión Express usaba `esc()`); ya no se arma HTML con `innerHTML`.
- Recuperación de contraseña y confirmación del correo: 1 correo por minuto por dirección (contado en `limites_uso`), la misma respuesta exista o no la cuenta, y enlace de un solo uso. La base guarda solo el **SHA-256 del token** del enlace: quien lea la base no puede usar los enlaces vigentes.
- **Límites de intentos**: 10 logins fallidos cada 15 min por IP, 5 cuentas por hora, 5 recuperaciones cada 15 min, 20 solicitudes de compra por hora, 5 contraseñas equivocadas cada 15 min al eliminar la cuenta o cambiar la contraseña, 5 descargas de datos por hora, 10 denuncias al día, y Kan con 10 preguntas por minuto y 150 al día por usuario. Al pasarse, responde 429 con el tiempo de espera. Los contadores viven en la tabla `limites_uso` de Postgres: todas las instancias de Vercel cuentan juntas y un despliegue nuevo no los reinicia. La corrida de cada hora de `/api/cron/cerrar-subastas` borra los vencidos, y si la base no responde el límite no bloquea a nadie. Los límites que solo cuentan fallos (login, contraseña y dos pasos) apartan el intento **antes** de revisarlo y lo devuelven si era correcto (`intentar()` en `web/lib/limites.ts`): quien manda muchos a la vez no prueba ninguno de más.
- **Kan** solo responde con sesión iniciada y toma el rol del token, así nadie de fuera gasta la cuota de Gemini.
- **Fotos**: máximo 5 por oferta y 5 MB cada una. El tipo real se comprueba por el contenido del archivo (no por la extensión) y el nombre lo pone el servidor. En producción van a Vercel Blob.
- **Solo el propio sitio**: `web/proxy.ts` responde 403 a cualquier escritura (POST, PUT, PATCH, DELETE) a `/api/*` y a `/registro` cuyo `Origin` sea de otro sitio, o que el navegador marque como de otro sitio (`Sec-Fetch-Site: cross-site`, aunque no traiga `Origin`), y la cookie es `SameSite=Lax` (protección CSRF). En Express era CORS cerrado.
- **Volver después de entrar** (`/login?volver=`): solo a rutas del propio sitio (`web/lib/volver-reglas.ts`). Se arma la URL y se exige el mismo origen, porque el navegador borra tabs y saltos de línea y `/<tab>/otro.com` terminaría en `//otro.com` (redirección abierta, útil para phishing).
- **Intentos de login por cuenta**: además del límite por IP, `LIMITE_LOGIN_CUENTA` (20 contraseñas equivocadas por hora y por correo) frena a quien prueba contraseñas contra una cuenta desde muchas IPs. La clave del contador es un hash del correo, cuenta igual exista o no la cuenta (no revela cuáles existen) y responde el mismo mensaje que el de la IP.
- **Verificación en dos pasos** (opcional para el público y obligatoria para los administradores, en Mi perfil; ver [Cuenta y privacidad](#cuenta-y-privacidad)): con ella la contraseña sola no abre la sesión. Los códigos equivocados tienen su propio límite (`LIMITE_CODIGO_DOS_PASOS`, 5 cada 15 min por cuenta) y los correos con código el suyo (`LIMITE_ENVIO_CODIGO`, 5 por hora).
- **`JWT_SECRET`** debe ser largo y al azar (48 bytes en hexadecimal con el comando de la tabla de variables). Si en producción mide menos de 32 caracteres, el log de Vercel lo avisa una vez (`lib/config.ts`). Para cambiarlo: Vercel → Settings → Environment Variables → `JWT_SECRET` (production) → valor nuevo, y volver a desplegar. Se cierran **todas** las sesiones abiertas (cada persona vuelve a entrar). La verificación en dos pasos no se afecta: sus secretos no dependen de él.
- Solo la carpeta `public/` es accesible desde el navegador.
- **Encabezados de seguridad** (Next.js, en `web/next.config.ts`):
  - **CSP**: scripts solo del propio sitio, conexiones solo al sitio y a Ably, nada de iframes ni plugins (`frame-ancestors 'none'`, `object-src 'none'`).
  - También `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy` sin cámara ni micrófono y con la ubicación solo para el propio sitio (la usa *Mi ubicación* del perfil), y `Cross-Origin-Opener-Policy`.
  - Va sin nonces: obligarían a renderizar cada página por request y no funcionan con PPR (`cacheComponents`). Por eso `script-src` acepta `'unsafe-inline'`, pero ningún dominio ajeno.
  - `/api/docs` tiene su propia CSP, que permite Swagger UI desde unpkg.
  - HSTS lo pone Vercel.
  - La sección 33 de `pruebas/api` revisa todo esto.

---

## API

📖 **Documentación interactiva:** abre **`/api/docs`** en https://entrelazados.ericksv.com/api/docs (o en tu servidor local, http://localhost:3000/api/docs). Es Swagger UI: muestra cada ruta con sus datos de entrada, sus respuestas y sus errores, y permite **probarla desde el navegador**: inicia sesión con `POST /api/login` desde ahí mismo y la cookie `sesion` queda guardada para las demás rutas. La especificación está en [`web/docs/openapi.yaml`](web/docs/openapi.yaml) (la de la versión Express, en `backend/entrelazados-api/docs/openapi.yaml`) y en crudo en `/api/openapi.json` (se puede importar en Postman o Insomnia).

Resumen. Todas las rutas responden JSON. 🔒 = requiere sesión: la cookie `sesion` (la manda sola el navegador) o `Authorization: Bearer <valor de esa cookie>` para scripts y pruebas.

| Método | Ruta | Descripción |
|---|---|---|
| POST | `/registro` | Crear cuenta (Proveedor o Emprendedor). En Next.js exige `terminosVersion`, la versión aceptada de los términos. Si hay que confirmar el correo responde `verificacionPendiente: true` |
| GET | `/api/verificar-correo?token=` | Confirmar el correo con el enlace recibido |
| POST | `/api/reenviar-verificacion` | Pedir otro enlace de confirmación `{ email }` |
| POST | `/api/login` | Iniciar sesión: guarda el JWT en la cookie `sesion` (no va en el cuerpo) y devuelve `sesion: { inicio, vence }` |
| POST | `/api/logout` | Cerrar sesión: borra la cookie y anula el token (en todos los dispositivos) |
| GET | `/api/sesion` 🔒 | Quién entró: `{ id, email, rol, esAdmin, ... }` |
| POST | `/api/solicitar-recuperacion` | Enviar el enlace para restablecer la contraseña |
| GET | `/api/validar-token-recuperacion` | Comprobar si un enlace sigue vigente |
| POST | `/api/restablecer-password` | Guardar la nueva contraseña |
| GET | `/api/ofertas`, `/api/subastas`, `/api/categorias`, `/api/estadisticas` | Datos públicos del mercado. Filtros `q`, `categoria` (en ofertas también `maxKm`, `proveedorId`, `id`, y en subastas `proveedorId`; `q` busca cada palabra en el título, la descripción o la categoría; en subastas, en el título del lote y en la descripción y categoría de su publicación. Con `q`, primero las que tienen más palabras en el título). Con `?pagina=N&porPagina=M` responden `{ datos, total, pagina, porPagina, paginas }` |
| POST | `/api/ofertas` 🔒 | Publicar material (proveedor). JSON, o `multipart/form-data` con hasta 5 archivos en `fotos`. Con `subasta: false` no abre su subasta |
| PUT | `/api/ofertas/:id` 🔒 | Editar una publicación propia (o cualquiera si eres admin). Mismos campos que al publicar, más `fotosQuitar` y fotos nuevas |
| DELETE | `/api/ofertas/:id` 🔒 | Eliminar una publicación propia (cancela su subasta abierta; 409 si ya tiene pujas) |
| POST | `/api/ofertas/:id/compra` 🔒 | Solicitar la compra: `{ cantidad, precioVisto? }` (emprendedor). Crea un trato `Pendiente` (409 si está agotada o pide más de lo que queda) |
| PUT | `/api/ofertas/:id/agotada` 🔒 | Marcarla como agotada o volver a venderla `{ agotada: boolean }` (su proveedor) |
| POST | `/api/subastas` 🔒 | Crear una subasta: `{ precioBase, dias, ofertaId }` o `{ tituloLote, precioBase, categoriaId, dias }` (proveedor) |
| POST | `/api/pujas` 🔒 | Pujar en una subasta (emprendedor) |
| GET | `/api/chat/contactos`, `/api/chat/mensajes` 🔒 | Conversaciones propias (primero las que tienen mensajes sin leer); `contactos?q=` busca por nombre y `?id=` da a una persona. `mensajes` trae los últimos 50 y los marca como leídos; con `&antes=mensajeId`, los 50 anteriores |
| GET | `/api/chat/no-leidos` 🔒 | `{ total, porContacto }` mensajes sin leer |
| POST | `/api/chat/enviar` 🔒 | Enviar un mensaje (máximo 20 por minuto) |
| POST | `/api/chat/ia` 🔒 | Preguntar a Kan (`mensajeUsuario` y, opcional, `historial` con los últimos mensajes) |
| GET | `/api/tratos` 🔒 | Mis compras o ventas (primero las abiertas). `?origen=Subasta` u `Oferta`, `?pagina=&porPagina=` |
| PUT | `/api/tratos/:id/estado` 🔒 | `{ estado: 'EnProceso' \| 'Completado' \| 'Cancelado', motivo? }` (solo las dos partes del trato). `Completado` la primera vez lo pide y la segunda, de la otra parte, lo confirma |
| POST | `/api/tratos/:id/falta-algo` 🔒 | `{ motivo }`: responder a «completado» diciendo qué falta; el trato sigue abierto |
| POST | `/api/tratos/:id/calificacion` 🔒 | `{ puntuacion: 1-5, comentario? }` una vez por persona, solo tratos completados |
| GET | `/api/tratos/:id/comprobante` 🔒 | Datos del comprobante (las dos partes del trato o el admin) |
| GET/POST/DELETE | `/api/favoritos`, `/api/favoritos/ids`, `/api/favoritos/:ofertaId` 🔒 | Publicaciones guardadas (`?pagina=&porPagina=`) |
| GET/POST/DELETE | `/api/alertas`, `/api/alertas/:id` 🔒 | Alertas de búsqueda `{ palabraClave?, categoriaId?, precioMaximo? }` (máximo 10) |
| GET | `/api/mapa/proveedores?categoria=` 🔒 | Proveedores agrupados por departamento, con coordenadas |
| POST | `/api/ia/publicacion` 🔒 | Proponer título, descripción, categoría y unidad desde una foto (`multipart`, campo `fotos`) y/o `titulo` (proveedor; 503 si Gemini no está disponible) |
| POST | `/api/ia/precio` 🔒 | Sugerir un precio `{ titulo?, categoriaId, unidad?, ofertaId? }` (proveedor) |
| GET | `/api/usuarios/:id/reputacion` 🔒 | Promedio, total y últimas calificaciones recibidas |
| GET | `/api/usuarios/:id/publico` | Perfil público de un proveedor o emprendedor activo, sin datos de contacto (sin sesión; 404 para admin o cuentas suspendidas) |
| GET | `/api/usuarios/:id/resenas?pagina=` | Reseñas recibidas, de a 5 (sin sesión) |
| GET | `/api/perfil/:id` 🔒 | Perfil propio (o cualquiera si eres admin) |
| PUT | `/api/perfil/:id` 🔒 | Editar mi perfil: `{ nombre, telefono, departamento }` y los datos del rol (RUC, nombre comercial, materia prima y descripción del proveedor; marca, especialidad y capacidad del emprendedor). Solo el propio, también para el admin |
| GET | `/api/cuenta/datos` 🔒 | Descargar mis datos en un archivo JSON (solo Next.js) |
| POST | `/api/cuenta/terminos` 🔒 | Aceptar los términos con una cuenta que ya existe `{ version }` (solo Next.js) |
| DELETE | `/api/cuenta` 🔒 | Eliminar mi cuenta `{ contrasena }` (solo Next.js) |
| POST | `/api/chat/foto` 🔒 | Mandar una foto por el chat (multipart: `foto`, `destinatarioId`, `texto` opcional) (solo Next.js) |
| GET | `/api/chat/foto/:mensajeId` 🔒 | La foto de un mensaje: solo para las dos personas y la administración (solo Next.js) |
| PUT | `/api/cuenta/foto` 🔒 | Poner o cambiar mi foto de perfil (multipart, campo `foto`) (solo Next.js) |
| DELETE | `/api/cuenta/foto` 🔒 | Quitar mi foto de perfil (solo Next.js) |
| GET/POST | `/api/cuenta/verificacion` 🔒 | Estado de mi verificación con documentos y mandar los documentos (multipart, campo `documento` dos veces: primero la cédula o el RUC, después la selfie). Solo proveedores (solo Next.js) |
| PUT | `/api/cuenta/avisos` 🔒 | Encender o apagar el correo por mensajes sin leer `{ chatPorCorreo: boolean }` (solo Next.js) |
| PUT | `/api/cuenta/contrasena` 🔒 | Cambiar mi contraseña `{ actual, nueva }`: cierra las demás sesiones y renueva la cookie de esta (solo Next.js) |
| GET/POST | `/api/cuenta/dos-pasos`, `/api/cuenta/dos-pasos/{iniciar,confirmar,desactivar,codigos-respaldo,enviar-codigo}` 🔒 | Verificación en dos pasos: estado; `iniciar { metodo: "app" \| "correo" }` (con app devuelve el QR y la clave); `confirmar { codigo }` la activa y devuelve los 8 códigos de respaldo; `desactivar { contrasena, codigo }`; `codigos-respaldo { contrasena }` crea otros. Un código equivocado responde 403 (la sesión sigue) |
| POST | `/api/login/codigo`, `/api/login/codigo/reenviar` | Segundo paso al entrar, con la cookie `dos_pasos` que deja `/api/login` cuando responde `{ dosPasos: true, metodo }`. `codigo { codigo }` acepta el de la app, el del correo o uno de respaldo y abre la sesión (con uno de respaldo dice `codigosRestantes`); `reenviar` manda otro por correo. Sin desafío válido: 401 con `reiniciar: true` |
| POST | `/api/denuncias` 🔒 | Denunciar `{ tipo: Publicacion\|Persona\|Conversacion, ofertaId \| usuarioId, motivo, detalle? }` (solo Next.js) |
| GET/PUT/DELETE | `/api/bloqueos/:id` 🔒 | Si bloqueé a esa persona y cuántos tratos abiertos tenemos; bloquearla; desbloquearla (solo Next.js) |
| GET/PUT | `/api/admin/verificaciones`, `/api/admin/verificaciones/:usuarioId` 🔒 | Verificaciones con documentos (`?estado=pendientes\|revisadas&pagina=`) y revisar una `{ aprobar: true }` o `{ aprobar: false, motivo }` (solo admin) |
| PATCH/DELETE | `/api/subastas/:id` 🔒 | Su proveedor, sin pujas: cambiar `{ dias?, precioMinimo? }` o cancelarla (solo Next.js) |
| GET | `/api/admin/verificaciones/:usuarioId/foto/{identidad,selfie}` 🔒 | Un documento de la verificación, sin caché (solo admin) |
| GET/PUT | `/api/admin/denuncias`, `/api/admin/denuncias/:id` 🔒 | Lista de denuncias (`?pagina=`) y cerrar una `{ estado: Resuelta\|Descartada, nota? }` (solo admin) |
| GET | `/api/dashboard?meses=3\|6\|12` 🔒 | Dashboard: toda la plataforma (admin) o solo lo propio con `miResumen` y `precios` (proveedor y emprendedor) |
| GET | `/api/reportes?meses=3\|6\|12` 🔒 | Reporte de ventas (proveedor), compras (emprendedor) o de la plataforma (admin) |
| GET | `/api/notificaciones` 🔒 | Las 30 notificaciones más recientes y cuántas faltan por leer |
| PUT | `/api/notificaciones/:id/leida`, `/api/notificaciones/leidas` 🔒 | Marcar una o todas como leídas |
| GET/PUT/DELETE/POST | `/api/admin/...` 🔒 | Panel de administrador (solo admin). `GET /api/admin/usuarios?pagina=&buscar=&problemas=1` |
| GET | `/api/admin/bitacora` 🔒 | Bitácora de administración `?pagina=&porPagina=&admin=&accion=&usuario=&desde=&hasta=` (solo admin) |
| PUT | `/api/admin/usuarios/:id/estado` 🔒 | `{ nuevoEstado: 'Activo' \| 'Inactivo' \| 'Suspendido', motivo?, dias? }`: para suspender, el motivo es obligatorio (10 a 300 caracteres) y `dias` (1 a 90) la hace temporal (solo admin) |
| PUT | `/api/admin/usuarios/:id/correo` 🔒 | Corregir el correo de una cuenta `{ correo }` (solo admin) |
| PUT | `/api/admin/usuarios/:id/verificar` 🔒 | Dar por confirmado el correo de una cuenta (solo admin) |
| POST | `/api/admin/subastas/cerrar-vencidas` 🔒 | Cerrar ya las subastas vencidas, sin esperar al minuto (solo admin) |

---

## Neon (Postgres) con Drizzle

La app actual (`web/`) usa Neon, y su esquema vive en código con **Drizzle**. La de Express (`backend/`) usaba MySQL.

| | |
|---|---|
| Proyecto | Neon `Entrelazados`, rama `production` (vinculada en `web/.neon`, ignorado por git) |
| Variables | `DATABASE_URL` (con pooler, para la app) y `DATABASE_URL_UNPOOLED` (directa, para migraciones), en `web/.env.local` (ignorado por git) |
| Esquema | `web/db/esquema.ts`: camelCase en TypeScript, snake_case en la base (`casing: 'snake_case'`) |
| Migraciones | `web/db/migraciones/`: `0000_inicial.sql` (generada) y `0001_extras.sql` (a mano: `unaccent`, trigger de `fecha_actualizacion` y las 15 categorías) |
| Driver | `pg` (node-postgres) + `drizzle-orm/node-postgres` |

Desde `web/`:

```bash
neon login && neon env pull   # (una vez) escribe DATABASE_URL y DATABASE_URL_UNPOOLED en .env.local
npm run db:migrar             # aplica en Neon las migraciones que falten
npm run probar:neon           # prueba de punta a punta por la conexión con pooler
npm run db:estudio            # Drizzle Studio: ver y editar los datos en el navegador
```

**Cambiar el esquema:**
1. Edita `db/esquema.ts`.
2. `npm run db:generar` crea el SQL en `db/migraciones/`. Revísalo y súbelo junto con el cambio.
3. Al mezclar el PR, el build de Vercel la aplica sola (ver "Despliegue continuo"). `npm run db:migrar` sigue sirviendo para aplicarla a mano.

**Las migraciones tienen que ser compatibles hacia atrás**: primero se agrega (columna nueva con valor por defecto o que acepte NULL) y en otro PR, cuando ya nada la usa, se quita lo viejo. Así un rollback a la versión anterior sigue funcionando con el esquema nuevo.

Lo que Drizzle no sabe expresar (funciones, triggers, datos) va en una migración a mano: `npx drizzle-kit generate --custom --name <nombre>`.
El CI corre `npm run db:revisar` para comprobar que las migraciones sean coherentes.

`probar:neon` comprueba:
- la conexión y las 18 tablas;
- `INSERT ... RETURNING`;
- dos pujas simultáneas con `SELECT ... FOR UPDATE`: la segunda espera y se rechaza si ya no supera el precio;
- la búsqueda sin acentos (`unaccent` + `ILIKE`);
- que `COUNT(*)` llega como texto;
- el trigger de `fecha_actualizacion`.

Al final borra sus datos de prueba.

Diferencias con MySQL que tienen en cuenta las consultas: nombres en snake_case, `timestamptz`,
`boolean`, `RETURNING` en lugar de `insertId`, y `numeric` y `COUNT(*)` llegan como texto.

---

## Next.js en Vercel (`web/`)

La carpeta `web/` es la app en **Next.js 16** que reemplaza a Express (ver [ROADMAP](ROADMAP.md)). Vive en la rama `migracion-nextjs`, que es la rama de producción de Vercel; cada pieza entra por un *pull request* desde una rama `nextjs/<tema>`.
La **API** (Fase 1) y las **15 páginas en React** (Fase 2) ya están migradas. Funcionan registro, login, confirmación del correo, recuperación de contraseña, ofertas (con fotos), subastas, pujas, cierre de subastas, tratos, dashboard, chat, campana de notificaciones, tiempo real (Ably), favoritos, alertas de búsqueda, mapa de proveedores, Kan, asistente de IA para publicar, reportes, panel de admin, categorías, estadísticas y perfiles: **toda la API de Express** (las secciones de `web/pruebas/api`). Documentación interactiva en `/api/docs` (especificación en `web/docs/openapi.yaml`; la sección 12 avisa si una ruta de `app/api/` no está documentada).

| | |
|---|---|
| Sitio | https://entrelazados.ericksv.com (CNAME en Cloudflare con nube gris, hacia Vercel) |
| Vercel | proyecto `entrelazados`, *Root Directory* `web`, Node 26 (lo fija `engines` en `web/package.json`), rama de producción `migracion-nextjs` |
| Variables | `DATABASE_URL` (Neon con pooler) y `JWT_SECRET` en Vercel. Opcionales: `EMAIL_USER`, `EMAIL_PASS`, `EMAIL_HOST`, `EMAIL_PORT`, `APP_URL`, `VERIFICAR_CORREO` y `LIMITE_*`, con el mismo significado que en Express. Sin correo configurado, las cuentas se crean ya confirmadas. `BLOB_PRIVADO_READ_WRITE_TOKEN` es el token del Blob store **privado** de las fotos del chat (al conectarlo al proyecto se elige el prefijo `BLOB_PRIVADO`); sin ella, en Vercel las fotos del chat están apagadas. `BLOB_READ_WRITE_TOKEN` (production y preview) la agregó el Blob store `entrelazados-fotos`: con ella las fotos van a Vercel Blob; sin ella, a disco (`UPLOADS_DIR`, por defecto una carpeta temporal) servidas en `/uploads/ofertas/`. `CRON_SECRET` protege la corrida de cada hora, que también manda los correos de mensajes sin leer (`schedules` en `web/vercel.json`, Vercel Schedules; objetivo `path` con `GET`, por eso Vercel manda el secreto) y `APP_URL` = `https://entrelazados.ericksv.com` arma los enlaces de los correos (las dos solo en production). `CIERRE_PEREZOSO=0` apaga el cierre perezoso. `ABLY_API_KEY` (production y preview; la llave de pruebas va en `web/.env.local`) enciende el tiempo real; los canales se separan por `ABLY_CANAL_PREFIJO` (por defecto `VERCEL_ENV`). `GEMINI_API_KEY` (production, *Sensitive*; clave gratis de [Google AI Studio](https://aistudio.google.com/apikey), se carga con `vercel env add GEMINI_API_KEY production --sensitive`) enciende la IA: sin ella Kan da sus respuestas fijas, la descripción con IA responde 503 y la sugerencia de precio usa la mediana. `GEMINI_MODELO` = `gemini-3.5-flash-lite` en producción: en el plan gratis los modelos flash grandes (3.6–3.8) respondían 503/504 por alta demanda, y flash-lite contesta en 1–4 s, también con fotos y JSON. Cada llamada a Gemini tiene 20 s como máximo y un solo reintento (`web/lib/gemini.ts`), así que si Gemini falla se usa el respaldo en segundos |
| Código | Rutas en `web/app/**/route.ts`, con SQL a mano (`pg`). Ayudas en `web/lib/`: `http.ts` (`ruta()`, `ErrorHttp`), `sesion.ts` (`exigirSesion`, `exigirAdmin`, `leerSesionDesdeCookies`), `limites.ts` (contadores en la tabla `limites_uso`), `correo.ts` (nodemailer + `after()`). `web/proxy.ts` rechaza escrituras a `/api/*` que vienen de otro sitio |
| Salud | `GET /api/salud` → `{"estado":"ok","bd":"ok"}` (503 si Neon no contesta) |
| Visitas y velocidad | **Vercel Web Analytics** (visitas, páginas y países, sin cookies) y **Speed Insights** (Core Web Vitals de los usuarios reales), en `componentes/Medicion.tsx` con `@vercel/analytics` y `@vercel/speed-insights`. Solo se pintan en Vercel (`process.env.VERCEL`): en local y en el CI no existe `/_vercel/insights/script.js`. Los scripts se sirven desde el mismo dominio (`/_vercel/...`), así que la CSP no cambia. Antes de enviar, `sinDatosPrivados` (`lib/medicion.ts`) quita el `token` de `/verificar` y `/restablecer`. Hay que encenderlos una vez en Vercel: proyecto → **Analytics** → *Enable* y **Speed Insights** → *Enable* (plan Hobby: capa gratis) |
| Buscadores y compartir | `/robots.txt` (`app/robots.ts`) deja leer la portada, el registro, los perfiles públicos y las publicaciones, y bloquea la API, el panel y las páginas con sesión (`/perfil$` para no tapar `/perfil-publico`). `/sitemap.xml` (`app/sitemap.ts`) lista las páginas públicas, cada perfil público activo y cada publicación de un proveedor activo; consulta la base, así que se arma en cada petición (`connection()`). Al compartir un enlace en WhatsApp o Facebook se ve el título, la descripción y la imagen de `app/opengraph-image.tsx` (1200×630, colores de la marca y logo). `metadataBase` sale de `urlDelSitio()` (`lib/config.ts`): `APP_URL`, el dominio de Vercel o localhost. En Next, el `openGraph` de una página reemplaza al del layout, por eso las páginas parten de `OPEN_GRAPH_BASE` (`lib/metadatos.ts`), que ya trae la imagen |
| Fotos optimizadas | Las fotos de las ofertas y subastas (mercado y perfil público) pasan por `next/image` (`componentes/FotoOferta.tsx`): el navegador baja una versión WebP del tamaño en que se muestra (64–128 px en el mercado, ~384 px en el perfil) en lugar del original. Se optimizan solo Vercel Blob, `/uploads/ofertas/` y las fotos viejas de Unsplash (`images` en `next.config.ts`); cualquier otra URL se muestra tal cual. Las imágenes de Unsplash de la portada y del inicio no pasan por el optimizador: Unsplash las recorta en su servidor, y `fotoUnsplash` (`lib/unsplash.ts`) pide el ancho en que se muestran, en 1x y 2x (`srcSet`), en vez de ~1200 px. Las que quedan abajo de la pantalla cargan en diferido (`loading="lazy"`). En la portada eso bajó las imágenes de 656 KB a 253 KB en celular y a 118 KB en escritorio. El plan Hobby incluye **5 000 transformaciones al mes**; al pasarse, Vercel responde 402 a las imágenes nuevas, y `FotoOferta` muestra entonces la foto original. Para gastar menos, la versión optimizada se guarda 31 días (`minimumCacheTTL`), porque cada foto tiene un nombre único |
| Imágenes fijas | El logo, las poses de Kan y el volcán también pasan por `next/image`, con import estático (`componentes/imagenes-fijas.ts` y `componentes/ImagenFija.tsx`, que igual que `FotoOferta` muestra el original si el optimizador responde 402). Antes se bajaba el archivo completo: el botón de Kan, que sale en todas las páginas, pesaba 71 KB (960 px para verse a 66 px) y ahora unos 2–9 KB; el logo bajó de 72 KB a 9–21 KB y el volcán de 21 KB a 5 KB. Los archivos siguen en `public/` para los correos, el ícono y la imagen para compartir. El logo del comprobante (se imprime) y el de `PantallaAviso` (también lo usa `global-error.tsx`, cuando el servidor puede estar fallando) siguen como imagen simple. En modo oscuro el logo va sobre una placa clara: `tema.css` lo reconoce por la clase `logo-marca` |

Correrla en tu máquina (necesita Node 26; `web/.nvmrc` lo indica):

```bash
cd web
npm install
neon env pull                          # escribe .env.local (ver la sección Neon)
npm run dev                            # http://localhost:3000 y http://localhost:3000/api/salud
```

Cada *pull request* hacia `migracion-nextjs` recibe una vista previa en Vercel. Al mezclarlo, se publica en el dominio.
El CI corre en `web/` `npm run lint`, `npm run tipos`, `npm run db:revisar` y `npm run build` (check "Next.js (build)"), además de las pruebas de la API y los E2E.

### Rendimiento en teléfonos lentos
Medido con un build de producción, en un teléfono simulado (Pixel 7, CPU 4 veces más lenta, 4G lenta, caché vacía; mediana de 3 corridas). LCP es cuándo se ve lo principal, CLS cuánto salta la página (bueno: menos de 0.1).

| Página | LCP antes → después | CLS antes → después |
|---|---|---|
| `/` | 4.7 s → 3.7 s | 0 → 0 |
| `/inicio` | 4.9 s → 3.8 s | 0.001 → 0.001 |
| `/mercado` | 5.2 s → 4.8 s | **0.46 → 0.04** |
| `/dashboard` | 2.1 s → 1.9 s | **0.19 → 0.002** |
| `/calculadora` | 2.9 s → 2.4 s | 0 → 0 |

Qué se cambió: el Mercado guarda el alto de la lista mientras cargan las ofertas y las pide sin esperar la lista de categorías; el Dashboard muestra los indicadores con «—» mientras cargan y la hora de actualización va en su propia línea en el teléfono; la campana pide las notificaciones una sola vez (antes dos, al conectarse el tiempo real); la textura de cuero se precarga y pasó de 26 KB a 7 KB (1200 px); las fuentes ya no traen la cursiva (2 archivos y ~75 KB menos: el navegador inclina la normal).
Pendiente si hace falta más: que el servidor mande las primeras ofertas del Mercado ya armadas (hoy llegan después de cargar el JavaScript).

### Despliegue continuo

```
PR ──▶ CI (5 checks obligatorios) ──▶ vista previa en Vercel, con su propia rama de Neon (copia de producción)
                                        └─ migraciones en esa rama · humo: /api/salud
mezcla en migracion-nextjs ──▶ build de Vercel: migraciones en producción ──▶ next build
                                 (si fallan, el build falla y sigue la versión anterior)
                           ──▶ entrelazados.ericksv.com ──▶ humo: /api/salud, portada, /api/docs
```

| Pieza | Cómo |
|---|---|
| Rama protegida | `migracion-nextjs` exige los 5 checks del CI y no admite push directo (también para administradores) |
| Base de las vistas previas | Integración **Neon ↔ Vercel** instalada desde Neon (proyecto `Entrelazados`, rama `production`, base `neondb`, rol `neondb_owner`). En producción pone `DATABASE_URL`/`DATABASE_URL_UNPOOLED` de la rama `production`; en cada vista previa crea una rama de Neon copiada de `production` y pone sus variables solo para esa rama de git. Las ramas viejas se borran solas. Ojo: una vista previa tiene una copia de los datos reales (por eso las vistas previas están protegidas por Vercel). Las vistas previas no tienen `BLOB_READ_WRITE_TOKEN` (las fotos van a disco temporal) |
| Migraciones | `vercel.json` → `npm run vercel-build` = `scripts/migrar-en-build.mjs` (`drizzle-kit migrate` con `DATABASE_URL_UNPOOLED`) y `next build`. En producción, sin esa variable el build falla a propósito; en una vista previa sin base solo avisa |
| Prueba de humo | `.github/workflows/humo.yml`, con cada despliegue que Vercel reporta a GitHub. Producción: `/api/salud` (app y base, 3 intentos), `/`, `/api/docs` y `/api/ping`. Si falla, el workflow queda en rojo y GitHub avisa por correo. Vistas previas: solo `/api/salud`, y como están protegidas por Vercel necesitan el secreto `VERCEL_BYPASS` ("Protection Bypass for Automation"); sin él, solo avisa. Se puede correr a mano (Actions → Prueba de humo) contra cualquier URL |
| Ramas de Neon | Cada vista previa tiene su rama de Neon `preview/<rama de git>`, y el plan gratis permite unas 10: al llenarse, las vistas previas responden 500/503. `.github/workflows/limpiar-neon.yml` borra **solo** la rama `preview/<rama>` del PR que se cierra, mezclado o no. Nunca borra una rama que no empiece con `preview/`, la rama por defecto, una protegida, ni `production` o `pruebas` (revisadas por ID). La rama de git no se toca. Necesita el secreto `NEON_API_KEY` (Neon → Account settings → API keys) y la variable `NEON_PROJECT_ID` (`icy-shadow-41455214`); sin ellos solo avisa |

**Rollback** (si producción falla): vuelve a la versión anterior al instante, sin reconstruir:

```bash
cd web
vercel rollback                  # o en Vercel: Deployments → el anterior → ⋯ → Instant Rollback
vercel promote <url-del-nuevo>   # cuando esté corregido, vuelve a la versión nueva
```

Después de un rollback, Vercel deja de publicar solo las mezclas nuevas hasta que se haga `promote`. El rollback no deshace migraciones: por eso tienen que ser compatibles hacia atrás.

---

## Páginas en React (Fase 2)

Las 15 páginas están en React (detalle y orden en [ROADMAP](ROADMAP.md), sección 13). En `web/public/` ya no quedan páginas `.html`: solo imágenes. Las URLs viejas (`/mercado.html`, `/verificar.html?token=…`, `/index.html` → `/inicio`, `/preview.html` → `/`) redirigen con 308 y conservan el query string, así siguen sirviendo los enlaces de correos y notificaciones ya enviados.

| Página | Qué es | Pieza |
|---|---|---|
| `/` | Portada pública (se arma en el servidor) | 2.3 |
| `/login`, `/unirse`, `/restablecer`, `/verificar`, `/comprobante` | Cuenta | 2.1–2.2 |
| `/ayuda` | Preguntas frecuentes, pública y armada en el build (`app/ayuda/preguntas.ts`): empezar, comprar, vender, pagos y entregas, confianza y cuenta, con el correo de contacto al final. Enlazada en el pie de todas las páginas, en el sitemap y desde Kan en el inicio | — |
| `/inicio`, `/perfil`, `/perfil-publico?id=` | Inicio con sesión, mi perfil (editable con *Editar perfil*) y el perfil que se comparte (los dos últimos, en el servidor) | 2.3 |
| `/publicacion/[id]` | La página de una publicación que se comparte, sin sesión (en el servidor) | — |
| `/admin`, `/reportes` | Panel de administración; reportes con gráficas, PDF y Excel | 2.4 |
| `/dashboard` | Panel de control: el resumen propio (proveedor y emprendedor) o el de la plataforma (admin), mis tratos, consultar precios y Excel | 2.5 |
| `/chat` | Mensajes en vivo y Kan (`/chat?contacto=ID` abre esa conversación) | 2.6 |
| `/mercado` | Ofertas, subastas con pujas en vivo, mapa, favoritos, alertas y publicar con IA | 2.7 |

**Sesión en cookie httpOnly** (desde la 2.1)

| Pieza | Cómo |
|---|---|
| Login | `POST /api/login` guarda el JWT (8 h) en la cookie `sesion` (`HttpOnly; Secure; SameSite=Lax`). El token **no va en el cuerpo**: ningún script de la página puede leerlo. El cuerpo trae `sesion: { inicio, vence }` |
| Peticiones | El navegador manda la cookie solo en cada `/api/*`. `exigirSesion()` acepta la cookie o `Authorization: Bearer <token>` (pruebas, Swagger, scripts). Desde las páginas se usa `api()` de `lib/cliente/api.ts`: con un 401 cierra la sesión y vuelve a `/login` |
| Quién entró | En el servidor, `datosDeSesionDesdeCookies()` (con `cache()`: una consulta por petición). `app/(sitio)/layout.tsx` se lo pasa a `ProveedorSitio` y los componentes lo leen con `useUsuario()`. Desde fuera, `GET /api/sesion` |
| Páginas con sesión | Viven en `app/(sitio)/(con-sesion)/`: su layout manda a `/login` antes de pintar si la cookie venció o la cuenta fue suspendida. `/admin` además exige el rol |
| Prefetch | Revisar el token usa la hora actual: `leerSesionDesdeCookies()` llama a `connection()` para que solo corra al atender la petición (el prefetch de `<Link>` no guarda "sin sesión"). Entrar y salir hacen una navegación completa |
| Cerrar sesión | `POST /api/logout` borra la cookie y sube `version_sesion` (el token deja de servir); `cerrarSesion()` (`lib/cliente/sesion.ts`) lo llama y borra `localStorage` (menos el tema y el aviso de cookies) |
| CSRF | `SameSite=Lax` y `web/proxy.ts`: un POST/PUT/PATCH/DELETE cuyo `Origin` sea de otro sitio recibe 403 |
| `localStorage` | Solo datos que no son secretos (`userId`, `userRol`, `userNombre`, `sesionInicio`, `sesionVence`). `/login` pregunta a `/api/sesion` antes de saltar al inicio. La memoria de Kan se ata a `sesionInicio` |

**Piezas compartidas** (`web/componentes/sitio/`)

| Pieza | Qué hace |
|---|---|
| `ProveedorSitio` | Usuario de la cookie; tiempo real con Ably (`@ably/pubsub-device` de npm): reenvía `puja:nueva`, `subastas:cambio`, `chat:mensaje` y `notificacion:nueva` como eventos `entrelazados:<evento>` que las páginas escuchan con `useEventoTiempoReal()`; mensajes sin leer cada 30 s (`useNoLeidos()`) |
| `Cabecera`, `Buscador`, `MenuUsuario`, `PiePagina`, `GlobitoChat` | Lo que antes se copiaba en cada HTML |
| `BarraSecciones` | La barra de secciones de todas las páginas (Inicio, Mercado, Chat, Dashboard y, para el admin, Panel Admin; Reportes se abre desde el dashboard), repartida a lo ancho; esconde la sección en la que ya se está (`usePathname`) |
| `KanVacio`, `KanGlobo`, `PanelVentajas`, `PortadaMaterial` | Kan en pantallas vacías, de error y de carga; Kan con un globito de texto (login y registro); la tarjeta de cuero «Con tu cuenta podés» del login; el cuadro de cuero con el ícono de la categoría cuando una publicación no tiene foto (`lib/categoria-visual.ts`) |
| `Campana` | Notificaciones: lista, no leídas, aviso flotante al llegar una nueva |
| `Kan` | El asistente flotante, con sus preguntas por página y rol (`lib/cliente/kan-contenido.ts`) y su memoria entre páginas |

Ayudas del navegador en `web/lib/cliente/`: `api.ts`, `sesion.ts`, `categorias.ts`, `graficas.ts` (Chart.js 4.4.1, bajo demanda), `excel.ts` (ExcelJS 4.4.0, bajo demanda), `rutas.ts` (enlaces viejos de notificaciones guardadas → rutas nuevas) y `numeros.ts`. El mapa usa Leaflet 1.9.4 de npm, cargado solo en el navegador. Las ventanas del mapa se arman con elementos del DOM; en el resto, JSX escapa el texto (ya no hay `innerHTML` ni `esc()`).

**Estilos.** Se reusa el CSS de siempre como CSS Modules: una clase raíz local (`.pagina`) y, por dentro, los nombres globales (`.pagina :global(.tarjeta)`), así el modo oscuro de `app/estilos/tema.css` los sigue encontrando. Las hojas compartidas son `app/estilos/comun.module.css` (sub-barra, logo, fondo oscuro), `mercado.module.css`, `panel.module.css`, `acceso.module.css` (lo común de `/login` y `/unirse`) y `tarjeta-sola.module.css` (`/verificar` y `/restablecer`); `/inicio` usa la de la portada y suma solo su barra de distancia. Cada página junta las que usa (`className={`${comun.pagina} ${estilos.pagina}`}`). La cabecera, el buscador y el menú del usuario tienen su propio CSS en `componentes/sitio/Cabecera.module.css`, y el pie en `PiePagina.module.css`: una página solo agrega lo que cambia (`.pagina :global(.search-bar) { … }`), y gana porque las reglas de adentro del componente van con `:where()`. Para ver si un cambio de CSS movió algo, conviene comparar el estilo calculado de cada página antes y después en vez de mirar a ojo. `node scripts/estilos-a-modulo.mjs <pagina.html|hoja.css> <salida.module.css>` hace la conversión (body → `.pagina`, `'Source Sans 3'` → `var(--fuente-base)`, imágenes a `/archivo`, y repite en modo oscuro las variables que la página redefine); después se revisa a mano. Las gráficas se redibujan solas al cambiar entre claro y oscuro.

El layout raíz pone las letras (Nunito, Noto Sans y Source Sans 3, las tres con `next/font`), los íconos Tabler (npm, versión fija), los colores base (`app/estilos/base.css`), el modo oscuro (`app/estilos/tema.css`) con su script antes de pintar, "Saltar al contenido" y el botón del tema (`componentes/BotonTema.tsx`).

**Diseño «cuero y pespunte»** (`app/estilos/diseno-cuero.css`, se carga en el layout después de `tema.css`)

| Pieza | Cómo |
|---|---|
| Letras | Tres, con `next/font` (se sirven desde el sitio y se ven igual en cualquier computadora o celular): **Nunito**, redondeada, para títulos, logo y botones (`--fuente-redonda` → `--fuente-principal`); **Noto Sans** para todo el texto (`--fuente-texto` → `--fuente-secundaria`); y **Source Sans 3** en peso 900 para precios y cifras (`--fuente-terciaria`). La regla del texto va con `:where()` para que las de títulos y cifras le ganen |
| Pespunte | Las tarjetas sueltas (login, registro, perfil, «Mi actividad»…) llevan una costura punteada de hilo encerado por dentro, que se cose una vez al cargar. Los botones se hunden al presionarlos. Todo respeta «reducir movimiento» |
| Detalles | Precios en etiquetas de cuero (`.etiqueta-cuero`), sello de tinta al confirmar (`estampar()` en `lib/cliente/avisos.ts`), comprobante con sello «Pagado y entregado» o «Anulado», perfil público como banda de cuero con sello de verificado (`perfilPublico` devuelve `verificado`) y Kan en las pantallas vacías y de carga |
| Modo oscuro | Paleta de cuero oscuro (noche `#150d09`, cuero `#23160f`, hilo `#e3b341`); la cabecera, la barra de distancia y la de secciones van del mismo tono. El botón principal se oscurece al pasar el mouse (`#8f3f20`, 7:1 con letra blanca) |
| Voseo | Todo lo que ve el usuario va en voseo nicaragüense («podés», «tenés», «escribí», «elegí»): páginas, mensajes de la API, correos, respuestas fijas de Kan y la instrucción a Gemini (`lib/kan.ts`). Las únicas que siguen con «tú» son `/terminos` y `/privacidad`: cambiarlas obliga a subir `VERSION_LEGAL` y que todos acepten de nuevo |
| Portada e inicio | `app/(sitio)/_componentes/ContenidoCuero.tsx` (lo usan `/` y `/inicio`): «Lo que encontrás», «Cómo comprás» y «Lo más buscado esta semana», en voseo y con **datos reales** de `lib/portada-datos.ts`: publicaciones disponibles por grupo de categorías y sus departamentos (`lib/portada-reglas.ts`), las 4 más guardadas en favoritos en los últimos 7 días y de qué departamentos son los proveedores. Solo cuentan publicaciones sin agotar de cuentas activas. Si la base no responde, salen los textos fijos. Los adornos son las imágenes de `public/` (`xo.webp`, `lagos.webp`, `volcan.webp`) |
| Login | Kan saludando a la izquierda y la tarjeta «Con tu cuenta podés» a la derecha; en celular, Kan arriba en chico |
| Registro (`/unirse`) | En **dos pantallas**: primero se elige el perfil con dos tarjetas grandes (lo que gana cada uno, `app/unirse/_componentes/perfiles.ts`); después, los campos de ese perfil de dos en dos, con «Cambiar» para volver sin perder lo escrito. A la izquierda, Kan da un consejo para el campo que se está llenando (`ConsejosKan.tsx`); a la derecha, «Así te van a ver» se llena mientras se escribe (`VistaPrevia.tsx`). En celular, Kan va pegado arriba con alto fijo (si cambiara de alto, el formulario se movería bajo el dedo) y la vista previa al final |

---

## Administrador y recorrido completo (`web/`)

**Crear la cuenta de administrador** (registrarse como admin está prohibido a propósito):

```bash
cd web
npm run admin:crear     # pide correo, nombre y contraseña (no se muestra); usa DATABASE_URL de .env.local
```

Si el correo ya existe, ofrece convertir esa cuenta en administrador.

**Recorrido con capturas** (`web/pruebas/recorrido/recorrido.mjs`): Playwright abre el sitio en tamaño de teléfono y lo recorre como una persona: registro, publicar con fotos, editar, búsqueda, mapa, favoritos y alertas, pujas en vivo (Ably), campana, chat en vivo, cierre de la subasta, trato, calificación, comprobante, perfil público, dashboard, reportes (Excel y PDF), Kan, panel de admin (suspender con motivo, categorías), recuperar contraseña y Swagger.

```bash
cd web
npm run recorrido                                  # contra https://entrelazados.ericksv.com
RECORRIDO_URL=http://localhost:3000 npm run recorrido
```

| | |
|---|---|
| Cuentas | Temporales (`rec<fecha>-…@example.com`): un proveedor, dos emprendedores y un admin. Los correos se confirman en la base (a example.com no llegan los enlaces) |
| Limpieza | Al final, pase lo que pase, el admin temporal borra las cuentas por la API (con sus fotos de Blob y sus datos) y se borra a sí mismo |
| Resultado | Capturas `.jpg` y `resultado.json` en `web/pruebas/recorrido/salida/` (fuera de git) |
| Requisitos | `DATABASE_URL` de la misma base que la URL probada. Playwright fijo en 1.57.0: es la última versión con Chromium para macOS 13 |
| Ojo | Cuenta para el límite de 5 registros por hora por conexión: si se corre varias veces seguidas, los registros por formulario se anotan como "límite alcanzado" y las cuentas se crean en la base |

**Pruebas E2E** (`web/pruebas/e2e/`, `@playwright/test` 1.57.0), en un navegador de verdad y con tamaño de celular:
- **`flujos.spec.ts`, los 5 flujos clave:** el proveedor publica; dos emprendedores pujan (el segundo supera al primero); la subasta cierra y el trato se completa, se califica y se abre el comprobante; comprador y proveedor se escriben por el chat; un emprendedor edita su perfil.
- **`sesion-atras.spec.ts`:** con el botón Atrás, una página que el navegador guardó en memoria se recarga si se cerró la sesión o entró otra cuenta, y no recarga si la sesión es la misma; `/login` restaurado manda al inicio si hay sesión y borra la contraseña si no.
- **`paginas-error.spec.ts`:** una dirección que no existe responde 404 con el aviso en español, sin indexar, y el botón lleva a la portada.
- **`accesibilidad.spec.ts`:** pasa [axe](https://github.com/dequelabs/axe-core) (`@axe-core/playwright` 4.14.0, reglas WCAG 2.1 A y AA) por 12 páginas, en modo claro y oscuro. Las públicas son `/`, `/login`, `/unirse`, `/ayuda`, `/restablecer`, `/perfil-publico` y la 404; con sesión, `/inicio`, `/mercado`, `/perfil`, `/dashboard` y `/chat`. También revisa una conversación abierta del chat, la ventana de publicar con errores y una de confirmar. Falla con las infracciones graves (`critical` y `serious`); las menores solo las lista.
- **`avisos.spec.ts`:** en `/login` y `/unirse` cada error sale junto a su campo; las ventanas de confirmar se usan con el teclado (Escape cancela y el foco vuelve al botón); y si la sesión vence, `/login` lo explica.
- **`chat.spec.ts`:** buscar a alguien por su nombre y escribirle por primera vez; una conversación larga con *Ver anteriores* sin que salte; con la pestaña oculta no se consulta ni se marca "Visto"; y el aviso al pasarse del límite, sin perder el texto.
- **`ayudas.ts`:** crea las cuentas e inicia sesión, y lo comparten las dos.

Antes de empezar se vacía y se siembra la base de pruebas, y Playwright levanta `next start` en el puerto 3066. No dependen de Gemini, Ably ni Blob, así que el CI las corre en cada push (job "E2E (Playwright)", contra un Postgres desechable; si fallan, sube el informe y las trazas).

```bash
cd web
npm run build && npm run e2e      # usa PRUEBAS_DATABASE_URL de .env.local (nunca la de producción)
```

## Distancias por carretera

Cada persona puede marcar su negocio en el mapa de **Mi Perfil** (tocando el mapa o con la ubicación del aparato). Con eso el mercado muestra los kilómetros por carretera y el tiempo en carro entre quien mira y cada proveedor, y el radio de cercanía filtra con ese número.

- **Sin punto marcado** se usa la cabecera del departamento y la distancia se muestra como aproximada ("A unos 95 km…" o "En tu departamento").
- **Quién calcula:** [openrouteservice](https://openrouteservice.org) (datos de OpenStreetMap), desde el servidor (`web/lib/distancias.ts`). Recibe solo coordenadas, sin nombres. Lo calculado se guarda 90 días en `rutas_calculadas`.
- **Privacidad:** el punto se guarda con 4 decimales (≈ 11 m) y solo lo ven su dueño y el administrador; las demás personas reciben kilómetros enteros. Se puede cambiar 10 veces al día (`LIMITE_UBICACION`).
- **Respaldo:** sin `RUTAS_API_KEY`, si el servicio falla o si no hay camino (Islas del Maíz), se usa la línea recta y la página lo dice.

| Variable | Para qué |
|---|---|
| `RUTAS_API_KEY` | Llave de openrouteservice (cuenta en [account.heigit.org](https://account.heigit.org)). Se carga con `vercel env add RUTAS_API_KEY production --sensitive` |
| `RUTAS_API_URL` | Opcional: otra dirección del mismo servicio. Las pruebas usan una simulada (`web/pruebas/api/rutas-simuladas.mjs`) |

La columna `ofertas.distancia_simulada_km` (el número que antes escribía el proveedor) ya no se usa.

## Cuenta y privacidad

- **Páginas:** `/terminos` y `/privacidad` (`web/app/(legal)/`), enlazadas en el pie y en el registro. Se basan en la Ley 787 (datos personales) y la Ley 842 (consumidores) de Nicaragua. Son un borrador hecho sin abogado: falta que uno revise el registro de la base de datos (Ley 787, art. 22), los servicios con servidores en otros países (art. 14) y qué se conserva al eliminar una cuenta. La sección 6 de `/privacidad` (`#cookies`) explica la única cookie (`sesion`) y lo que se guarda en `localStorage`.
- **Aviso de cookies:** `web/componentes/AvisoCookies.tsx`, en todas las páginas desde `app/layout.tsx`. Solo informa (no hay cookies de publicidad ni de seguimiento, así que no pide permiso) y desaparece con «Entendido», que se guarda en `localStorage` (`entrelazados-aviso-cookies`) y sobrevive al cerrar sesión. Si cambia lo que se guarda, sube su `VERSION` para que vuelva a salir. Las pruebas E2E lo dan por leído (`storageState` en `playwright.config.ts`), menos `cookies.spec.ts`.
- **Al cambiar un texto** cambia `VERSION_LEGAL` en `web/lib/legal.ts`. Quien se registra debe marcar la casilla, y con la cuenta se guardan la versión y la fecha (`terminos_version`, `terminos_aceptados_en`). Si una cuenta no tiene la versión vigente, las páginas con sesión muestran en su lugar la pantalla de aceptación (`web/app/(sitio)/(con-sesion)/_componentes/AceptarTerminos.tsx`), también a los administradores. Solo frena las páginas, no la API. Los términos prometen avisar **antes** de un cambio: ese aviso previo no es automático, hay que enviarlo.
- **Eliminar mi cuenta** (`web/lib/eliminar-cuenta.ts`): borra lo que es solo de la persona y deja a nombre de «Cuenta eliminada» lo que también es de otras (tratos, mensajes, calificaciones y pujas de subastas cerradas). No se puede con tratos abiertos, con una subasta propia que tiene pujas o si va ganando una. El correo queda libre. Es distinto de eliminar un usuario desde `/admin`, que borra también los registros de la otra persona.
- **Verificación en dos pasos** (`web/lib/dos-pasos.ts`, reglas puras en `web/lib/dos-pasos-reglas.ts`): opcional para el público y **obligatoria para los administradores**. En Mi perfil cada persona elige cómo recibir el segundo código:
  - **App** (Google Authenticator, Authy, 1Password…): código TOTP de 6 dígitos (RFC 6238, implementado con `node:crypto` y probado con los vectores del RFC). Se activa escaneando un QR (`qrcode`) o escribiendo la clave, y confirmando con un código. Se acepta el código del momento y uno antes o después (relojes desfasados), y el mismo código no sirve dos veces (`usuarios.dos_pasos_ultimo_paso`).
  - **Correo**: un código de 6 dígitos cada vez que entra, que vence a los 10 minutos y deja de servir tras 5 intentos (`codigos_dos_pasos`, solo con hash). Solo se puede elegir si el correo está configurado.
  - Al activarla se entregan **8 códigos de respaldo** de un solo uso (`codigos_recuperacion`, con hash), que se ven una sola vez. Se pueden crear otros (los anteriores dejan de servir) con la contraseña.
  - **Al entrar**: `/api/login` revisa la contraseña y, con dos pasos, no abre la sesión: deja la cookie `dos_pasos` (`httpOnly`, `SameSite=Strict`, solo para `/api/login`, 10 minutos), un JWT firmado con **otra llave** derivada de `JWT_SECRET`, así que nunca pasa por sesión. `/api/login/codigo` recibe el código de la app, del correo o uno de respaldo y abre la sesión. Si la contraseña cambió mientras tanto, el desafío ya no sirve.
  - Activarla o desactivarla cierra las demás sesiones y avisa por correo. Desactivarla pide la contraseña y un código.
  - **Administradores:** mientras una cuenta de administrador no la tenga activa, `lib/sesion.ts` le quita todos los permisos (`esAdmin: false`, `dosPasosPendiente: true`; la API responde 403 con `dosPasosPendiente`) y las páginas con sesión muestran la pantalla para activarla (`_componentes/ActivarDosPasos.tsx`). No la pueden desactivar, solo crear códigos de respaldo nuevos. **Al desplegar este cambio, el administrador la activa en esa pantalla la primera vez que entre.**
  - **Soporte:** si alguien perdió el teléfono, el correo y los códigos, el administrador se la quita desde `/admin` (botón del candado abierto, `DELETE /api/admin/usuarios/:id/dos-pasos`). Se cierran sus sesiones y recibe un correo.
  - Eliminar la cuenta borra el secreto y los códigos. «Descargar mis datos» dice si está activa y con qué método, pero nunca incluye el secreto ni los códigos.
- **Al agregar una tabla o columna con datos personales,** súmala a `web/lib/eliminar-cuenta.ts`, a `web/lib/mis-datos.ts` y al texto de `/privacidad`.

| Variable | Para qué |
|---|---|
| `RESPONSABLE_NOMBRE`, `RESPONSABLE_DOMICILIO`, `RESPONSABLE_CORREO` | Quién responde por el sitio: **se publican** en `/terminos` y `/privacidad`, porque la ley lo pide. Si falta una, la página muestra «[Falta completar…]». Se leen al compilar: después de cambiarlas hay que volver a desplegar |

## Denuncias y bloqueos

- **Denunciar** (`web/lib/denuncias.ts`, `web/componentes/sitio/Denunciar.tsx`): motivos en `web/lib/denuncias-reglas.ts`; con «Otro» el detalle es obligatorio. El servidor guarda en `denuncias.copia` cómo era lo denunciado (la publicación, el perfil o los últimos 30 mensajes de la conversación), sacado de la base y nunca del navegador, así que sirve aunque después se edite o se borre. Una persona no puede tener dos denuncias pendientes sobre lo mismo (índice único parcial) ni enviar más de `LIMITE_DENUNCIAS` (10) al día. La persona denunciada no recibe aviso.
- **Revisar** en `/admin`, sección *Denuncias* (`_componentes/Denuncias.tsx`): las pendientes primero, cuántas personas denunciaron a esa cuenta y la copia. Se cierra como *Resuelta* o *Descartada* con una nota interna; a quien denunció le llega un aviso sin la decisión. Suspender la cuenta o retirar la publicación usa las rutas que ya existían. Un administrador no ve las denuncias contra su propia cuenta.
- **Bloquear** (`web/lib/bloqueos.ts`): `exigirSinBloqueo()` vale en los dos sentidos y la usan `/api/chat/enviar`, `solicitarCompra()` y `/api/pujas`. Los avisos automáticos de tratos y subastas no pasan por ahí, y lo ya empezado (tratos abiertos, pujas hechas) sigue. El buscador del chat no muestra a quien te bloqueó. A un administrador no se le puede bloquear.
- **Privacidad:** al eliminar una cuenta se borran sus bloqueos y sus denuncias revisadas; las pendientes esperan a la revisión y al cerrarlas se vacía la copia. El cron de cada hora vacía la copia y el detalle 6 meses después de revisarlas. *Descargar mis datos* incluye las denuncias que hice y a quién bloqueé, nunca quién me denunció o me bloqueó.

## Verificación con documentos

- **Proveedor** (`web/app/(sitio)/(con-sesion)/perfil/_componentes/Verificacion.tsx`): en *Mi perfil*, la tarjeta *Verificación* pide una foto de la cédula o el RUC y una selfie con el documento. Es **opcional**: sin ella se publica, se vende y se subasta igual. Las fotos se reducen en el navegador (1600 px) y el servidor revisa que sean JPG, PNG o WebP de hasta 5 MB. Como mucho `LIMITE_VERIFICACION` (3) envíos al día.
- **Dónde quedan** (`web/lib/verificacion.ts`, `web/lib/archivos-privados.ts`): en el Blob store **privado** (el mismo de las fotos del chat, carpeta `verificacion/`), sin dirección pública; en tu máquina y en las pruebas, en disco. En `verificaciones_antifraude` quedan el pathname de cada foto, `enviada_en`, `revisada_en`, `revisada_por` y `motivo_rechazo` (migración `0014`). Con `estado_final = 'Pendiente'` y `enviada_en` puesta, está esperando revisión.
- **Revisión** (`/admin`, sección *Verificaciones*, `_componentes/Verificaciones.tsx`): las pendientes primero, la más vieja arriba, con las dos fotos (`/api/admin/verificaciones/:id/foto/...`, solo administradores y sin caché), el RUC y el nombre comercial que escribió. *Verificar* o *Rechazar* con un motivo obligatorio; el proveedor recibe el resultado en la campana y por correo. Los administradores reciben un aviso cuando llega una nueva.
- **Privacidad**: las fotos se borran 30 días después de revisarlas (corrida de cada hora), al mandar otras y al eliminar la cuenta (también cuando la elimina un administrador). No entran en los respaldos semanales (`web/scripts/respaldar-fotos.mjs` salta `verificacion/`). *Descargar mis datos* trae el estado y el motivo, no las fotos. `/privacidad#verificacion` lo explica.
- Sin `BLOB_PRIVADO_READ_WRITE_TOKEN`, en Vercel la tarjeta dice que todavía no está disponible y la API responde 503.

## Pruebas de la API en Next.js

Las ~400 comprobaciones de integración de Express (`backend/pruebas/pruebas_api.js`) se portaron a
`web/pruebas/api/`, para validar Next.js + Postgres a medida que se migran las rutas.

| Archivo | Qué hace |
|---|---|
| `correr.mjs` | Vacía la base de pruebas, aplica las migraciones de Drizzle, siembra, levanta `next start` en el puerto 3055 y corre las secciones activas |
| `secciones.mjs` | Las 45 secciones en orden, cada una con `activa` y lo que `requiere` |
| `secciones/NN-*.mjs` | Una sección por archivo. Comparten estado en `ctx` (sesiones, IDs) |
| `contexto.mjs` | `api()`, `check()`, `seccion()` y `q()` (consulta directa a la base de pruebas) |
| `semilla.mjs` | Departamentos, `admin@prueba.com`, `antiguo@prueba.com` y `plano@prueba.com` (contraseña guardada en texto plano, para probar que ya no entra) |

**Correrlas** (desde `web/`):

```bash
npm run build && npm run test:api
PRUEBAS_SECCIONES=01,02 npm run test:api   # corre esas secciones aunque no estén activas
```

| Dónde | Base de pruebas |
|---|---|
| Tu máquina | Rama `pruebas` de Neon (sin vencimiento). Sus URLs van en `web/.env.local` como `PRUEBAS_DATABASE_URL` y `PRUEBAS_DATABASE_URL_UNPOOLED` |
| GitHub Actions | Contenedor `postgres:18` desechable (job "API en Next.js (Postgres)") |

El corredor **vacía** la base de pruebas en cada corrida. Por eso se niega a correr si `PRUEBAS_DATABASE_URL` es la misma base que `DATABASE_URL`.

**Activar una sección:** en la rama que porta sus rutas, cambia `activa: false` por `activa: true` en `secciones.mjs`.
El CI solo corre las activas, así que siempre está en verde, y el resumen muestra el avance (`secciones activas 34/34`).
Conviene activarlas en orden, porque cada sección usa datos que crearon las anteriores.

**El contrato:** las comprobaciones sobre el JSON de la API no se cambian al portar. Las páginas HTML esperan
los mismos nombres (`OfertaID`, `TituloMaterial`…), así que la ruta nueva debe devolverlos igual.
Lo único que se tradujo fue el SQL de `q()`. `q()` devuelve las filas con los nombres de MySQL y los booleanos como `1/0`, igual que `mysql2`.

Tres secciones cambiaron con la tecnología nueva: la 14 (cierre de subastas) usa `CIERRE_PEREZOSO=0` y cierra con la ruta del admin, en Vercel hay cierre perezoso más una corrida cada hora; la 24 (tiempo real) se reescribió para Ably y, sin `ABLY_API_KEY` (como en el CI), omite (⏭️) las comprobaciones de entrega y revisa que el permiso responda 503; y la 32 (sesión en cookie) y la 33 (encabezados de seguridad y CSP) son nuevas.

---

## Monitoreo

Dos cosas distintas: saber si el sitio **se cayó** y enterarse de los **errores** cuando sí responde.

### Caídas: UptimeRobot (externo)

Un sitio caído no se puede avisar a sí mismo. [UptimeRobot](https://uptimerobot.com) (plan gratis) consulta el sitio desde fuera y manda un correo cuando deja de responder y otro cuando vuelve. Se usan dos monitores:

- **Sitio**, cada 5 minutos, a `/robots.txt`. No toca la base, así que no gasta horas de Neon.
- **Base de datos**, cada 60 minutos, a `GET /api/salud` (503 si Neon no contesta). No se consulta más seguido: Neon (plan gratis) se apaga tras 5 minutos sin uso, y un monitor cada 5 minutos lo mantendría encendido todo el mes, unas 186 horas de cómputo contra 100 incluidas.

Configurarlo una vez:

1. Crear la cuenta en uptimerobot.com con el correo que debe recibir los avisos.
2. **New monitor** → tipo **HTTP(s)** → nombre «EntreLazados – sitio» → URL `https://entrelazados.ericksv.com/robots.txt` → intervalo **5 minutes** → en *Alert contacts* marcar ese correo → **Create monitor**.
3. Otro **New monitor** igual, con nombre «EntreLazados – base de datos», URL `https://entrelazados.ericksv.com/api/salud` e intervalo **60 minutes**.
4. Probar que los avisos llegan: crear un tercer monitor a una URL que no exista (por ejemplo `/api/no-existe`), esperar el correo y borrarlo.

### Errores del servidor (`web/lib/errores.ts`)

El log de Vercel se guarda poco tiempo en el plan Hobby. Por eso cada error que el servidor no esperaba (los que responden 500 genérico) se guarda también en la tabla `errores_servidor`:

- **De dónde salen:** `ruta()` y `conRespaldo()` (`web/lib/http.ts`) para la API, y `onRequestError` (`web/instrumentation.ts`) para las páginas, los Server Components y las Server Actions.
- **Agrupados:** el mismo error (método, ruta y mensaje sin ids ni números) suma `veces` en vez de crear filas (`web/lib/errores-reglas.ts`). Antes de guardarlos se tapan correos, tokens y conexiones.
- **Aviso:** la corrida de cada hora (`/api/cron/cerrar-subastas`) manda **un** correo a las cuentas de administrador con los errores nuevos: ruta, veces y la primera línea del mensaje, nunca la pila. Sin correo configurado, va al log.
- **En `/admin`**, sección «Errores del servidor» (`#errores`): abiertos y resueltos, con la pila desplegable y el botón «Marcar como resuelto». Si un error resuelto vuelve a pasar, se reabre y se avisa otra vez. Los resueltos hace más de 90 días se borran solos.
- Si la base tampoco responde, el error queda solo en el log (`registrarError` nunca lanza y espera 3 s como máximo).

## Respaldos

Neon, en el plan gratis, guarda solo **6 horas** de historial, y las fotos de Vercel Blob no tienen copia. Por eso `.github/workflows/respaldo.yml` hace un respaldo **cada domingo a las 3:00 a. m.** (hora de Managua). También se puede correr a mano en Actions → Respaldo semanal → *Run workflow*, o con `gh workflow run respaldo.yml`.

| Paso | Qué hace |
|---|---|
| Base | `pg_dump --format=custom` de producción con un usuario de **solo lectura** |
| Fotos | `web/scripts/respaldar-fotos.mjs` baja todo lo de los dos Blob stores: `publico/` (`entrelazados-fotos`: publicaciones y perfiles) y `privado/` (`entrelazados-chat`), con `fotos.json` como índice. Los documentos de la verificación (`verificacion/`) no se respaldan |
| Prueba | Restaura el dump en un Postgres 18 desechable con `--exit-on-error`. Si falla, el workflow queda en rojo y GitHub avisa por correo |
| Cifrado | Empaqueta todo y lo cifra con [age](https://age-encryption.org) con la llave pública del proyecto |
| Guardado | Artefacto `respaldo-AAAA-MM-DD`, 90 días |

> **El repositorio es público**: cualquier persona con cuenta de GitHub puede bajar un artefacto. Por eso el respaldo **solo** se sube cifrado, y el log muestra cantidades, nunca datos ni rutas. Sin la llave privada, el archivo no sirve de nada.

### Configurarlo (una sola vez)

1. **Llave.** En tu Mac: `brew install age`, luego `age-keygen -o entrelazados-respaldo.txt`.
   - El archivo es la **llave privada**: guárdalo en tu gestor de contraseñas y fuera del repo. Si se pierde, los respaldos no se pueden abrir.
   - La línea `# public key: age1…` es la pública. Va como **variable** de GitHub `RESPALDO_LLAVE_PUBLICA` (Settings → Secrets and variables → Actions → *Variables*).
2. **Usuario de solo lectura en Neon producción.** En el SQL Editor de Neon (rama `production`), con una contraseña larga al azar:
   ```sql
   CREATE ROLE respaldo WITH LOGIN PASSWORD '<contraseña>';
   GRANT pg_read_all_data TO respaldo;
   ```
   Se crea con SQL y no desde la consola de Neon, porque los roles de la consola reciben permisos de administrador.
3. **Secretos de GitHub** (*Secrets*):
   - `RESPALDO_DATABASE_URL`: `postgresql://respaldo:<contraseña>@<host SIN -pooler>/neondb?sslmode=require`.
   - `BLOB_READ_WRITE_TOKEN` y `BLOB_PRIVADO_READ_WRITE_TOKEN`: los mismos de Vercel (Storage → cada store → `.env.local`).

Si falta algo, el primer paso del workflow dice qué.

> GitHub apaga los workflows programados de un repo público tras **60 días sin commits**. Si pasa, Actions → Respaldo semanal → *Enable workflow*.

### Restaurar

1. Baja el artefacto (Actions → la corrida → *Artifacts*, o `gh run download <id>`) y descífralo:
   ```bash
   age --decrypt --identity entrelazados-respaldo.txt --output respaldo.tar respaldo-AAAA-MM-DD.tar.age
   mkdir respaldo && tar -xf respaldo.tar -C respaldo
   ```
2. **Base.** Nunca encima de producción. Crea una rama nueva en Neon (por ejemplo `restaurado`), revisa los datos ahí y solo después decide si se promueve:
   ```bash
   pg_restore --no-owner --no-acl --clean --if-exists --dbname "<conexión de la rama nueva, sin pooler>" respaldo/base.dump
   ```
3. **Fotos.** Primero muestra cuántas subiría; con `--subir` las sube con su misma ruta, así las URL guardadas en la base siguen sirviendo. Usa el token del store de destino:
   ```bash
   cd web
   BLOB_READ_WRITE_TOKEN=… node scripts/restaurar-fotos.mjs ../respaldo/fotos publico
   BLOB_READ_WRITE_TOKEN=… node scripts/restaurar-fotos.mjs ../respaldo/fotos publico --subir
   BLOB_PRIVADO_READ_WRITE_TOKEN=… node scripts/restaurar-fotos.mjs ../respaldo/fotos privado --subir
   ```
   Si el store es nuevo, su dominio cambia (`<id>.public.blob.vercel-storage.com`). Las fotos de las publicaciones y de perfil guardan la URL completa, así que hay que actualizarlas en la base. Las del chat guardan solo la ruta y no cambian.

---

## Despliegue en Azure (versión anterior, ya no se usa)

> La VM de la escuela venció y el sitio ahora corre en Vercel (ver [Next.js en Vercel](#nextjs-en-vercel-web)). Esta sección queda como referencia de la versión Express y se archiva al cerrar la migración.

| | |
|---|---|
| Servidor | VM Ubuntu 24.04 en Microsoft Azure |
| Carpeta | `~/entrelazados` (clon de este repositorio) |
| Proceso | PM2, proceso `0`, puerto `3000` |
| Base de datos | MySQL en la misma VM (`entrelazadosdb`, usuario `entrelazados_app`) |
| Puertos abiertos | 22 (SSH) y 3000 (web), en el NSG de Azure y en `ufw` |

### Actualizar producción

```bash
ssh <usuario>@57.156.69.249
cd ~/entrelazados
git pull
cd backend && npm install          # solo si cambiaron las dependencias
pm2 restart 0 --update-env
pm2 logs 0 --lines 30              # revisar que arrancó bien
```

Si un cambio trae un archivo nuevo en `sql/`, aplícalo antes de reiniciar (el usuario `entrelazados_app` no tiene permiso para cambiar tablas, por eso se usa `sudo mysql`):

```bash
sudo mysql entrelazadosdb < backend/sql/<archivo>.sql
```

Los pasos exactos para pasar a cada versión están en [`backend/scripts/LEEME.md`](backend/scripts/LEEME.md).

### Respaldos (VM)

Los respaldos de la versión actual están en [Respaldos](#respaldos). En la VM, `backend/scripts/respaldo.sh` guarda cada día la base de datos y las fotos en `~/respaldos/entrelazados` y conserva 7 días. Cómo programarlo con `cron` y cómo restaurar: [`backend/scripts/LEEME.md`](backend/scripts/LEEME.md).

> Las fotos viven en `backend/entrelazados-api/uploads/` en la VM: `git pull` no las toca, pero si se pierde la VM solo quedan las de los respaldos.

---

## Flujo de trabajo con git

- **`master`** es la rama principal y todavía tiene la app anterior (Express + MySQL). Solo recibe correcciones urgentes, siempre por *pull request*.
- **`migracion-nextjs`** es la rama de larga duración donde se convierte la app a Next.js (ver [ROADMAP](ROADMAP.md)). **Vercel publica el sitio desde esta rama.** Se cierra cuando todo esté convertido y revisado.
  - Nadie hace *push* directo: cada pieza se trabaja en una rama corta **`nextjs/<tema>`** (por ejemplo `nextjs/proyecto-base`, `nextjs/pagina-login`) que sale de `migracion-nextjs` y vuelve por *pull request* con **squash** (un commit por pieza).
  - Cuando algo entra a `master`, se abre un *pull request* `master → migracion-nextjs` para mantenerlas sincronizadas.
  - Para cerrarla: *pull request* `migracion-nextjs → master` con **merge commit** (conserva la historia), etiqueta `v2.0` y se borra la rama. La lista de lo que debe estar terminado está en el ROADMAP.
- `master` y `migracion-nextjs` están protegidas: exigen *pull request* y las pruebas en verde.
- La rama `main` ya no se usa (la versión 14 se mezcló a `master` en el PR #14).
- Antes de subir cambios en `web/`, corre `npm run lint`, `npm run tipos` y `npm run test:api` (y `npm run e2e` si tocaste una página). Para el backend viejo, mira `backend/pruebas/LEEME.md`. Al subirlos, GitHub Actions las vuelve a correr; revisa que el *pull request* tenga ✅ antes de mezclarlo.
- Si agregas o cambias una ruta, actualiza `web/docs/openapi.yaml`: la sección 12 de las pruebas de la API avisa si una ruta de `app/api/` no está documentada.

---

## Autor

**Erick Sarria** · [@ericksarria07](https://github.com/ericksarria07)
