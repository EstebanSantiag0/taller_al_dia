// Recorre el proceso principal en un navegador real (Chromium sin ventana), en computadora y celular.
//   npm run prueba-navegador            (usa la base temporal, como npm test)
// Variables opcionales: CAPTURAS=carpeta para las imágenes, SALIDA=archivo con los resultados.
// Todos los datos son FICTICIOS.
import { spawn, execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';
import { crearPool } from '../src/bd.js';
import { crearServidor } from '../src/servidor.js';

if (new URL(process.env.DATABASE_URL).hostname !== '127.0.0.1') {
  throw new Error('Solo contra la base temporal (use npm run prueba-navegador).');
}
const CAPTURAS = process.env.CAPTURAS || mkdtempSync(join(tmpdir(), 'capturas-'));
mkdirSync(CAPTURAS, { recursive: true });
const CLAVE = randomBytes(9).toString('base64url');
const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

execFileSync(process.execPath, ['scripts/crear-propietario.js'], {
  env: { ...process.env, PROPIETARIO_USUARIO: 'oscar', PROPIETARIO_NOMBRE: 'Óscar Ramírez', PROPIETARIO_CONTRASENA: CLAVE },
  stdio: 'pipe',
});
const bd = crearPool();
const servidor = crearServidor(bd);
await new Promise((r) => servidor.listen(0, '127.0.0.1', r));
const URL_APP = `http://127.0.0.1:${servidor.address().port}/`;

/* ---------- navegador ---------- */
const perfil = mkdtempSync(join(tmpdir(), 'perfil-'));
const chromium = spawn('chromium', ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${perfil}`,
  '--hide-scrollbars', '--no-first-run', 'about:blank'], { stdio: 'ignore' });
const puertoArchivo = join(perfil, 'DevToolsActivePort');
for (let i = 0; i < 100 && !existsSync(puertoArchivo); i++) await esperar(150);
await esperar(200);
const puerto = readFileSync(puertoArchivo, 'utf8').split('\n')[0];
const destino = await (await fetch(`http://127.0.0.1:${puerto}/json/new?about:blank`, { method: 'PUT' })).json();
const ws = new WebSocket(destino.webSocketDebuggerUrl);
await new Promise((si, no) => { ws.onopen = si; ws.onerror = no; });
let n = 0;
const pendientes = new Map(), fallosPagina = [];
let alPausar = null; // CP-023: qué hacer con una respuesta detenida por Fetch
ws.onmessage = ({ data }) => {
  const m = JSON.parse(data);
  if (m.method === 'Fetch.requestPaused' && alPausar) return alPausar(m.params);
  if (m.id) { const p = pendientes.get(m.id); pendientes.delete(m.id); return m.error ? p.no(new Error(m.error.message)) : p.si(m.result); }
  if (m.method === 'Runtime.exceptionThrown') fallosPagina.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
  // Las respuestas 4xx provocadas a propósito aparecen como "network"; no son fallos de la interfaz.
  if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error' && m.params.entry.source !== 'network') fallosPagina.push(m.params.entry.text);
};
const cdp = (method, params = {}) => new Promise((si, no) => { pendientes.set(++n, { si, no }); ws.send(JSON.stringify({ id: n, method, params })); });
await cdp('Page.enable'); await cdp('Runtime.enable'); await cdp('Log.enable');

const js = async (expresion) => {
  const r = await cdp('Runtime.evaluate', { expression: expresion, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
  return r.result.value;
};
const hasta = async (expresion, que = expresion) => {
  for (let i = 0; i < 80; i++) { if (await js(expresion)) return; await esperar(100); }
  throw new Error(`No apareció: ${que}`);
};
// Justo después de navegar la página puede no tener cuerpo todavía.
const ve = (texto) => hasta(`!!document.body?.innerText.includes(${JSON.stringify(texto)})`, texto);
const zona = "(document.querySelector('dialog[open]') || document)";
const pulsar = async (texto) => {
  const donde = `[...${zona}.querySelectorAll('button, a')].find((e) => e.offsetParent !== null && e.textContent.includes(${JSON.stringify(texto)}))`;
  await hasta(`!!${donde}`, `botón ${texto}`);
  await js(`${donde}.click()`);
};
const llenar = (valores) => js(`(() => { for (const [n, v] of Object.entries(${JSON.stringify(valores)})) {
  const e = ${zona}.querySelector('[name="' + n + '"]'); e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); } })()`);
const marcados = () => js(`[...${zona}.querySelectorAll('[aria-invalid="true"]')].map((e) => e.name)`);
const enfocado = () => js('document.activeElement.name || null');
let vista = { width: 1366, height: 768, mobile: false };
const medidas = ({ width, height, mobile }) => cdp('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: mobile ? 2 : 1, mobile });
const tamano = (width, height, mobile = false) => medidas(vista = { width, height, mobile });
const foto = async (nombre, { conAviso = false } = {}) => {
  if (!conAviso) await js("document.getElementById('aviso').replaceChildren()");
  await js('document.fonts.ready.then(() => new Promise((r) => setTimeout(r, 250)))');
  const alto = await js("document.querySelector('dialog[open]') ? innerHeight : Math.max(innerHeight, document.documentElement.scrollHeight)");
  const ancho = await js('innerWidth');
  // En celular se alarga la ventana para que el menú inferior quede al final de la imagen.
  if (vista.mobile) await medidas({ ...vista, height: alto });
  const { data } = await cdp('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip: { x: 0, y: 0, width: ancho, height: alto, scale: 1 } });
  if (vista.mobile) await medidas(vista);
  writeFileSync(join(CAPTURAS, `${nombre}.png`), Buffer.from(data, 'base64'));
};
const entrar = async (usuario, clave = CLAVE) => { await ve('Inicie sesión con su propia cuenta'); await llenar({ usuario, contrasena: clave }); await pulsar('Entrar'); };
const salir = async () => { await pulsar('Cerrar sesión'); await ve('Inicie sesión con su propia cuenta'); };
const contar = async (tabla) => (await bd.query(`select count(*)::int as n from taller.${tabla}`)).rows[0].n;

/* ---------- comprobaciones ---------- */
const resultados = [];
async function paso(id, descripcion, fn) {
  try {
    const observado = await fn();
    resultados.push({ id, descripcion, resultado: 'Pasa', observado: observado ?? '' });
  } catch (e) {
    resultados.push({ id, descripcion, resultado: 'Falla', observado: e.message.split('\n')[0] });
    await foto(`falla-${id}`).catch(() => {});
  }
}
const igual = (a, b) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`Se esperaba ${JSON.stringify(b)} y se obtuvo ${JSON.stringify(a)}`); };

/** Sin desplazamiento horizontal y con controles de al menos 44 px (CAL-003). */
async function revisarCelular(vista) {
  const r = await js(`(() => ({ ancho: document.documentElement.scrollWidth, ventana: innerWidth,
    chicos: [...${zona}.querySelectorAll('button, a, input:not([type=radio]):not([type=checkbox]), textarea, .opciones label, label.casilla')]
      .filter((e) => e.offsetParent !== null).map((e) => [e.textContent.trim() || e.name, Math.round(e.getBoundingClientRect().height)])
      .filter(([, alto]) => alto < 44) }))()`);
  if (r.ancho > r.ventana) throw new Error(`${vista}: la página mide ${r.ancho} px en una pantalla de ${r.ventana}`);
  if (r.chicos.length) throw new Error(`${vista}: controles menores de 44 px ${JSON.stringify(r.chicos)}`);
}

await tamano(1366, 768);
await cdp('Page.navigate', { url: URL_APP });

await paso('N01', 'Entrar sin datos marca usuario y contraseña y enfoca el primero', async () => {
  await ve('Inicie sesión con su propia cuenta');
  await foto('pc-01-iniciar-sesion');
  await pulsar('Entrar');
  await ve('Revise los campos indicados.');
  igual(await marcados(), ['usuario', 'contrasena']);
  igual(await enfocado(), 'usuario');
  await foto('pc-02-faltan-datos');
});

await paso('N02', 'El propietario crea las cuentas de Recepción y de mecánico', async () => {
  await entrar('oscar');
  await ve('Todavía no hay órdenes');
  await pulsar('Usuarios');
  await ve('Usuarios y cuentas');
  for (const [nombre, usuario, rol] of [['Recepción', 'recepcion', 'REC'], ['Mateo Ruiz', 'mateo.ruiz', 'MEC']]) {
    await pulsar('Nuevo usuario');
    await llenar({ nombre, usuario, contrasena: CLAVE });
    await js(`${zona}.querySelector('input[value="${rol}"]').click()`);
    if (rol === 'REC') await foto('pc-03-nuevo-usuario');
    await pulsar('Crear usuario');
    await hasta("!document.querySelector('dialog[open]')");
    await ve(`@${usuario}`);
  }
  await foto('pc-04-usuarios');
  await salir();
});

await paso('N03', 'Recepción inicia sesión y no ve el menú de Usuarios', async () => {
  await entrar('recepcion');
  await ve('Todavía no hay órdenes');
  igual(await js("document.querySelector('nav').innerText.includes('Usuarios')"), false);
  await foto('pc-05-sin-ordenes');
});

await paso('N04', 'Sin teléfono: se marca el campo, se enfoca, se conservan los datos y no se guarda', async () => {
  await pulsar('Recibir una bicicleta');
  await ve('El sistema asigna el folio al guardar.');
  await llenar({ nombre: 'Juan Pérez', marca: 'Benotto', tipo: 'Montaña', color: 'Rojo', rodada: '26',
    comoLlega: 'Llanta trasera ponchada', trabajo: 'Cambiar cámara trasera y revisar frenos' });
  await pulsar('Guardar como Recibida');
  await ve('Capture el teléfono');
  igual(await marcados(), ['telefono']);
  igual(await enfocado(), 'telefono');
  igual(await js("document.querySelector('[name=nombre]').value"), 'Juan Pérez');
  igual(await contar('orden'), 0);
  igual(await js("document.querySelector('a.atras').offsetParent"), null); // la flecha es solo para celular
  await foto('pc-06-falta-telefono');
});

await paso('N05', 'Registrar la bicicleta crea una orden con folio en Recibida', async () => {
  await llenar({ telefono: '55 5000 0001' });
  await foto('pc-07-formulario-completo');
  await pulsar('Guardar como Recibida');
  await ve('Orden ORD-1001');
  await ve('Recibida');
  await ve('55 5000 0001');
  await foto('pc-08-orden-guardada', { conAviso: true });
  return 'ORD-1001';
});

await paso('N06', 'Al escribir un teléfono registrado se ofrece el cliente y se reutiliza su bicicleta', async () => {
  await pulsar('Recibir otra bicicleta');
  await ve('El sistema asigna el folio al guardar.');
  await llenar({ telefono: '5550000001' });
  await ve('Este teléfono ya está registrado');
  await foto('pc-09-telefono-registrado');
  await pulsar('Usar a Juan Pérez');
  await ve('Bicicletas registradas');
  await js("document.querySelector('input[name=bicicleta]:not([value=\"\"])').click()");
  await llenar({ comoLlega: 'Sin accesorios', trabajo: 'Servicio general' });
  await foto('pc-10-cliente-reutilizado');
  await pulsar('Guardar como Recibida');
  await ve('Orden ORD-1002');
  igual([await contar('cliente'), await contar('bicicleta'), await contar('orden')], [1, 1, 2]);
});

await paso('N07', 'La lista muestra las órdenes y permite consultar una', async () => {
  await pulsar('Reparaciones');
  await ve('ORD-1002');
  await foto('pc-11-ordenes');
  await js("document.querySelector('a[href=\"#/orden/ORD-1001\"]').click()");
  await ve('Cambiar cámara trasera y revisar frenos');
  await ve('Recepción: Recibida.');
});

await paso('N08', 'Un texto con HTML se muestra como texto y no se ejecuta', async () => {
  await pulsar('Recibir otra bicicleta');
  await ve('El sistema asigna el folio al guardar.');
  const texto = '<img src=x onerror="window.atacado=1">';
  await llenar({ nombre: 'Prueba HTML', telefono: '5550000009', marca: 'X', tipo: 'Ruta', color: 'Azul', rodada: '700c', comoLlega: 'Ninguna', trabajo: texto });
  await pulsar('Guardar como Recibida');
  await ve(texto);
  igual(await js("[!!window.atacado, document.querySelectorAll('main img').length]"), [false, 0]);
});

await paso('N09', 'Recepción no puede abrir Usuarios: Acceso no autorizado', async () => {
  await js("location.hash = '#/usuarios'");
  await ve('Acceso no autorizado');
  await foto('pc-12-acceso-no-autorizado');
  await salir();
});

await paso('N10', 'El propietario desactiva una cuenta y esa persona ya no entra', async () => {
  await entrar('oscar');
  await ve('ORD-1001');
  await pulsar('Usuarios');
  await ve('@mateo.ruiz');
  await js("document.querySelector('[aria-label=\"Desactivar a Mateo Ruiz\"]').click()");
  await ve('Su sesión abierta se cierra');
  await foto('pc-13-desactivar');
  await pulsar('Desactivar');
  await ve('Desactivado');
  await salir();
  await entrar('mateo.ruiz');
  await ve('Esta cuenta no puede iniciar sesión.');
  await foto('pc-14-cuenta-desactivada');
});

await paso('N11', 'El propietario reactiva la cuenta y restablece su contraseña', async () => {
  await llenar({ usuario: 'oscar', contrasena: CLAVE });
  await pulsar('Entrar');
  await ve('ORD-1001');
  await pulsar('Usuarios');
  await ve('@mateo.ruiz');
  await js("document.querySelector('[aria-label=\"Activar a Mateo Ruiz\"]').click()");
  await hasta("!!document.querySelector('[aria-label=\"Desactivar a Mateo Ruiz\"]')");
  await js("document.querySelector('[aria-label=\"Cambiar contraseña de Mateo Ruiz\"]').click()");
  await llenar({ contrasena: 'corta' });
  await pulsar('Guardar contraseña');
  await ve('Use al menos 8 caracteres.');
  await llenar({ contrasena: `${CLAVE}-2` });
  await foto('pc-15-restablecer');
  await pulsar('Guardar contraseña');
  await hasta("!document.querySelector('dialog[open]')");
  await salir();
  await entrar('mateo.ruiz', `${CLAVE}-2`);
  await ve('Su cuenta de mecánico está activa.');
  await foto('pc-16-mecanico');
  await salir();
});

await paso('N12', 'La sesión sigue abierta al recargar la página', async () => {
  await entrar('recepcion');
  await ve('ORD-1001');
  await cdp('Page.reload');
  await esperar(300);
  await ve('ORD-1001');
  await salir();
});

await tamano(412, 915, true);
await paso('N13', 'Celular: iniciar sesión sin desbordamiento y con controles de 44 px', async () => {
  await ve('Inicie sesión con su propia cuenta');
  await revisarCelular('acceso');
  await foto('cel-01-iniciar-sesion');
});

await paso('N14', 'Celular: el propietario recibe una bicicleta de principio a fin; la flecha de arriba sale sin guardar', async () => {
  await entrar('oscar');
  await ve('ORD-1001');
  await revisarCelular('órdenes');
  await foto('cel-02-ordenes');
  await pulsar('Recibir una bicicleta');
  await ve('El sistema asigna el folio al guardar.');
  const flecha = "document.querySelector('a.atras')";
  igual(await js(`${flecha}.offsetParent !== null && ${flecha}.getBoundingClientRect().top < 250`), true);
  await llenar({ nombre: 'Se descarta' });
  const antes = await contar('orden');
  await js(`${flecha}.click()`);
  await ve('Bicicletas recibidas en el taller.');
  igual(await contar('orden'), antes);
  await pulsar('Recibir una bicicleta');
  await ve('El sistema asigna el folio al guardar.');
  igual(await js("document.querySelector('[name=nombre]').value"), '');
  await pulsar('Guardar como Recibida');
  await ve('Revise los campos indicados.');
  await revisarCelular('formulario con errores');
  await foto('cel-03-errores');
  await llenar({ telefono: '5550000001' });
  await ve('Este teléfono ya está registrado');
  await revisarCelular('cliente ofrecido');
  await foto('cel-04-telefono-registrado');
  await pulsar('Es otra persona');
  await llenar({ nombre: 'Lucía Torres', marca: 'Alubike', tipo: 'Urbana', color: 'Verde', rodada: '27.5', numeroSerie: 'FIC-0001', comoLlega: 'Deja candado', trabajo: 'Ajustar frenos' });
  await foto('cel-05-formulario');
  await pulsar('Guardar como Recibida');
  await ve('Orden ORD-1004');
  await revisarCelular('detalle');
  await foto('cel-06-orden-guardada');
});

await paso('N15', 'Celular: usuarios (en «Más») y alta sin desbordamiento', async () => {
  await pulsar('Más');
  await ve('Auditoría');
  await revisarCelular('más');
  await pulsar('Usuarios');
  await ve('@mateo.ruiz');
  await revisarCelular('usuarios');
  await foto('cel-07-usuarios');
  await pulsar('Nuevo usuario');
  await revisarCelular('nuevo usuario');
  await foto('cel-08-nuevo-usuario');
  await pulsar('Cancelar');
});

await paso('N16', 'Pantalla angosta (360 px) sin desplazamiento horizontal', async () => {
  await tamano(360, 740, true);
  for (const [hash, texto] of [['#/', 'ORD-1001'], ['#/nueva', 'Guardar como Recibida'], ['#/orden/ORD-1003', 'Prueba HTML'], ['#/usuarios', '@mateo.ruiz']]) {
    await js(`location.hash = '${hash}'`);
    await ve(texto);
    await revisarCelular(hash);
  }
});

await paso('N17', 'Sin errores de la interfaz ni bloqueos de la política de contenido; iconos y logo cargados', async () => {
  igual(await js("document.fonts.check('24px \"Material Symbols Outlined\"')"), true);
  igual(await js("[...document.querySelectorAll('.logo img')].map((i) => i.complete && i.naturalWidth > 0)"), [true]);
  igual(await js("Promise.all(['/manifest.webmanifest', '/icono-32.png', '/icono-192.png', '/icono-512.png'].map((u) => fetch(u).then((r) => r.ok && r.headers.get('content-type'))))"),
    ['application/manifest+json; charset=utf-8', 'image/png', 'image/png', 'image/png']);
  igual(fallosPagina, []);
});

await paso('N18', 'Modo oscuro del dispositivo: colores propios, logo blanco y el navegador no la oscurece por su cuenta', async () => {
  await tamano(1366, 768);
  await cdp('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'dark' }] });
  await js("location.hash = '#/'");
  await ve('ORD-1001');
  const css = await js(`(() => { const de = (s, p) => getComputedStyle(document.querySelector(s))[p];
    return [de('body', 'backgroundColor'), de('body', 'color'), de('.logo img', 'filter'), de('.boton.principal', 'color')]; })()`);
  igual(css, ['rgb(20, 17, 15)', 'rgb(243, 237, 230)', 'invert(1)', 'rgb(42, 23, 8)']);
  await foto('pc-17-modo-oscuro');
  await js('document.fonts.ready');
  const sin = (await cdp('Page.captureScreenshot', { format: 'png' })).data;
  await cdp('Emulation.setAutoDarkModeOverride', { enabled: true });
  const con = (await cdp('Page.captureScreenshot', { format: 'png' })).data;
  await cdp('Emulation.setAutoDarkModeOverride', {});
  if (sin !== con) throw new Error('El oscurecido automático del navegador cambió la página');
  await tamano(412, 915, true);
  await js("location.hash = '#/nueva'");
  await ve('Guardar como Recibida');
  await revisarCelular('nueva en modo oscuro');
  await foto('cel-09-modo-oscuro');
  await cdp('Emulation.setEmulatedMedia', { features: [] });
  igual(await js("getComputedStyle(document.body).backgroundColor"), 'rgb(250, 247, 242)');
});

await paso('N19', 'PEN-005 (M15-4): en computadora, tras 15 minutos sin actividad vuelve al inicio y cierra la sesión en el servicio', async () => {
  await tamano(1366, 768);
  await js("location.hash = '#/'");
  await ve('ORD-1001');
  // Se adelanta el reloj de la página 15 minutos en lugar de esperar.
  await js('(() => { window.relojReal = Date.now; const real = Date.now.bind(Date); Date.now = () => real() + 15 * 60_000 + 1000; dispatchEvent(new Event("focus")); })()');
  await ve('la sesión se cerró tras 15 minutos sin actividad');
  await js('Date.now = window.relojReal');
  if (await js("!!document.querySelector('.menu')")) throw new Error('Siguen a la vista los datos del taller');
  await hasta("fetch('/api/sesion').then((r) => r.status === 401)", 'sesión cerrada en el servicio');
  await foto('pc-18-sesion-cerrada-por-inactividad');
  igual(fallosPagina, []);
});

/* ---------- Entrega 2: el proceso completo en el navegador ---------- */
const ir = async (hash, texto) => { await js(`location.hash = '${hash}'`); await ve(texto); };
const abierto = () => hasta("!!document.querySelector('dialog[open]')", 'diálogo abierto');
const cerrado = () => hasta("!document.querySelector('dialog[open]')", 'diálogo cerrado');
/** Elige en una lista la opción cuyo texto contiene «texto». */
const elegir = (nombre, texto) => js(`(() => { const s = ${zona}.querySelector('[name="${nombre}"]');
  const o = [...s.options].find((x) => x.text.includes(${JSON.stringify(texto)}));
  if (!o) throw new Error('Sin opción ${texto}');
  s.value = o.value; s.dispatchEvent(new Event('change', { bubbles: true })); })()`);
const existencia = async (articulo) => (await bd.query('select existencia from taller.variante where articulo = $1', [articulo])).rows[0].existencia;
const pagosDe = async (folio) => (await bd.query(
  'select count(*)::int as n from taller.pago p join taller.orden o on o.id = p.orden_id where o.folio = $1', [folio])).rows[0].n;
const hay = (texto) => js(`document.body.innerText.includes(${JSON.stringify(texto)})`);

await paso('N20', 'RF-011/RF-012: el propietario registra variantes FICTICIAS; sin mínimo no hay aviso', async () => {
  await tamano(1366, 768);
  await js("location.hash = '#/'");
  await entrar('oscar');
  await ve('ORD-1001');
  await pulsar('Inventario');
  await ve('Sin variantes');
  await pulsar('Nueva variante');
  await abierto();
  await elegir('articulo', 'Cámara');
  await pulsar('Guardar variante');
  await ve('Revise los campos indicados.');
  igual(await marcados(), ['atributo-rodada', 'atributo-ancho', 'atributo-valvula', 'precio']);
  await foto('pc-19-variante-con-errores');
  await llenar({ 'atributo-rodada': '26', 'atributo-ancho': '1.95', 'atributo-valvula': 'Presta', existencia: '5', precio: '120' });
  await pulsar('Guardar variante');
  await cerrado();
  await pulsar('Nueva variante');
  await abierto();
  await elegir('articulo', 'Balata');
  await llenar({ 'atributo-compatibilidad': 'V-brake', existencia: '0', precio: '80' });
  await pulsar('Guardar variante');
  await cerrado();
  await ve('Cámara · rodada 26 · ancho 1.95 · válvula Presta');
  await ve('Balata · V-brake');
  await ve('Mínimo: pendiente (sin aviso)');
  igual([await hay('Reponer'), await existencia('Cámara'), await existencia('Balata')], [false, 5, 0]);
  await foto('pc-20-inventario');
});

await paso('N21', 'RF-002: el propietario agrega un servicio con una pieza sugerida', async () => {
  await pulsar('Servicios');
  await ve('Sin servicios');
  await pulsar('Nuevo servicio');
  await abierto();
  await llenar({ nombre: 'Cambio de cámara', precioBase: '80' });
  await pulsar('Agregar pieza sugerida');
  await elegir('pieza-0', 'Cámara');
  await pulsar('Guardar servicio');
  await cerrado();
  await ve('Piezas sugeridas: Cámara · rodada 26 · ancho 1.95 · válvula Presta × 1');
  await foto('pc-21-servicios');
  await salir();
});

await paso('N22', 'RF-003/RF-009: Recepción presupuesta; mano de obra fuera del catálogo queda por autorizar', async () => {
  await entrar('recepcion');
  await ve('ORD-1001');
  await ir('#/orden/ORD-1001', 'Hacer presupuesto');
  await pulsar('Hacer presupuesto');
  await ve('Agregue servicios');
  await elegir('servicio', 'Cambio de cámara');
  await pulsar('Agregar servicio');
  await ve('Precio base $80.00');
  await pulsar('Mano de obra libre');
  await pulsar('Guardar presupuesto');
  await ve('Revise los campos indicados.');
  igual(await marcados(), ['descripcion-2', 'precio-2']);
  igual(await contar('presupuesto'), 0);
  await llenar({ 'descripcion-2': 'Ajuste de frenos', 'precio-2': '50' });
  await ve('Pedirá autorización de Óscar');
  await ve('$250.00');
  await foto('pc-22-presupuesto');
  await pulsar('Guardar presupuesto');
  await ve('Esperando aprobación');
  await ve('Óscar debe autorizarlo');
  igual(await hay('El cliente acepta'), false);
  await foto('pc-23-por-autorizar');
  await salir();
});

await paso('N23', 'Celular (Android): Óscar autoriza los precios desde Pendientes', async () => {
  await tamano(412, 915, true);
  await entrar('oscar');
  await ve('ORD-1001');
  await pulsar('Pendientes');
  await ve('Precios por autorizar (1)');
  await revisarCelular('pendientes');
  await foto('cel-10-pendientes');
  await js("document.querySelector('a[href=\"#/orden/ORD-1001\"]').click()");
  await ve('Autorizar precios');
  await revisarCelular('orden por autorizar');
  await foto('cel-11-autorizar');
  await pulsar('Autorizar precios');
  await ve('El cliente acepta');
  igual((await bd.query('select por_autorizar, autorizado_por is not null as a from taller.presupuesto')).rows, [{ por_autorizar: false, a: true }]);
  await salir();
});

await paso('N24', 'RF-004/RF-005: Recepción registra la aceptación y un anticipo (no más que el saldo)', async () => {
  await tamano(1366, 768);
  await entrar('recepcion');
  await ve('ORD-1001');
  await ir('#/orden/ORD-1001', 'El cliente acepta');
  await pulsar('El cliente acepta');
  await abierto();
  await pulsar('Registrar aceptación');
  await ve('En reparación');
  igual(await existencia('Cámara'), 5); // aceptar no descuenta
  await pulsar('Registrar pago');
  await abierto();
  await llenar({ monto: '300' });
  await pulsar('Guardar pago');
  await ve('No puede ser mayor que el saldo');
  igual(await marcados(), ['monto']);
  await llenar({ monto: '100' });
  await pulsar('Guardar pago');
  await cerrado();
  await ve('Anticipo de $100.00 en efectivo');
  igual(await pagosDe('ORD-1001'), 1);
  await foto('pc-24-anticipo');
  await salir();
});

await paso('N25', 'RF-006: Óscar asigna el mecánico desde Personal', async () => {
  await entrar('oscar');
  await ve('ORD-1001');
  await pulsar('Personal');
  await ve('Órdenes abiertas sin mecánico');
  await js(`(() => { const s = document.querySelector('[aria-label="Mecánico para ORD-1001"]');
    s.value = [...s.options].find((o) => o.text.includes('Mateo Ruiz')).value;
    s.closest('li').querySelector('button').click(); })()`);
  await ve('ORD-1001 · En reparación');
  await foto('pc-25-personal');
  await salir();
});

await paso('N26', 'Celular: el mecánico ve su orden sin precios ni cliente, confirma piezas y pide una corrección', async () => {
  await tamano(412, 915, true);
  await entrar('mateo.ruiz', `${CLAVE}-2`);
  await ve('ORD-1001');
  igual(await hay('ORD-1002'), false);
  await revisarCelular('mis órdenes');
  await js("document.querySelector('a[href=\"#/orden/ORD-1001\"]').click()");
  await ve('Ajuste de frenos');
  igual(await js("/\\$|Juan Pérez|5000 0001/.test(document.body.innerText)"), false);
  await revisarCelular('orden del mecánico');
  await foto('cel-12-mecanico-orden');
  await pulsar('Terminar y confirmar piezas');
  await abierto();
  await revisarCelular('confirmar piezas');
  await foto('cel-13-confirmar-piezas');
  await pulsar('Confirmar y terminar');
  await ve('Lista para entregar');
  igual(await existencia('Cámara'), 4);
  await pulsar('Solicitar corrección');
  await abierto();
  await llenar({ ajuste: '1', motivo: 'Registré una de más' });
  await pulsar('Enviar solicitud');
  await cerrado();
  await ve('Corrección +1: pendiente');
  igual(await existencia('Cámara'), 4); // mientras Óscar no apruebe, no cambia
  await salir();
});

await paso('N27', 'RF-014: Óscar aprueba la corrección y se aplica una sola vez', async () => {
  await entrar('oscar');
  await ve('ORD-1001');
  await pulsar('Pendientes');
  await ve('Correcciones de inventario (1)');
  await foto('cel-14-correccion');
  await pulsar('Aprobar');
  await ve('Nada pendiente');
  igual([await existencia('Cámara'), await contar('movimiento')], [5, 3]); // entrada inicial, consumo y corrección
  await salir();
});

await paso('N28', 'RF-015/RF-016: con saldo no se entrega; al liquidar, Recepción entrega', async () => {
  await tamano(1366, 768);
  await entrar('recepcion');
  await ve('ORD-1001');
  await ir('#/orden/ORD-1001', 'Lista para entregar');
  await ve('Solo se entrega con saldo en cero. Saldo: $150.00.');
  await pulsar('Entregar bicicleta');
  await esperar(300);
  igual(await js("!!document.querySelector('dialog[open]')"), false);
  await pulsar('Registrar pago');
  await abierto();
  await llenar({ monto: '150' });
  await js(`${zona}.querySelector('input[value="transferencia"]').click()`);
  await pulsar('Guardar pago');
  await cerrado();
  await ve('Liquidación de $150.00 en transferencia');
  await pulsar('Entregar bicicleta');
  await abierto();
  await pulsar('Registrar entrega');
  await ve('Entregada por Recepción');
  await foto('pc-26-entregada');
});

await paso('N29', 'CP-023 (RF-020): si se pierde la respuesta de un pago queda «por comprobar» y nunca se duplica', async () => {
  await ir('#/orden/ORD-1002', 'Hacer presupuesto');
  await pulsar('Hacer presupuesto');
  await ve('Agregue servicios');
  await elegir('servicio', 'Cambio de cámara');
  await pulsar('Agregar servicio');
  await pulsar('Guardar presupuesto');
  await ve('El cliente acepta'); // precios del catálogo: no pide autorización
  await pulsar('El cliente acepta');
  await abierto();
  await pulsar('Registrar aceptación');
  await ve('En reparación');
  // El servicio guarda el pago, pero la respuesta no llega al navegador.
  await cdp('Fetch.enable', { patterns: [{ urlPattern: '*/pagos', requestStage: 'Response' }] });
  alPausar = (p) => cdp('Fetch.failRequest', { requestId: p.requestId, errorReason: 'ConnectionReset' });
  await pulsar('Registrar pago');
  await abierto();
  await llenar({ monto: '50' });
  await pulsar('Guardar pago');
  await ve('Operaciones por comprobar');
  await ve('por comprobar');
  igual(await pagosDe('ORD-1002'), 1);
  await foto('pc-27-por-comprobar');
  await cdp('Fetch.disable');
  alPausar = null;
  await pulsar('Comprobar');
  await ve('sí se guardó');
  await hasta("!document.querySelector('.por-comprobar')", 'aviso retirado');
  // Otra vez sin respuesta; «Reintentar» usa la misma clave y no duplica el pago (ERR-007).
  await cdp('Fetch.enable', { patterns: [{ urlPattern: '*/pagos', requestStage: 'Response' }] });
  alPausar = (p) => cdp('Fetch.failRequest', { requestId: p.requestId, errorReason: 'ConnectionReset' });
  await pulsar('Registrar pago');
  await abierto();
  await llenar({ monto: '20' });
  await pulsar('Guardar pago');
  await ve('Operaciones por comprobar');
  await cdp('Fetch.disable');
  alPausar = null;
  await pulsar('Reintentar');
  await ve('ya estaba guardada; no se repitió');
  igual(await pagosDe('ORD-1002'), 2);
  await ve('Anticipo de $20.00 en efectivo');
});

await paso('N30', 'RF-017: cancelar exige motivo; con pagos queda en revisión de Óscar y no se borra nada', async () => {
  await pulsar('Cancelar orden');
  await abierto();
  await pulsar('Cancelar orden');
  await ve('Revise los campos indicados.');
  igual(await marcados(), ['motivo']);
  await llenar({ motivo: 'El cliente ya no quiso esperar' });
  await pulsar('Cancelar orden');
  await ve('En revisión de Óscar');
  await ve('Por devolver');
  await pulsar('Registrar devolución de la bicicleta');
  await abierto();
  await pulsar('Registrar devolución');
  await ve('Bicicleta devuelta');
  igual(await pagosDe('ORD-1002'), 2);
  await foto('pc-28-cancelada');
  await salir();
  await entrar('oscar');
  await ve('ORD-1003'); // ORD-1001 ya se entregó: no está entre las abiertas
  await pulsar('Pendientes');
  await ve('Cancelaciones en revisión (1)');
  await js("document.querySelector('a[href=\"#/orden/ORD-1002\"]').click()");
  await pulsar('Cerrar revisión');
  await abierto();
  await llenar({ resolucion: 'Se devolvió el anticipo en efectivo, fuera del sistema' });
  await pulsar('Guardar resolución');
  await ve('Resolución de Óscar Ramírez');
  igual(await pagosDe('ORD-1002'), 2);
});

await paso('N31', 'RF-010/RF-013: sin existencia la orden espera la refacción y vuelve al registrar su llegada', async () => {
  await ir('#/orden/ORD-1004', 'Hacer presupuesto');
  await pulsar('Hacer presupuesto');
  await ve('Agregue servicios');
  await elegir('pieza', 'Balata');
  await pulsar('Agregar pieza');
  await pulsar('Mano de obra libre');
  await llenar({ 'descripcion-1': 'Cambio de balatas', 'precio-1': '60' });
  igual(await hay('Pedirá autorización de Óscar'), false); // el propietario no se pide autorización a sí mismo
  await pulsar('Guardar presupuesto');
  await ve('El cliente acepta');
  await pulsar('El cliente acepta');
  await abierto();
  await pulsar('Registrar aceptación');
  await ve('Esperando refacción');
  await ve('Falta: Balata · V-brake (hay 0, se necesitan 1)');
  await foto('pc-29-esperando-refaccion');
  await pulsar('Registrar llegada de pieza');
  await abierto();
  await llenar({ cantidad: '4' });
  await pulsar('Registrar entrada');
  await cerrado();
  await ve('Llegó la pieza: Balata · V-brake (+4)');
  await ve('En reparación');
  igual(await existencia('Balata'), 4);
});

await paso('N32', 'RF-018 y CA-024: estadísticas, auditoría y logo en cada pantalla; nada se desborda a 360 px', async () => {
  await tamano(360, 740, true);
  for (const [hash, texto] of [['#/pendientes', 'Sin mecánico asignado (1)'], ['#/inventario', 'Balata · V-brake'],
    ['#/servicios', 'Cambio de cámara'], ['#/personal', 'Mateo Ruiz'], ['#/estadisticas', 'Ingresos esta semana'],
    ['#/auditoria', 'Corrección aprobada'], ['#/mas', 'Estadísticas'], ['#/orden/ORD-1001', 'Entregada por Recepción'],
    ['#/orden/ORD-1003/presupuesto', 'Guardar presupuesto'], ['#/orden/ORD-1002', 'Resolución de Óscar Ramírez']]) {
    await ir(hash, texto);
    await revisarCelular(hash);
    igual([hash, await js("[...document.querySelectorAll('.logo img')].every((i) => i.complete && i.naturalWidth > 0) && document.querySelectorAll('.logo img').length > 0")], [hash, true]);
  }
  await ir('#/estadisticas', 'Ingresos esta semana');
  await ve('$320.00'); // 100 + 150 + 50 + 20
  await foto('cel-15-estadisticas');
  await ir('#/inventario', 'Balata · V-brake');
  await foto('cel-16-inventario');
  igual(fallosPagina, []);
});

const fallas = resultados.filter((r) => r.resultado !== 'Pasa').length;
for (const r of resultados) console.log(`${r.resultado === 'Pasa' ? '✔' : '✖'} ${r.id} ${r.descripcion}${r.resultado === 'Pasa' ? '' : ` → ${r.observado}`}`);
console.log(`${resultados.length - fallas} de ${resultados.length} pasan. Capturas en ${CAPTURAS}`);
if (process.env.SALIDA) {
  const version = await (await fetch(`http://127.0.0.1:${puerto}/json/version`)).json();
  writeFileSync(process.env.SALIDA, JSON.stringify({ fecha: new Date().toISOString(), navegador: version.Browser, resultados }, null, 2));
}
await cdp('Browser.close').catch(() => {});
chromium.kill();
servidor.close();
await bd.end();
await esperar(300);
rmSync(perfil, { recursive: true, force: true });
process.exit(fallas ? 1 : 0);
