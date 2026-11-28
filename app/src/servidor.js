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

const TALLER = ['REC', 'PRO']; // PER-001
const PROPIETARIO = ['PRO']; // PER-013
const id = (texto) => Number(texto);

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
    async (c) => ({ estado: 201, usuario: await usuarios.crear(c.bd, c.actor, c.cuerpo) })],
  ['POST', /^\/api\/usuarios\/([1-9]\d{0,14})\/(desactivar|activar)$/, PROPIETARIO,
    async (c, [n, accion]) => ({ usuario: await usuarios.cambiarActivo(c.bd, c.actor, id(n), accion === 'activar') })],
  ['POST', /^\/api\/usuarios\/([1-9]\d{0,14})\/contrasena$/, PROPIETARIO,
    async (c, [n]) => ({ usuario: await usuarios.restablecer(c.bd, c.actor, id(n), c.cuerpo, c.token) })],

  // El teléfono viaja en el cuerpo para que no quede en direcciones ni en registros.
  ['POST', /^\/api\/clientes\/buscar$/, TALLER,
    async (c) => ({ clientes: await ordenes.buscarClientes(c.bd, c.cuerpo?.telefono) })],
  ['GET', /^\/api\/ordenes$/, TALLER, async (c) => ({ ordenes: await ordenes.listar(c.bd) })],
  ['POST', /^\/api\/ordenes$/, TALLER,
    async (c) => ({ estado: 201, orden: await ordenes.crear(c.bd, c.actor, c.cuerpo) })],
  ['GET', /^\/api\/ordenes\/(ORD-\d{1,12})$/, TALLER,
    async (c, [folio]) => ({ orden: await ordenes.detalle(c.bd, folio) })],
];

async function leerCuerpo(peticion) {
  if (!(peticion.headers['content-type'] || '').startsWith('application/json')) {
    throw new ErrorApp(415, 'ERR-002', 'La solicitud debe enviarse en formato JSON.');
  }
  const partes = [];
  let total = 0;
  for await (const parte of peticion) {
    total += parte.length;
    if (total > 10_000) throw new ErrorApp(413, 'ERR-002', 'La solicitud es demasiado grande.');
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

      const { estado = 200, ...datos } = await atender(contexto, coincidencia.slice(1));
      return json(estado, datos);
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
