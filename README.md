<p align="center">
  <img src="app/public/icono-192.png" alt="Logo de Taller al Día: una bicicleta de montaña y una llave" width="120">
</p>

<h1 align="center">Taller al Día</h1>

<p align="center">
  Sistema de gestión para un taller de bicicletas:<br>
  <b>recibir → presupuestar → reparar → cobrar → entregar</b>
</p>

<p align="center">
  <a href="https://taller-al-dia-1.onrender.com"><b>Abrir la aplicación</b></a> ·
  <a href="Documents/Reporte_Taller_al_Dia.pdf">Reporte de la entrega final</a> ·
  <a href="Documents/SRS_Taller_al_Dia.pdf">SRS v0.4</a> ·
  <a href="app/README.md">Detalle técnico</a>
</p>

> **Proyecto escolar** de la materia **Ingeniería de Software** · Universidad Tecnológica de la Mixteca ·
> Grupo 502-B · **Equipo V** · Docente: Mario Alberto Moreno Rocha.
> El cliente, Óscar Ramírez, es un personaje simulado del curso; sus mensajes llegan por Slack.

Taller al Día lleva cada bicicleta desde que llega al mostrador hasta que se entrega: presupuestos con versiones,
autorización de precios por el dueño, un mecánico responsable por orden, inventario que nunca queda en negativo,
cobros que no se duplican aunque se pierda la conexión y entrega solo con saldo en cero. Funciona en el navegador,
en computadora y en celular Android.

## Contenido

- [Estado](#estado)
- [Qué hace](#qué-hace)
- [Probar la aplicación publicada](#probar-la-aplicación-publicada)
- [Instalar en su computadora](#instalar-en-su-computadora)
- [Pruebas](#pruebas)
- [Estructura del repositorio](#estructura-del-repositorio)
- [Pendientes conocidos](#pendientes-conocidos)
- [Entregas](#entregas)
- [Equipo V · 502-B](#equipo-v--502-b)
- [Autoría](#autoría)

## Estado

| | |
|---|---|
| **Entrega** | Final, «3. Entregar y demostrar» (10 dic 2026). Versión identificada con la etiqueta **`entrega-final`**. |
| **Alcance** | Completo: **RF-001 a RF-021** del SRS v0.4, aprobado por el cliente el 3 nov 2026 (minuta de alcance). |
| **Aplicación** | Publicada en <https://taller-al-dia-1.onrender.com>. El código de `app/` es el del commit `cf7c56a` (1 dic 2026); después solo cambió su README. |
| **Pruebas** | 85 de 85 del servicio y 32 de 32 en navegador (repetidas el 10 dic 2026), 60 casos manuales con el resultado esperado y usabilidad con 3 personas: 18 de 18 tareas sin ayuda. |
| **Cliente** | Óscar aceptó la autorización de precios desde el celular (M19, 7 dic); falta su aceptación de la aplicación completa (M20). |

## Qué hace

**Quién usa qué**

| Rol | Dispositivo | Puede |
|---|---|---|
| Recepción | PC con Windows en el mostrador | Registrar clientes, bicicletas, presupuestos, cobros y entregas; cancelar con motivo. |
| Óscar (propietario) | Principalmente su celular Android; a veces la PC de recepción, con su propia cuenta | Todo lo de recepción y, además, asignar mecánicos, autorizar precios, administrar inventario, catálogo y cuentas, y ver estadísticas. |
| Mecánicos (3) | Celular Android | Ver solo sus órdenes (sin precios ni pagos), anotar observaciones, confirmar las piezas usadas y pedir correcciones. |

**Funciones:** clientes y bicicletas · presupuestos con mano de obra y refacciones por separado, y presupuestos
adicionales · autorización de precios · órdenes con folio único y un mecánico responsable · inventario por variante ·
catálogo de servicios · cobro en efectivo o transferencia con anticipos y abonos · búsqueda por folio, nombre o
teléfono · cancelación con motivo y revisión del dueño · estadísticas semanales · cuentas por rol con bloqueo por
intentos · tema claro y oscuro. El detalle por requisito está en [`app/README.md`](app/README.md#qué-hace).

**Fuera de alcance** (acordado con el cliente): fotos y especialidades de mecánicos, varios mecánicos por orden, cobro
por diagnóstico, trabajo sin conexión, pago con tarjeta, facturación y avisos automáticos al cliente.

### Estados de una orden

```mermaid
stateDiagram-v2
    state "Recibida" as R
    state "Esperando aprobación" as EA
    state "En reparación" as ER
    state "Esperando refacción" as EF
    state "Lista para entregar" as L
    state "Entregada" as E
    state "Cancelada" as C
    [*] --> R
    R --> EA: presupuesto
    EA --> ER: el cliente acepta
    EA --> EF: acepta, pero falta una pieza
    EA --> C: rechaza el presupuesto inicial
    ER --> EA: presupuesto adicional
    ER --> EF: falta existencia al terminar
    EF --> ER: llega la pieza
    ER --> L: el mecánico confirma las piezas
    L --> E: saldo en cero
    E --> [*]
    C --> [*]
```

Cualquier orden se puede cancelar con motivo antes de entregarse; no se borra nada. Si el cliente rechaza un
presupuesto adicional, la orden sigue en reparación con lo que ya había aprobado.

## Probar la aplicación publicada

1. Abra <https://taller-al-dia-1.onrender.com>. Está en el plan gratuito de Render: **la primera carga puede tardar
   cerca de un minuto**.
2. Entre con una cuenta de prueba. Las cuentas las da el equipo; no se publican en el repositorio.
3. Siga las instrucciones por rol y por escenario de la **sección 4** del
   [reporte de la entrega final](Documents/Reporte_Taller_al_Dia.pdf).

Los datos de inventario y catálogo de la aplicación publicada son de prueba y están marcados **FICTICIO**.

## Instalar en su computadora

**Requisitos:** [Git](https://git-scm.com/), [Node.js](https://nodejs.org/) 22 o posterior y
[Docker](https://www.docker.com/) (para la base de datos local). En Windows, use una terminal de WSL o Git Bash.

**1. Descargar el código e instalar las dependencias**

```sh
git clone https://github.com/EstebanSantiag0/taller_al_dia.git
cd taller_al_dia/app
npm ci
```

**2. Crear una base de datos PostgreSQL local**

```sh
docker run -d --name taller-pg -e POSTGRES_PASSWORD=una-clave-local \
  -p 127.0.0.1:5432:5432 postgres:17-alpine
cp .env.example .env
```

Abra `.env` y cambie la línea `DATABASE_URL` por:

```
DATABASE_URL=postgres://postgres:una-clave-local@localhost:5432/postgres
```

`.env` nunca se sube al repositorio. Con una base local no se usa cifrado; con Supabase la conexión va cifrada y
verificada.

**3. Preparar la base, crear la cuenta de Óscar y arrancar**

```sh
npm run preparar-bd   # crea las tablas; se puede repetir sin riesgo
npm run propietario   # pide usuario, nombre y contraseña (8 caracteres o más) de Óscar
npm run local         # arranca en http://localhost:3100
```

**4. Primeros pasos en la aplicación**

1. Abra <http://localhost:3100> y entre con la cuenta de Óscar.
2. En **Usuarios**, cree una cuenta de Recepción y una de Mecánico.
3. En **Servicios** e **Inventario**, capture algunos servicios y piezas de prueba.
4. Con la cuenta de Recepción, pulse **Recibir una bicicleta** y siga el proceso completo.

Para apagar la base: `docker stop taller-pg`; para volver a usarla: `docker start taller-pg`.

Para publicarla en Supabase y Render (planes gratuitos), siga [`app/README.md`](app/README.md#publicar-supabase-y-render-planes-gratuitos).

## Pruebas

### Pruebas automáticas

Necesitan Docker y `bash`; la de navegador, además, Chromium e internet (para las fuentes). Crean una base PostgreSQL
temporal que se borra al terminar: **nunca** tocan la de `.env`.

```sh
cd app
npm test                  # 85 pruebas del servicio: CA-001 a CA-023, permisos, transiciones, repeticiones y concurrencia
npm run prueba-navegador  # 32 pasos en computadora, celular y pantalla de 360 px, incluidos CP-023 y CA-024
```

Resultado el 10 dic 2026: **85 de 85** y **32 de 32**.

### Todas las pruebas de la entrega

| Prueba | Quién | Resultado | Evidencia |
|---|---|---|---|
| Automáticas del servicio y del navegador | Claude | 85 de 85 y 32 de 32 | [`app/test/`](app/test) |
| Manuales de aceptación (CP-001 a CP-024 y escenarios) | Oscar Jasiel | 60 casos con el resultado esperado, sin defectos críticos | [`tests/app/Final/`](tests/app/Final) |
| Concurrencia, rendimiento y seguridad (local) | Yamirt Jared, con Codex | 5 cuentas a la vez y hasta 100 usuarios virtuales sin errores; 6 hallazgos de seguridad declarados | [`tests/app/QA/`](tests/app/QA) |
| Recorridos automáticos de principio a fin | Yamirt Jared | 2 órdenes entregadas con saldo cero | [`tests/usabilidad/sintetica/`](tests/usabilidad/sintetica) |
| Usabilidad con personas (CAL-003) | Esteban | 3 personas, 18 de 18 tareas sin ayuda (meta: 90 %) | Reporte, sección 2.4 |
| Pruebas de la Entrega 1 y revisión de usabilidad | Equipo | Entrega «Construir y validar» (30 nov) | [`tests/app/Construir y Validar/`](tests/app/Construir%20y%20Validar), [`tests/usabilidad/`](tests/usabilidad) |

## Estructura del repositorio

```
taller_al_dia/
├── Documents/                         documentos entregados (PDF)
├── app/                               la aplicación: Node.js 22 y PostgreSQL
│   ├── src/                           servicio: sesión, permisos, datos y transiciones
│   ├── public/                        interfaz (HTML, CSS y JavaScript sin compilar)
│   ├── sql/                           tablas, restricciones y disparadores
│   ├── scripts/                       preparar la base y crear la cuenta de Óscar
│   └── test/                          pruebas automáticas
├── tests/
│   ├── app/                           pruebas manuales y de QA del equipo
│   └── usabilidad/                    revisión de usabilidad y recorridos automáticos
└── taller-al-dia-prototipo-v2.html    prototipo navegable de la Entrega 0
```

| Documento | Qué es |
|---|---|
| [`Reporte_Taller_al_Dia.pdf`](Documents/Reporte_Taller_al_Dia.pdf) | **Reporte de la entrega final** (10 dic 2026, 29 páginas): demostración por escenarios, pruebas de aceptación, pruebas locales y de usabilidad, instrucciones de uso por rol, pendientes, enlaces y declaración de uso de IA. |
| [`SRS_Taller_al_Dia.pdf`](Documents/SRS_Taller_al_Dia.pdf) | **Especificación de requisitos (SRS) v0.4**, 46 páginas, formato IEEE 830. Documento normativo, autorizado por el líder el 5 dic 2026. |
| [`Taller_al_Dia_Flujo_del_sistema_v0.3.pdf`](Documents/Taller_al_Dia_Flujo_del_sistema_v0.3.pdf) | Flujo del sistema: roles, estados de la orden, inventario, cobro, datos y pantallas. |
| [`taller-al-dia-prototipo-v2.html`](taller-al-dia-prototipo-v2.html) | Prototipo navegable v0.3 (Entrega 0): un solo archivo, sin servidor; se abre con doble clic. |

## Pendientes conocidos

El detalle, con el requisito afectado y el impacto para el cliente, está en la sección 5 del reporte.

- **Catálogo real de piezas** (PEN-003) y **mínimos de reposición** (PEN-001): los dará Óscar; mientras tanto, los
  precios de las piezas son de prueba y no hay avisos de reposición.
- **Seis hallazgos de seguridad** de las pruebas locales (uno alto, tres medios y dos bajos), declarados y sin corregir
  para no cambiar la versión que se probó.
- **Rendimiento con el método del SRS** (REN-001): solo hay una medición local preliminar.
- **Aceptación completa de Óscar** (M20).

## Entregas

| Entrega | Contenido |
|---|---|
| 0 | Prototipo HTML navegable del recorrido completo. |
| 1 · «Construir y validar» (30 nov 2026) | Cuentas por rol (RF-019) y recepción de bicicletas (RF-001), publicadas en Render. |
| Final · «Entregar y demostrar» (10 dic 2026) | Todo el alcance (RF-001 a RF-021), pruebas de aceptación CA-001 a CA-024, usabilidad y reporte. |

Metodología: Scrum adaptado. Tecnología (26 nov 2026): servicio en Node.js publicado en Render, base PostgreSQL en
Supabase y cuentas propias.

## Equipo V · 502-B

| Integrante | Aportación |
|---|---|
| Esteban de Jesús Santiago Torres (líder) | Comunicación con el cliente, evidencia de Slack, plan de desarrollo, prototipos v0.1 y v0.3, decisiones de la entrega final, firma del SRS v0.4, video para el cliente y sesiones de usabilidad con personas. |
| Oscar Jasiel Velasco García | Métricas de calidad, SRS v0.1 y pruebas manuales de aceptación. |
| Yamirt Jared Ruiz Santos | Minuta, prototipo v0.2, objeciones, pantallas en Figma y revisión de usabilidad de la Entrega 1, pruebas locales de concurrencia, rendimiento y seguridad, y recorridos automáticos. |

## Autoría

Los requisitos, el diseño, los prototipos y las decisiones del proyecto son trabajo del **Equipo V (502-B)**: el SRS
v0.1 es de Oscar Jasiel Velasco García, el prototipo v0.2 de Yamirt Jared Ruiz Santos, y el prototipo v0.3, el liderazgo
del equipo y la comunicación con el cliente, de Esteban de Jesús Santiago Torres.

La **aplicación de la carpeta [`app/`](app/README.md)**, sus pruebas automáticas y su README los escribió
principalmente **Claude (Claude Code, Anthropic)**, por decisión del líder, a partir de los requisitos y prototipos del
equipo; el líder revisó el código. Claude también diseñó en Figma las pantallas nuevas de la Entrega 1 y ayudó con la
documentación: redactó el SRS v0.2 en LaTeX y las versiones 0.3 y 0.4 a pedido del líder (que las autorizó con su
firma), el reporte del segundo parcial y el de la entrega final, que el equipo revisó, y este README.

Las pruebas manuales son de Oscar Jasiel Velasco García, que usó Claude (plan gratuito) para redactar la tabla de
casos. Las pruebas locales de QA son de Yamirt Jared Ruiz Santos con asistencia de Codex (OpenAI), y su revisión de
usabilidad y pantallas de Figma de la Entrega 1, con ChatGPT Plus (OpenAI), según lo declaró. Las sesiones de
usabilidad con personas las guió Esteban de Jesús Santiago Torres. El logo provisional es una imagen que él generó con
ChatGPT (OpenAI); Claude le quitó el fondo y sacó de ella los íconos. Todo el uso de IA se declara en la sección 7 del
reporte de la entrega final.
