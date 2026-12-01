// Servicio de Taller al Día: valida sesión, permisos y datos en cada solicitud (DEC-002, CAL-004).
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { crearPool } from './bd.js';
import { ErrorApp, sinSesion, sinPermiso } from './errores.js';
import { registrar } from './auditoria.js';
import * as sesiones from './sesiones.js';
import * as usuarios from './usuarios.js';
import * as ordenes from './ordenes.js';
import * as presupuestos from './presupuestos.js';
import * as servicios from './servicios.js';
import * as inventario from './inventario.js';
import * as operaciones from './operaciones.js';
import * as reportes from './reportes.js';
import { noSeBorra } from './errores.js';

const archivo = (nombre) => readFileSync(new URL(`../public/${nombre}`, import.meta.url));
const ESTATICOS = new Map([
  ['/', ['text/html; charset=utf-8', archivo('index.html')]],
  ['/app.js', ['text/javascript; charset=utf-8', archivo('app.js')]],
  ['/estilos.css', ['text/css; charset=utf-8', archivo('estilos.css')]],
  ['/manifest.webmanifest', ['application/manifest+json; charset=utf-8', archivo('manifest.webmanifest')]],
  // Logo provisional (RF-021) e íconos de la pestaña y de la pantalla de inicio del celular.
  ...['logo.png', 'icono-32.png', 'icono-192.png', 'icono-512.png'].map((n) => [`/${n}`, ['image/png', archivo(n)]]),
]);

const CABECERAS = {
  'Content-Security-Policy': "default-src 'self'; style-src 'self' https://fonts.googleapis.com; "
    + "font-src https://fonts.gstatic.com; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; "
    + "form-action 'self'",
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
};

const TALLER = ['REC', 'PRO']; // PER-001, PER-002, PER-010, PER-011
const PROPIETARIO = ['PRO']; // PER-003, PER-004, PER-005, PER-009, PER-012, PER-013
const MECANICO = ['MEC']; // PER-007, PER-008
const TODOS = ['REC', 'MEC', 'PRO'];
const id = (texto) => Number(texto);
const FOLIO = '(ORD-\\d{1,12})';
const NUM = '([1-9]\\d{0,14})';
const ruta = (texto) => new RegExp(`^${texto}$`);

// [método, ruta, roles permitidos (null = sin sesión), función]
const RUTAS = [
  ['POST', /^\/api\/sesion$/, null, async (c) => {
    const { usuario, token } = await usuarios.iniciarSesion(c.bd, c.cuerpo, c.minutosNuevos);
    await sesiones.cerrar(c.bd, c.token); // una sola cuenta abierta por navegador
    c.ponerCookie(token, c.minutosNuevos);
    return { usuario, minutosSinUso: c.minutosNuevos };
  }],
  ['DELETE', /^\/api\/sesion$/, null, async (c) => {
    await sesiones.cerrar(c.bd, c.token);
    c.ponerCookie(null);
    return {};
  }],
  // Cualquier solicitud con sesión renueva el plazo; la interfaz la usa para avisar que la persona sigue activa.
  ['GET', /^\/api\/sesion$/, ['REC', 'MEC', 'PRO'], async (c) => ({ usuario: c.actor, minutosSinUso: c.minutos })],

  ['GET', /^\/api\/usuarios$/, PROPIETARIO, async (c) => ({ usuarios: await usuarios.listar(c.bd) })],
  ['POST', /^\/api\/usuarios$/, PROPIETARIO,
    async (c) => ({ http: 201, usuario: await usuarios.crear(c.bd, c.actor, c.cuerpo) })],
  ['POST', /^\/api\/usuarios\/([1-9]\d{0,14})\/(desactivar|activar)$/, PROPIETARIO,
    async (c, [n, accion]) => ({ usuario: await usuarios.cambiarActivo(c.bd, c.actor, id(n), accion === 'activar') })],
  ['POST', /^\/api\/usuarios\/([1-9]\d{0,14})\/contrasena$/, PROPIETARIO,
    async (c, [n]) => ({ usuario: await usuarios.restablecer(c.bd, c.actor, id(n), c.cuerpo, c.token) })],

  // El teléfono viaja en el cuerpo para que no quede en direcciones ni en registros.
  ['POST', /^\/api\/clientes\/buscar$/, TALLER,
    async (c) => ({ clientes: await ordenes.buscarClientes(c.bd, c.cuerpo?.telefono) })],
  // RF-007: el texto buscado (nombre o teléfono) viaja en el cuerpo, no en la dirección.
  ['GET', /^\/api\/ordenes$/, TODOS, async (c) => ({ ordenes: await ordenes.listar(c.bd, c.actor) })],
  ['POST', /^\/api\/ordenes\/buscar$/, TALLER,
    async (c) => ({ ordenes: await ordenes.listar(c.bd, c.actor, c.cuerpo?.q) })],
  ['POST', /^\/api\/ordenes$/, TALLER,
    async (c) => ({ http: 201, orden: await ordenes.crear(c.bd, c.actor, c.cuerpo) })],
  ['GET', ruta(`/api/ordenes/${FOLIO}`), TODOS,
    async (c, [folio]) => ({ orden: await ordenes.detalle(c.bd, c.actor, folio) })],
  // PER-014 y RN-001: nada se borra; la orden se cancela con un motivo (ERR-006).
  ['DELETE', ruta(`/api/ordenes/${FOLIO}(?:/presupuestos/${NUM})?`), TALLER, async () => { throw noSeBorra(); }],

  // RF-003, RF-004, RF-005 y RF-009
  ['POST', ruta(`/api/ordenes/${FOLIO}/presupuestos`), TALLER,
    async (c, [folio]) => ({ http: 201, ...await presupuestos.crear(c.bd, c.actor, folio, c.cuerpo) })],
  ['POST', ruta(`/api/ordenes/${FOLIO}/presupuestos/${NUM}`), TALLER,
    async (c, [folio, v]) => presupuestos.editar(c.bd, c.actor, folio, id(v), c.cuerpo)],
  ['POST', ruta(`/api/ordenes/${FOLIO}/presupuestos/${NUM}/autorizar`), PROPIETARIO,
    async (c, [folio, v]) => presupuestos.autorizar(c.bd, c.actor, folio, id(v), c.cuerpo)],
  ['POST', ruta(`/api/ordenes/${FOLIO}/presupuestos/${NUM}/respuesta`), TALLER,
    async (c, [folio, v]) => presupuestos.responder(c.bd, c.actor, folio, id(v), c.cuerpo)],

  ['POST', ruta(`/api/ordenes/${FOLIO}/mecanico`), PROPIETARIO, // RF-006
    async (c, [folio]) => ordenes.asignar(c.bd, c.actor, folio, c.cuerpo)],
  ['POST', ruta(`/api/ordenes/${FOLIO}/observaciones`), TODOS, // RF-008
    async (c, [folio]) => ({ http: 201, entrada: await ordenes.observar(c.bd, c.actor, folio, c.cuerpo) })],
  ['POST', ruta(`/api/ordenes/${FOLIO}/piezas`), MECANICO, // RF-010
    async (c, [folio]) => ordenes.confirmarPiezas(c.bd, c.actor, folio, c.cuerpo)],
  ['POST', ruta(`/api/ordenes/${FOLIO}/pagos`), TALLER, // RF-015
    async (c, [folio]) => ({ http: 201, ...await ordenes.pagar(c.bd, c.actor, folio, c.cuerpo) })],
  ['POST', ruta(`/api/ordenes/${FOLIO}/entregar`), TALLER, // RF-016
    async (c, [folio]) => ordenes.entregar(c.bd, c.actor, folio)],
  ['POST', ruta(`/api/ordenes/${FOLIO}/cancelar`), TALLER, // RF-017
    async (c, [folio]) => ordenes.cancelar(c.bd, c.actor, folio, c.cuerpo)],
  ['POST', ruta(`/api/ordenes/${FOLIO}/revision`), PROPIETARIO,
    async (c, [folio]) => ordenes.resolverRevision(c.bd, c.actor, folio, c.cuerpo)],
  ['POST', ruta(`/api/ordenes/${FOLIO}/devolucion`), TALLER,
    async (c, [folio]) => ordenes.devolver(c.bd, c.actor, folio)],

  // RF-002 catálogo de servicios
  ['GET', /^\/api\/servicios$/, TALLER, async (c) => ({ servicios: await servicios.listar(c.bd) })],
  ['POST', /^\/api\/servicios$/, PROPIETARIO,
    async (c) => ({ http: 201, servicio: await servicios.crear(c.bd, c.actor, c.cuerpo) })],
  ['POST', ruta(`/api/servicios/${NUM}`), PROPIETARIO,
    async (c, [n]) => ({ servicio: await servicios.editar(c.bd, c.actor, id(n), c.cuerpo) })],

  // RF-011 a RF-014 inventario y correcciones
  ['GET', /^\/api\/inventario$/, TODOS, async (c) => inventario.listar(c.bd, c.actor)],
  ['POST', /^\/api\/inventario$/, PROPIETARIO,
    async (c) => ({ http: 201, variante: await inventario.crear(c.bd, c.actor, c.cuerpo) })],
  ['POST', ruta(`/api/inventario/${NUM}`), PROPIETARIO,
    async (c, [n]) => ({ variante: await inventario.editar(c.bd, c.actor, id(n), c.cuerpo) })],
  ['POST', ruta(`/api/inventario/${NUM}/entrada`), PROPIETARIO,
    async (c, [n]) => ({ http: 201, ...await inventario.entrada(c.bd, c.actor, id(n), c.cuerpo) })],
  ['GET', ruta(`/api/inventario/${NUM}/movimientos`), TALLER,
    async (c, [n]) => inventario.movimientos(c.bd, id(n))],
  ['POST', ruta(`/api/movimientos/${NUM}/correccion`), MECANICO,
    async (c, [n]) => ({ http: 201, correccion: await inventario.solicitarCorreccion(c.bd, c.actor, id(n), c.cuerpo) })],
  ['POST', ruta(`/api/correcciones/${NUM}/aprobar`), PROPIETARIO,
    async (c, [n]) => inventario.aprobarCorreccion(c.bd, c.actor, id(n), c.cuerpo)],
  ['POST', ruta(`/api/correcciones/${NUM}/rechazar`), PROPIETARIO,
    async (c, [n]) => inventario.rechazarCorreccion(c.bd, c.actor, id(n))],

  // RF-020: «Comprobar» una operación cuya respuesta no llegó.
  ['GET', /^\/api\/operaciones\/([A-Za-z0-9_-]{8,64})$/, TODOS,
    async (c, [clave]) => operaciones.consultar(c.bd, c.actor, clave)],

  // Pantallas del propietario
  ['GET', /^\/api\/pendientes$/, PROPIETARIO, async (c) => reportes.pendientes(c.bd)],
  ['GET', /^\/api\/personal$/, PROPIETARIO, async (c) => reportes.personal(c.bd)],
  ['GET', /^\/api\/estadisticas$/, PROPIETARIO, async (c) => reportes.estadisticas(c.bd)], // RF-018
  ['GET', /^\/api\/auditoria$/, PROPIETARIO, async (c) => ({ registros: await reportes.auditoria(c.bd) })],
];

async function leerCuerpo(peticion) {
  if (!(peticion.headers['content-type'] || '').startsWith('application/json')) {
    throw new ErrorApp(415, 'ERR-002', 'La solicitud debe enviarse en formato JSON.');
  }
  const partes = [];
  let total = 0;
  for await (const parte of peticion) {
    total += parte.length;
    if (total > 20_000) throw new ErrorApp(413, 'ERR-002', 'La solicitud es demasiado grande.');
    partes.push(parte);
  }
  try {
    return JSON.parse(Buffer.concat(partes).toString('utf8'));
  } catch {
    throw new ErrorApp(400, 'ERR-002', 'No se pudo leer la solicitud.');
  }
}

function mismoOrigen(peticion) {
  const origen = peticion.headers.origin;
  if (!origen) return true;
  try {
    return new URL(origen).host === peticion.headers.host;
  } catch {
    return false;
  }
}

export function crearServidor(bd, { produccion = false } = {}) {
  const base = { ...CABECERAS };
  if (produccion) base['Strict-Transport-Security'] = 'max-age=31536000';

  return createServer(async (peticion, respuesta) => {
    const ruta = (peticion.url || '/').split('?')[0];
    const cabeceras = { ...base };
    const responder = (estado, tipo, cuerpo) => {
      respuesta.writeHead(estado, { ...cabeceras, 'Content-Type': tipo });
      respuesta.end(peticion.method === 'HEAD' ? undefined : cuerpo);
    };
    const json = (estado, datos) => {
      cabeceras['Cache-Control'] = 'no-store';
      responder(estado, 'application/json; charset=utf-8', JSON.stringify(datos));
    };
    let actor = null;

    try {
      const estatico = ESTATICOS.get(ruta);
      if (estatico && ['GET', 'HEAD'].includes(peticion.method)) {
        cabeceras['Cache-Control'] = 'no-cache';
        return responder(200, ...estatico);
      }
      if (ruta === '/salud') {
        await bd.query('select 1');
        return json(200, { ok: true });
      }

      const hallada = RUTAS.map((r) => [r, r[1].exec(ruta)]).find(([r, m]) => m && r[0] === peticion.method);
      if (!hallada) return json(404, { codigo: 'ERR-001', mensaje: 'Acceso no autorizado' });
      const [[metodo, , roles, atender], coincidencia] = hallada;

      if (metodo !== 'GET' && !mismoOrigen(peticion)) throw sinPermiso();
      const token = sesiones.leerToken(peticion);
      const contexto = {
        bd, token, actor: null, minutos: null, cuerpo: undefined,
        minutosNuevos: sesiones.minutosPara(peticion), // plazo de una sesión que se abra con esta solicitud
        ponerCookie: (t, minutos) => { cabeceras['Set-Cookie'] = sesiones.cookie(t, { segura: produccion, minutos }); },
      };
      // Orden de evaluación del SRS: sesión y permiso antes que los datos.
      if (roles) {
        const sesion = await sesiones.usuarioDe(bd, token);
        if (!sesion) {
          if (token) contexto.ponerCookie(null);
          throw sinSesion();
        }
        actor = contexto.actor = sesion.usuario;
        contexto.minutos = sesion.minutos;
        contexto.ponerCookie(token, sesion.minutos); // renueva el plazo (15 minutos o 7 días)
        if (!roles.includes(actor.rol)) throw sinPermiso();
      }
      if (metodo === 'POST') contexto.cuerpo = await leerCuerpo(peticion);

      // «http» es el código de la respuesta; «estado» queda libre para el estado de la orden.
      const { http = 200, ...datos } = await atender(contexto, coincidencia.slice(1));
      return json(http, datos);
    } catch (e) {
      if (e instanceof ErrorApp) {
        // ERR-001 se registra en auditoría (salvo la consulta rutinaria de "¿tengo sesión?").
        const rutinaria = peticion.method === 'GET' && ruta === '/api/sesion';
        const yaRegistrado = peticion.method === 'POST' && ruta === '/api/sesion';
        if (e.codigo === 'ERR-001' && !rutinaria && !yaRegistrado) {
          await registrar(bd, actor?.id, 'acceso_denegado', `${peticion.method} ${ruta}`).catch(() => {});
        }
        return json(e.estado, { codigo: e.codigo, mensaje: e.message, ...e.extra });
      }
      if (e.code === 'P0006') { // un disparador de la base protegió un registro (RN-001, RN-016)
        const err = noSeBorra();
        return json(err.estado, { codigo: err.codigo, mensaje: err.message });
      }
      const referencia = randomBytes(4).toString('hex'); // ERR-010
      console.error(`Incidente ${referencia}:`, e.code || '', e.message);
      return json(500, {
        codigo: 'ERR-010',
        mensaje: `Ocurrió un problema y no se completó la operación. Referencia: ${referencia}.`,
      });
    }
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const pool = crearPool();
  const puerto = Number(process.env.PORT || 3000);
  const servidor = crearServidor(pool, { produccion: process.env.NODE_ENV === 'production' });
  servidor.listen(puerto, () => console.log(`Taller al Día escuchando en el puerto ${puerto}`));
  for (const senal of ['SIGINT', 'SIGTERM']) {
    process.on(senal, () => servidor.close(() => pool.end().then(() => process.exit(0))));
  }
}
