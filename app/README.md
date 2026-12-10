# Taller al Día · aplicación (Entrega 1 y Entrega 2 final)

Sistema de gestión del taller de bicicletas de Óscar Ramírez: **recibir → presupuestar → reparar → cobrar → entregar**,
con cuentas por rol (Recepción, Mecánico y Propietario).

**Publicada en** <https://taller-al-dia-1.onrender.com> (plan gratuito: la primera carga puede tardar cerca de un minuto).
**La dirección muestra la Entrega final (RF-001 a RF-021)**: el código de `app/` publicado es el del commit `cf7c56a`
(1 dic 2026) y el `app.js` de Render coincide con el del repositorio (comprobado el 6 dic 2026).

## Qué hace

| Requisito | Qué hace |
|---|---|
| **RF-019** | Inicio de sesión; roles Recepción, Mecánico y Propietario; el propietario crea, desactiva y reactiva cuentas y cambia contraseñas. |
| **RF-001** | Registra cliente, bicicleta, cómo llega y trabajo solicitado; crea la orden con folio en «Recibida»; si el teléfono ya existe, ofrece el cliente registrado. |
| **RF-002** | Catálogo de servicios con precio base de mano de obra y piezas sugeridas. Óscar lo edita; Recepción lo consulta. Cambiarlo no altera presupuestos guardados. |
| **RF-003** | Presupuesto por versiones con mano de obra (del catálogo o libre) y refacciones (del inventario, especiales o del cliente). Un presupuesto pendiente se puede modificar; si dos personas lo editan a la vez, gana la primera (ERR-008). |
| **RF-004** | Autorización de precios (RN-019): si Recepción cambia un precio del catálogo o del inventario, agrega mano de obra libre o una pieza especial, el presupuesto queda «por autorizar» y no se puede registrar la respuesta del cliente hasta que Óscar lo autorice (ERR-009). Lo que guarda Óscar ya va autorizado. |
| **RF-005** | Respuesta del cliente: aceptado → En reparación (o Esperando refacción si falta existencia, sin descontar nada); inicial rechazado → Cancelada por devolver, sin cobro; adicional rechazado → sigue En reparación con lo aprobado. |
| **RF-006** | Óscar asigna o cambia al mecánico responsable (uno por orden) desde la orden o desde «Personal», que muestra la carga de cada mecánico. El historial guarda anterior, nuevo, quién y cuándo. |
| **RF-007** | Búsqueda solo por folio, parte del nombre (sin importar acentos) o teléfono (al menos 3 dígitos). Filtros: abiertas, listas para entregar, todas. |
| **RF-008** | Vista del mecánico (pensada para celular): solo sus órdenes abiertas, sin precios, pagos ni datos del cliente; la orden de otro mecánico responde como inexistente. Bitácora con autor y fecha para todos los roles. |
| **RF-009** | Presupuesto adicional: hereda sin cambios las líneas ya aprobadas y agrega lo nuevo; el trabajo nuevo no se hace hasta que el cliente acepte. |
| **RF-010** | Al terminar, el mecánico confirma las piezas usadas: vienen marcadas las del presupuesto y puede agregar otras del inventario. Se descuentan **una sola vez**, con clave de operación; si falta existencia no se descuenta nada y la orden queda Esperando refacción. |
| **RF-011 · RF-012** | Inventario por variante (artículo + medidas), con existencia que nunca queda negativa, unidad, mínimo opcional, precio de venta (CAM-004) y marca **FICTICIO**. Historial de movimientos que no se borra. |
| **RF-013** | Llegada de pieza: Óscar registra la entrada; si era para una orden en espera, la orden vuelve a En reparación. Aviso de reposición solo si la variante tiene mínimo (PEN-001 sigue abierto: sin mínimo no hay aviso). |
| **RF-014** | Corrección de consumo: el mecánico la solicita con motivo; Óscar la aprueba (se aplica una sola vez, con clave) o la rechaza. El movimiento original se conserva. |
| **RF-015** | Pagos en efectivo o transferencia, de un centavo hasta el saldo. Anticipo, abono o liquidación según el momento. Saldo = total del último presupuesto aceptado − pagos guardados. |
| **RF-016** | Entrega solo con saldo cero y sin pagos «por comprobar» (ERR-004, ERR-005). |
| **RF-017** | Cancelación con motivo, desde cualquier estado antes de Entregada. No borra nada, no devuelve piezas ni anula pagos; si hubo presupuesto aceptado, piezas o pagos, queda «en revisión de Óscar» hasta que él registre la resolución. La bicicleta queda «por devolver» hasta registrar la devolución. |
| **RF-018** | Estadísticas para Óscar: ingresos y trabajos terminados por semana (lunes a domingo, Ciudad de México) y pendientes por estado (SUP-004). |
| **RF-020** | Avisos de guardado: si la respuesta de un pago, una confirmación de piezas, una entrada o una aprobación de corrección no llega, la operación queda «por comprobar» con botones **Comprobar** (pregunta al servicio por su clave) y **Reintentar** (misma clave: nunca duplica). |
| **RF-021** | Logo provisional en todas las pantallas, la pestaña del navegador y el acceso directo del celular; negro en tema claro y blanco en el oscuro. |

Además: bandeja **«Pendientes»** de Óscar (precios por autorizar, correcciones, cancelaciones en revisión, órdenes sin
mecánico y avisos de reposición) y pantalla de **auditoría** (quién hizo qué y cuándo; nunca guarda contraseñas).

**Menú.** Recepción: Reparaciones, Inventario y Servicios. Óscar en computadora: todo en el menú lateral; en el
celular, Reparaciones, Pendientes e Inventario abajo, y lo demás en «Más». El mecánico no tiene menú: entra directo a
sus órdenes.

**Tema claro y oscuro:** la aplicación sigue el modo del dispositivo; el navegador no la oscurece por su cuenta.

## Cómo está hecha

Node.js 22 o posterior, sin framework; única dependencia: [`pg`](https://node-postgres.com/). Base de datos PostgreSQL
(Supabase). Interfaz en HTML, CSS y JavaScript sin compilar.

```
src/       servicio: valida sesión, permisos, propiedad, datos y transiciones en cada solicitud
public/    interfaz
sql/       001 (Entrega 1) y 002 (Entrega 2): tablas, restricciones y disparadores; se aplican en orden
scripts/   preparar la base y crear la cuenta del propietario
certs/     certificado raíz público de Supabase
test/      pruebas del servicio (api.test.js, entrega2.test.js) y recorrido en navegador (navegador.mjs)
```

Integridad en la base, no solo en el código: existencia `>= 0`, folio y clave de operación únicos, versiones aceptadas
o rechazadas inmutables y movimientos, pagos, asignaciones y bitácora que no se pueden editar ni borrar (disparadores).
Las operaciones que mueven dinero o inventario bloquean la orden y las variantes en una sola transacción.

## Probar

Requiere Docker (imagen `postgres:17-alpine`). El recorrido en navegador requiere además `chromium` e internet para las
fuentes. Las dos órdenes usan una base temporal que se borra al terminar; **nunca** la de `.env`.

```sh
cd app
npm install
npm test                  # servicio: 85 pruebas, incluye CA-001 a CA-023
npm run prueba-navegador  # 32 pasos en computadora y celular, incluye CP-023 y CA-024
```

Resultado al 1 dic 2026, repetido el 6 dic 2026 sobre `cf7c56a`: **85 de 85** pruebas del servicio y **32 de 32** pasos en
navegador pasan. Son pruebas
automáticas escritas por Claude; las pruebas de aceptación con el equipo y con Óscar se registran aparte.

`npm run prueba-navegador` simula la pérdida de una respuesta: el servicio guarda el pago, pero el navegador no recibe
la respuesta. Así se comprueba que queda «por comprobar», que Comprobar encuentra el pago y que Reintentar no lo duplica.

## Publicar (Supabase y Render, planes gratuitos)

Las contraseñas y la cadena de conexión **no se escriben en el chat ni se suben al repositorio**.

### 1. Base de datos en Supabase
1. Cree un proyecto y guarde la contraseña de la base.
2. Botón **Connect** → copie la cadena **Session pooler** (funciona por IPv4, que es lo que usa Render).
3. En su computadora, copie `.env.example` como `.env` y llene `DATABASE_URL`. Si la contraseña tiene símbolos como
   `@ # / : ?`, cámbiela por una de letras y números.

La conexión va cifrada y se verifica con `certs/supabase-ca.crt`, el certificado raíz **público** de Supabase (no es un
secreto).

```sh
npm run preparar-bd     # crea o actualiza las tablas (se puede repetir sin riesgo)
npm run propietario     # crea la cuenta de Óscar; pide los datos y repite la pregunta si algo no sirve
npm run local           # prueba en http://localhost:3100
```

Si Óscar olvida su contraseña, `npm run propietario` con el mismo usuario la restablece.

### 2. Servicio en Render
El código tiene que estar en GitHub. En Render: **New → Web Service**, elija el repositorio y capture:

| Campo | Valor |
|---|---|
| Name | el que quiera en la dirección `nombre.onrender.com` |
| Region | Virginia (US East), cerca de la base de datos en `us-east-1` |
| Branch | `main` |
| Root Directory | `app` |
| Build Command | `npm ci` |
| Start Command | `npm start` |
| Instance Type | Free |
| Health Check Path | `/salud` |
| Environment → `NODE_ENV` | `production` |
| Environment → `DATABASE_URL` | la misma cadena Session pooler de su `.env` |

Revise en el registro de compilación que use Node 22 o posterior; si no, agregue la variable `NODE_VERSION` = `22`.

### 3. Actualizar
Render publica cada push a `main`, pero **no** cambia la base de datos. Si cambió algo en `sql/`, primero ejecute en su
computadora `npm run preparar-bd` (se puede repetir sin riesgo) y **después** haga el push. Si se sube antes, el servicio
nuevo falla al buscar las tablas que todavía no existen. **La Entrega 2 agrega `sql/002_entrega_2.sql`**: hay que
correr `npm run preparar-bd` antes de subirla. Lo nuevo no toca las órdenes ni las cuentas que ya existen.
No se necesita ninguna API key de Render ni de Supabase.

El inventario y el catálogo empiezan vacíos: Óscar (o el equipo, con datos marcados **FICTICIO**) los captura desde
la aplicación. Para borrar después los datos de prueba hay que hacerlo desde el panel de Supabase, porque la base no
deja borrar órdenes, pagos ni bitácora desde la aplicación.

El plan gratuito se duerme tras un rato sin visitas: **abra la página un par de minutos antes** de grabar o mostrarla.
Supabase gratuito pausa el proyecto tras una semana sin actividad; se reactiva desde su panel.

> **Probado el 26 nov 2026 contra Supabase** (plan gratuito, Session pooler): `preparar-bd` creó las tablas con la
> conexión cifrada y el certificado verificado. El mismo día se publicó en Render y se comprobó, sin iniciar sesión,
> que responde, consulta la base y exige sesión. La Entrega 2 se aplicó a Supabase y se publicó el 1 dic 2026.

## Seguridad

- Contraseñas con `scrypt` y sal; nunca se guardan ni se registran en claro.
- Tres intentos fallidos bloquean ese nombre de usuario 15 minutos, exista o no (M15-3).
- Sesión en cookie `HttpOnly`, `SameSite=Strict` (y `Secure` en producción). Se cierra tras **15 minutos sin
  actividad en una computadora** y **7 días en un celular Android** (PEN-005, M15-4). Solo un celular Android
  («Android» y «Mobile») recibe 7 días; la computadora de recepción, una tableta o cualquier otro equipo reciben 15
  minutos. En computadora, la interfaz regresa sola al inicio de sesión al vencer el plazo.
- El servicio revisa sesión, rol, propiedad, datos y estado en cada solicitud, en el orden del SRS; la interfaz solo
  refleja permisos. Lo que el mecánico no debe ver (precios, pagos, cliente) no sale del servicio.
- Consultas parametrizadas, texto insertado sin interpretar HTML, política de contenido estricta.
- Tablas en un esquema que la API pública de Supabase no expone, con RLS activado.

## Decisiones que el SRS no fija

| Tema | Lo que hace la aplicación |
|---|---|
| Quién administra usuarios (PER-013) | Solo el propietario: crea, desactiva, reactiva y restablece contraseñas. **Confirmado por Óscar** (M15-2). |
| Propia cuenta | Nadie puede desactivar su propia cuenta; así siempre queda un propietario activo. Supuesto por validar. |
| Duración de la sesión (PEN-005) | 15 minutos sin actividad en computadora y 7 días en celular Android (M15-4). Cómo se reconoce cada equipo: decisión del líder (27 nov). |
| Intentos de inicio de sesión | **3 seguidos** y luego bloqueo de **15 minutos**, confirmados por Óscar (M15-3). |
| **Precio de las refacciones (CAM-004)** | El SRS no daba precio a las piezas del inventario. Decisión del líder (1 dic 2026): cada variante tiene un **precio de venta** que el presupuesto propone; si Recepción lo cambia, queda por autorizar como la mano de obra. Está en el SRS v0.4 (DAT-007) y Óscar lo confirmó el 7 dic 2026 (M19). |
| **Piezas que confirma el mecánico** | Vienen marcadas las del presupuesto aceptado y puede agregar otras del inventario («registra lo que realmente utilizó», M3-7). Decisión del líder (1 dic 2026). Lo que se cobra sigue siendo lo del presupuesto. |
| Sin existencia al terminar | No se descuenta nada, la orden pasa a Esperando refacción con lo que falta y el mecánico ve el aviso; al llegar la pieza vuelve a En reparación. |
| CA-020 | El SRS espera «En reparación» tras anticipo y piezas, pero las piezas solo se descuentan al terminar (Lista para entregar). La prueba usa una orden Lista para entregar; el resto del criterio se cumple igual. **Corregir el texto de CA-020 en el SRS.** |
| Pagos | De $0.01 hasta el saldo, solo con presupuesto aceptado. Tipo: liquidación si deja el saldo en cero; abono si la orden ya está Lista para entregar; anticipo en otro caso. Supuesto por validar. |
| «Por comprobar» (SUP-010) | Se guarda en el navegador donde ocurrió (por cuenta). En ese navegador, Entregar queda bloqueado si hay un pago de esa orden por comprobar; en cualquier equipo, el servicio exige saldo cero. Supuesto por validar. |
| Corrección de consumo | Solo el mecánico responsable de la orden; ajuste distinto de cero y no mayor que lo registrado; una solicitud pendiente por movimiento. |
| Cancelación | Va a revisión de Óscar si hubo presupuesto aceptado, piezas o pagos. Óscar la cierra escribiendo la resolución (por ejemplo, cómo se devolvió el anticipo); la aplicación no registra devoluciones de dinero. |
| Variantes del inventario | Una variante = artículo + medidas (FUE-003 r5, M6-4); no se repite. Unidad: pieza, o ml para el lubricante. La existencia inicial queda como movimiento de entrada. La lista completa de artículos sigue pendiente (PEN-003). |
| Búsqueda | Nombre: al menos 2 letras; teléfono: al menos 3 dígitos; folio con o sin guion. |
| Límites | Hasta 40 líneas por presupuesto, 20 piezas sugeridas por servicio, cantidades enteras de 1 a 10 000, montos hasta $99 999 999.99. |
| Estadísticas | Últimas 8 semanas; ingresos por fecha del pago guardado (incluye anticipos); terminados = órdenes entregadas en la semana (SUP-004). |
| Nombre de usuario | 3 a 30 letras sin acentos, números, punto, guion o guion bajo. Contraseña de 8 a 200 caracteres. |
| Folio | `ORD-` y consecutivo desde 1001. |
| Teléfono repetido | Se ofrece el cliente; si es otra persona, se puede registrar otro con el mismo teléfono. |

## Autoría

Los requisitos, las decisiones y los prototipos en que se basa esta aplicación son trabajo del **Equipo V (502-B)**.
El **código, las pruebas y este README los escribió principalmente Claude** (Anthropic, Claude Code), por decisión del
líder del equipo, que debe revisarlo junto con el equipo: la Entrega 1 el 26 y 27 de noviembre de 2026 y la Entrega 2
(RF-002 a RF-018, RF-020 y el resto de RF-021) el 1 de diciembre de 2026. Claude también diseñó las pantallas de la
aplicación. Las decisiones de esta entrega que el SRS no fijaba (CAM-004 y las piezas del mecánico) las tomó el líder.

La imagen del logo provisional la generó Esteban de Jesús Santiago Torres con ChatGPT (OpenAI). Claude le quitó el fondo
y sacó de ella el logo y los íconos de `public/`.
