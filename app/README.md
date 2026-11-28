# Taller al Día · aplicación (Entrega 1)

Proceso principal **«recibir una bicicleta»** con cuentas por rol.

**Publicada en** <https://taller-al-dia-1.onrender.com> (plan gratuito: la primera carga puede tardar cerca de un minuto).

| Requisito | Qué hace |
|---|---|
| **RF-019** | Inicio de sesión; roles Recepción, Mecánico y Propietario; el propietario crea, desactiva y reactiva cuentas y cambia contraseñas. |
| **RF-001** | Registra cliente, bicicleta, cómo llega y trabajo solicitado; crea la orden con folio en estado «Recibida»; si el teléfono ya existe, ofrece el cliente registrado. En celular, una flecha arriba sale del formulario sin guardar. |
| **RF-021** | Logo provisional (bicicleta con llave) en el inicio de sesión, el encabezado, la pestaña del navegador y el acceso directo del celular. Estaba previsto para la Entrega 6; el líder lo adelantó el 27 nov. En la aplicación va sin recuadro: negro en tema claro y blanco en el oscuro. |

**Tema claro y oscuro:** la aplicación sigue el modo del dispositivo. El tema oscuro usa los mismos tonos café sobre
fondos cálidos, y como la página declara los dos temas, el navegador ya no la oscurece por su cuenta (27 nov 2026).

**No incluye** (entregas posteriores): presupuestos, asignación, búsqueda (RF-007), pantallas del mecánico, inventario,
cobro ni estadísticas. La lista de órdenes es sencilla, solo para consultar lo registrado.

## Cómo está hecha

Node.js 22 o posterior, sin framework; única dependencia: [`pg`](https://node-postgres.com/). Base de datos PostgreSQL
(Supabase). Interfaz en HTML, CSS y JavaScript sin compilar.

```
src/       servicio: valida sesión, permisos y datos en cada solicitud
public/    interfaz
sql/       tablas y restricciones
scripts/   preparar la base y crear la cuenta del propietario
certs/     certificado raíz público de Supabase
test/      pruebas del servicio y recorrido en navegador
```

## Probar

Requiere Docker (imagen `postgres:17-alpine`). El recorrido en navegador requiere además `chromium` e internet para las
fuentes. Las dos órdenes usan una base temporal que se borra al terminar; **nunca** la de `.env`.

```sh
cd app
npm install
npm test                  # servicio: validaciones, permisos, sesiones y folios
npm run prueba-navegador  # proceso completo en tamaño de computadora y de celular
```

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
npm run preparar-bd     # crea las tablas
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
nuevo falla al buscar las columnas que todavía no existen.
No se necesita ninguna API key de Render ni de Supabase.

El plan gratuito se duerme tras un rato sin visitas: **abra la página un par de minutos antes** de grabar o mostrarla.
Supabase gratuito pausa el proyecto tras una semana sin actividad; se reactiva desde su panel.

> **Probado el 26 nov 2026 contra Supabase** (plan gratuito, Session pooler): `preparar-bd` creó las tablas con la
> conexión cifrada y el certificado verificado. El mismo día se publicó en Render y se comprobó, sin iniciar sesión,
> que responde, consulta la base y exige sesión.

## Seguridad

- Contraseñas con `scrypt` y sal; nunca se guardan ni se registran en claro.
- Tres intentos fallidos bloquean ese nombre de usuario 15 minutos, exista o no (M15-3).
- Sesión en cookie `HttpOnly`, `SameSite=Strict` (y `Secure` en producción). Se cierra tras **15 minutos sin
  actividad en una computadora** y **7 días en un celular Android** (PEN-005, M15-4). El plazo se fija al iniciar
  sesión según el navegador: solo un celular Android («Android» y «Mobile») recibe 7 días; la computadora de recepción,
  una tableta o cualquier otro equipo reciben 15 minutos. En computadora, la interfaz regresa sola al inicio de sesión
  al vencer el plazo, para no dejar datos a la vista; escribir o tocar la pantalla cuenta como actividad.
- El servicio revisa rol y datos en cada solicitud; la interfaz solo refleja permisos.
- Consultas parametrizadas, texto insertado sin interpretar HTML, política de contenido estricta.
- Tablas en un esquema que la API pública de Supabase no expone, con RLS activado.

## Decisiones que el SRS no fija

| Tema | Lo que hace la aplicación |
|---|---|
| Quién administra usuarios (PER-013) | Solo el propietario: crea, desactiva, reactiva y restablece contraseñas. **Confirmado por Óscar** (M15-2). |
| Propia cuenta | Nadie puede desactivar su propia cuenta; así siempre queda un propietario activo. Supuesto por validar. |
| Reactivar y cambiar contraseñas | Funciones nuevas respecto a RF-019: aprobadas por el líder (26 nov) y confirmadas por Óscar (M15-2, 27 nov). |
| Duración de la sesión (PEN-005) | 15 minutos sin actividad en computadora y 7 días en celular Android (M15-4). Cómo se reconoce cada equipo: decisión del líder (27 nov). |
| Nombre de usuario | 3 a 30 letras sin acentos, números, punto, guion o guion bajo. |
| Contraseña | De 8 a 200 caracteres. |
| Nombre de la persona usuaria | Hasta 100 caracteres. |
| Rodada | Hasta 10 caracteres. |
| Folio | `ORD-` y consecutivo desde 1001. |
| Teléfono repetido | Se ofrece el cliente; si es otra persona, se puede registrar otro con el mismo teléfono. |
| Intentos de inicio de sesión | **3 seguidos** y luego bloqueo de **15 minutos**, confirmados por Óscar (M15-3). Lo quitan el propietario al cambiar la contraseña o reactivar, y `npm run propietario`. Cualquiera que conozca un usuario puede provocar el bloqueo temporal. |
| Auditoría | Se guarda, pero todavía no hay pantalla para consultarla. |

## Autoría

Los requisitos, las decisiones y los prototipos en que se basa esta aplicación son trabajo del **Equipo V (502-B)**.
El **código, las pruebas y este README los escribió principalmente Claude** (Anthropic, Claude Code) el 26 de noviembre
de 2026, por decisión del líder del equipo, que debe revisarlo junto con el equipo. Claude también diseñó las pantallas
nuevas de esta entrega. El 27 de noviembre, a pedido del líder, Claude cambió la duración de la sesión según M15-4,
quitó el recuadro del logo y diseñó el tema oscuro.

La imagen del logo provisional la generó Esteban de Jesús Santiago Torres con ChatGPT (OpenAI). Claude le quitó el fondo
y sacó de ella el logo y los íconos de `public/`.
