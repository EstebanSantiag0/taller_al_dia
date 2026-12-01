// Pruebas del servicio de la Entrega 1 (RF-019 y RF-001). Se ejecutan con: npm test
// Todos los datos son FICTICIOS.
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { randomBytes, createHash } from 'node:crypto';
import { crearPool } from '../src/bd.js';
import { crearServidor } from '../src/servidor.js';

if (new URL(process.env.DATABASE_URL).hostname !== '127.0.0.1') {
  throw new Error('Las pruebas solo se ejecutan contra la base temporal (use npm test).');
}

const bd = crearPool();
const CLAVE = randomBytes(9).toString('base64url'); // contraseña de prueba, distinta en cada ejecución
const NUEVA = randomBytes(9).toString('base64url');
let servidor, base;

async function escuchar(s) {
  await new Promise((listo) => s.listen(0, '127.0.0.1', listo));
  return `http://127.0.0.1:${s.address().port}`;
}

/** Un navegador mínimo: guarda su cookie de sesión. */
function navegador(raiz = () => base) {
  let galleta = '';
  const pedir = async (metodo, ruta, cuerpo, cabeceras = {}) => {
    const r = await fetch(raiz() + ruta, {
      method: metodo,
      headers: { ...(metodo === 'POST' ? { 'Content-Type': 'application/json' } : {}),
        ...(galleta ? { Cookie: galleta } : {}), ...cabeceras },
      body: metodo === 'POST' ? JSON.stringify(cuerpo ?? {}) : undefined,
    });
    const nueva = r.headers.get('set-cookie');
    if (nueva) galleta = nueva.includes('Max-Age=0') ? '' : nueva.split(';')[0];
    return { estado: r.status, datos: await r.json(), cabeceras: r.headers };
  };
  return {
    get: (ruta, h) => pedir('GET', ruta, undefined, h),
    post: (ruta, cuerpo, h) => pedir('POST', ruta, cuerpo, h),
    salir: () => pedir('DELETE', '/api/sesion'),
    entrar: (usuario, contrasena = CLAVE, h) => pedir('POST', '/api/sesion', { usuario, contrasena }, h),
    get galleta() { return galleta; },
    set galleta(v) { galleta = v; },
  };
}

// Navegadores de prueba para PEN-005 (M15-4): el plazo depende del dispositivo con que se inicia sesión.
const COMPUTADORA = { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36' };
const CELULAR = { 'User-Agent': 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36' };
const TABLETA = { 'User-Agent': 'Mozilla/5.0 (Linux; Android 13; SM-X200) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36' };
/** Hace como si la sesión de ese navegador llevara ese tiempo sin actividad (solo esa). */
const envejecer = (b, intervalo) => bd.query('update taller.sesion set ultimo_uso = now() - $2::interval where token_hash = $1',
  [createHash('sha256').update(b.galleta.split('=')[1]).digest('hex'), intervalo]);

const contar = async (tabla) => (await bd.query(`select count(*)::int as n from taller.${tabla}`)).rows[0].n;
const totales = async () => [await contar('cliente'), await contar('bicicleta'), await contar('orden')];

const oscar = navegador();
const recepcion = navegador();
const mecanico = navegador();
const ids = {};

const crearPropietario = () => execFileSync(process.execPath, ['scripts/crear-propietario.js'], {
  env: { ...process.env, PROPIETARIO_USUARIO: 'oscar', PROPIETARIO_NOMBRE: 'Óscar Ramírez',
    PROPIETARIO_CONTRASENA: CLAVE },
  stdio: ['ignore', 'pipe', 'pipe'],
});

before(async () => {
  crearPropietario();
  servidor = crearServidor(bd);
  base = await escuchar(servidor);
});

after(async () => {
  servidor.close();
  await bd.end();
});

describe('RF-019 · cuentas, roles y sesiones', () => {
  test('la contraseña se guarda cifrada con scrypt (CAL-004)', async () => {
    const { rows } = await bd.query("select hash from taller.usuario where usuario = 'oscar'");
    assert.match(rows[0].hash, /^scrypt\$/);
    assert.ok(!rows[0].hash.includes(CLAVE));
  });

  test('sin usuario o contraseña: ERR-002 con los dos campos', async () => {
    const r = await navegador().post('/api/sesion', {});
    assert.equal(r.estado, 400);
    assert.equal(r.datos.codigo, 'ERR-002');
    assert.deepEqual(Object.keys(r.datos.campos).sort(), ['contrasena', 'usuario']);
  });

  test('contraseña equivocada y usuario inexistente reciben la misma respuesta', async () => {
    const a = await navegador().entrar('oscar', 'equivocada-123');
    const b = await navegador().entrar('nadie', 'equivocada-123');
    assert.equal(a.estado, 401);
    assert.deepEqual(a.datos, b.datos);
  });

  test('el propietario inicia sesión con una cookie HttpOnly y SameSite=Strict', async () => {
    const r = await oscar.entrar('OSCAR');
    assert.equal(r.estado, 200);
    assert.equal(r.datos.usuario.rol, 'PRO');
    assert.equal(r.datos.usuario.hash, undefined);
    const galleta = r.cabeceras.get('set-cookie');
    assert.match(galleta, /HttpOnly/);
    assert.match(galleta, /SameSite=Strict/);
    assert.match(galleta, /Max-Age=900/); // computadora: 15 minutos (M15-4)
    assert.equal(r.datos.minutosSinUso, 15);
    assert.equal((await oscar.get('/api/sesion')).datos.usuario.usuario, 'oscar');
  });

  test('en producción la cookie es Secure y se exige HTTPS (HSTS)', async () => {
    const s = crearServidor(bd, { produccion: true });
    const raiz = await escuchar(s);
    const r = await navegador(() => raiz).entrar('oscar');
    s.close();
    assert.match(r.cabeceras.get('set-cookie'), /; Secure/);
    assert.ok(r.cabeceras.get('strict-transport-security'));
  });

  test('el propietario crea cuentas de Recepción y mecánico', async () => {
    for (const [usuario, nombre, rol] of [['recepcion', 'Recepción', 'REC'], ['mateo.ruiz', 'Mateo Ruiz', 'MEC']]) {
      const r = await oscar.post('/api/usuarios', { usuario, nombre, rol, contrasena: CLAVE });
      assert.equal(r.estado, 201);
      assert.equal(r.datos.usuario.activo, true);
      ids[rol] = r.datos.usuario.id;
    }
    assert.equal((await recepcion.entrar('recepcion')).estado, 200);
    assert.equal((await mecanico.entrar('mateo.ruiz')).estado, 200);
  });

  test('nombre de usuario único sin importar mayúsculas (DAT-011)', async () => {
    const r = await oscar.post('/api/usuarios', { usuario: 'Recepcion', nombre: 'Otra', rol: 'REC', contrasena: CLAVE });
    assert.equal(r.estado, 400);
    assert.ok(r.datos.campos.usuario);
  });

  test('rechaza rol inexistente y datos faltantes, marcando cada campo', async () => {
    const antes = await contar('usuario');
    const r = await oscar.post('/api/usuarios', { usuario: 'a b', nombre: ' ', rol: 'ADMIN', contrasena: '' });
    assert.equal(r.estado, 400);
    assert.deepEqual(Object.keys(r.datos.campos).sort(), ['contrasena', 'nombre', 'rol', 'usuario']);
    assert.equal(await contar('usuario'), antes);
  });

  test('límite de contraseña: 7 se rechaza, 8 se acepta', async () => {
    const cuenta = { usuario: 'limite', nombre: 'Prueba de límite', rol: 'MEC' };
    assert.equal((await oscar.post('/api/usuarios', { ...cuenta, contrasena: '1234567' })).estado, 400);
    assert.equal((await oscar.post('/api/usuarios', { ...cuenta, contrasena: '12345678' })).estado, 201);
  });

  test('sin sesión no se accede a nada: ERR-001 «Inicie sesión»', async () => {
    for (const ruta of ['/api/ordenes', '/api/usuarios', '/api/sesion', '/api/ordenes/ORD-1001']) {
      const r = await navegador().get(ruta);
      assert.equal(r.estado, 401, ruta);
      assert.equal(r.datos.mensaje, 'Inicie sesión');
    }
    assert.equal((await navegador().post('/api/ordenes', {})).estado, 401);
  });

  test('Recepción y mecánico no administran usuarios: ERR-001 y queda en auditoría', async () => {
    const antes = await contar('usuario');
    const auditados = await contar('auditoria');
    for (const quien of [recepcion, mecanico]) {
      assert.equal((await quien.get('/api/usuarios')).estado, 403);
      for (const ruta of ['/api/usuarios', `/api/usuarios/${ids.REC}/desactivar`,
        `/api/usuarios/${ids.REC}/activar`, `/api/usuarios/${ids.REC}/contrasena`]) {
        const r = await quien.post(ruta, { usuario: 'colado', nombre: 'X', rol: 'PRO', contrasena: CLAVE });
        assert.equal(r.estado, 403, ruta);
        assert.equal(r.datos.codigo, 'ERR-001');
      }
    }
    assert.equal(await contar('usuario'), antes);
    assert.equal(await contar('auditoria'), auditados + 10);
  });

  test('rechaza solicitudes de otro origen y cuerpos que no son JSON', async () => {
    const otro = await oscar.post('/api/usuarios', {}, { Origin: 'https://sitio-ajeno.example' });
    assert.equal(otro.estado, 403);
    const texto = await oscar.post('/api/usuarios', {}, { 'Content-Type': 'text/plain' });
    assert.equal(texto.estado, 415);
  });

  test('CA-022 / CP-022: una cuenta desactivada pierde su sesión y no puede iniciar sesión', async () => {
    assert.equal((await recepcion.get('/api/sesion')).estado, 200);
    const r = await oscar.post(`/api/usuarios/${ids.REC}/desactivar`);
    assert.equal(r.estado, 200);
    assert.equal(r.datos.usuario.activo, false);
    assert.equal((await recepcion.get('/api/ordenes')).estado, 401);
    const intento = await navegador().entrar('recepcion');
    assert.equal(intento.estado, 403);
    assert.match(intento.datos.mensaje, /no puede iniciar sesión/);
    assert.equal(intento.cabeceras.get('set-cookie'), null);
    // Sin la contraseña correcta no se revela que está desactivada.
    assert.equal((await navegador().entrar('recepcion', 'equivocada-123')).datos.mensaje,
      'Usuario o contraseña incorrectos.');
  });

  // CA-022, primera parte (Recepción intenta autorizar un precio o una corrección): test/entrega2.test.js.

  test('el propietario vuelve a activar la cuenta', async () => {
    assert.equal((await oscar.post(`/api/usuarios/${ids.REC}/activar`)).estado, 200);
    assert.equal((await recepcion.entrar('recepcion')).estado, 200);
  });

  test('el propietario no puede desactivar su propia cuenta', async () => {
    const yo = (await oscar.get('/api/sesion')).datos.usuario.id;
    const r = await oscar.post(`/api/usuarios/${yo}/desactivar`);
    assert.equal(r.estado, 409);
    assert.equal((await oscar.get('/api/sesion')).estado, 200);
  });

  test('restablecer contraseña cierra las sesiones y solo sirve la nueva', async () => {
    const r = await oscar.post(`/api/usuarios/${ids.MEC}/contrasena`, { contrasena: NUEVA });
    assert.equal(r.estado, 200);
    assert.equal((await mecanico.get('/api/sesion')).estado, 401);
    assert.equal((await mecanico.entrar('mateo.ruiz', CLAVE)).estado, 401);
    assert.equal((await mecanico.entrar('mateo.ruiz', NUEVA)).estado, 200);
  });

  test('PEN-005 (M15-4): en computadora la sesión sigue a los 14 min 50 s sin actividad y renueva el plazo', async () => {
    const b = navegador();
    const r = await b.entrar('recepcion', CLAVE, COMPUTADORA);
    assert.match(r.cabeceras.get('set-cookie'), /Max-Age=900\b/);
    assert.equal(r.datos.minutosSinUso, 15);
    await envejecer(b, '14 minutes 50 seconds');
    const s = await b.get('/api/sesion', COMPUTADORA);
    assert.equal(s.estado, 200);
    assert.equal(s.datos.minutosSinUso, 15);
    assert.match(s.cabeceras.get('set-cookie'), /Max-Age=900\b/);
    await envejecer(b, '14 minutes 50 seconds'); // el plazo empezó de nuevo con la solicitud anterior
    assert.equal((await b.get('/api/sesion', COMPUTADORA)).estado, 200);
  });

  test('PEN-005 (M15-4): en computadora la sesión se cierra al pasar 15 minutos sin actividad', async () => {
    const b = navegador();
    await b.entrar('recepcion', CLAVE, COMPUTADORA);
    await envejecer(b, '15 minutes 1 second');
    const r = await b.get('/api/sesion', COMPUTADORA);
    assert.equal(r.estado, 401);
    assert.match(r.cabeceras.get('set-cookie'), /Max-Age=0/);
    assert.equal((await b.post('/api/clientes/buscar', { telefono: '5512345678' }, COMPUTADORA)).estado, 401);
  });

  test('PEN-005 (M15-4): en un celular Android la sesión dura 7 días sin actividad', async () => {
    const b = navegador();
    const r = await b.entrar('oscar', CLAVE, CELULAR);
    assert.match(r.cabeceras.get('set-cookie'), /Max-Age=604800\b/);
    assert.equal(r.datos.minutosSinUso, 7 * 24 * 60);
    await envejecer(b, '6 days 23 hours');
    assert.equal((await b.get('/api/sesion', CELULAR)).estado, 200);
    await envejecer(b, '7 days 1 minute');
    assert.equal((await b.get('/api/sesion', CELULAR)).estado, 401);
  });

  test('PEN-005 (M15-4): una tableta cuenta como computadora y cambiar de navegador no alarga el plazo', async () => {
    const b = navegador();
    assert.match((await b.entrar('oscar', CLAVE, TABLETA)).cabeceras.get('set-cookie'), /Max-Age=900\b/);
    const r = await b.get('/api/sesion', CELULAR); // la misma cookie, ahora anunciándose como celular
    assert.equal(r.datos.minutosSinUso, 15);
    assert.match(r.cabeceras.get('set-cookie'), /Max-Age=900\b/);
    await envejecer(b, '15 minutes 1 second');
    assert.equal((await b.get('/api/sesion', CELULAR)).estado, 401);
  });

  test('PEN-005: las sesiones vencidas se borran al abrir otra y las vigentes se conservan', async () => {
    const vieja = navegador();
    await vieja.entrar('mateo.ruiz', NUEVA, COMPUTADORA);
    await envejecer(vieja, '16 minutes');
    const vencidas = async () => (await bd.query(
      'select count(*)::int as n from taller.sesion where ultimo_uso <= now() - make_interval(mins => minutos_sin_uso)')).rows[0].n;
    assert.ok(await vencidas() >= 1);
    await navegador().entrar('mateo.ruiz', NUEVA, CELULAR);
    assert.equal(await vencidas(), 0);
    for (const b of [oscar, recepcion, mecanico]) assert.equal((await b.get('/api/sesion')).estado, 200);
  });

  const fallar = async (usuario, veces) => {
    const estados = [];
    for (let i = 0; i < veces; i++) estados.push((await navegador().entrar(usuario, 'equivocada-123')).estado);
    return estados;
  };
  const vencerBloqueo = () => bd.query("update taller.intento set bloqueado_hasta = now() - interval '1 second'");

  test('límite de intentos: dos fallas todavía permiten entrar y la cuenta empieza de nuevo', async () => {
    assert.deepEqual(await fallar('recepcion', 2), [401, 401]);
    assert.equal((await navegador().entrar('recepcion')).estado, 200);
    assert.deepEqual(await fallar('recepcion', 2), [401, 401]);
    assert.equal((await navegador().entrar('recepcion')).estado, 200);
  });

  test('límite de intentos: la tercera falla bloquea, incluso con la contraseña correcta', async () => {
    assert.deepEqual(await fallar('recepcion', 3), [401, 401, 429]);
    const r = await navegador().entrar('recepcion');
    assert.equal(r.estado, 429);
    assert.match(r.datos.mensaje, /Demasiados intentos\. Espere 15 minutos/);
    assert.equal(r.cabeceras.get('set-cookie'), null);
    // Una sesión que ya estaba abierta sigue funcionando.
    assert.equal((await recepcion.get('/api/sesion')).estado, 200);
  });

  test('límite de intentos: seguir probando no alarga el bloqueo y al vencer se puede entrar', async () => {
    const hasta = async () => (await bd.query("select bloqueado_hasta from taller.intento where usuario = 'recepcion'")).rows[0].bloqueado_hasta;
    const antes = await hasta();
    await fallar('recepcion', 2);
    assert.deepEqual(await hasta(), antes);
    await vencerBloqueo();
    assert.deepEqual(await fallar('recepcion', 1), [401]);
    assert.equal((await navegador().entrar('recepcion')).estado, 200);
  });

  test('límite de intentos: una cuenta inexistente responde igual que una real', async () => {
    const respuestas = async (usuario) => {
      const lista = [];
      for (let i = 0; i < 4; i++) {
        const r = await navegador().entrar(usuario, 'equivocada-123');
        lista.push([r.estado, r.datos.mensaje]);
      }
      return lista;
    };
    assert.deepEqual(await respuestas('no.existe'), await respuestas('limite'));
    await vencerBloqueo();
  });

  test('límite de intentos: diez simultáneos no consiguen más de tres revisiones', async () => {
    const estados = (await Promise.all(Array.from({ length: 10 },
      () => navegador().entrar('simultaneo', 'equivocada-123')))).map((r) => r.estado);
    assert.equal(estados.filter((e) => e === 401).length, 2);
    assert.equal(estados.filter((e) => e === 429).length, 8);
    const { rows } = await bd.query("select count(*)::int as n from taller.auditoria where accion = 'inicio_fallido' and detalle = 'simultaneo'");
    assert.equal(rows[0].n, 3);
  });

  test('límite de intentos: el propietario desbloquea al cambiar la contraseña o al reactivar', async () => {
    await fallar('recepcion', 3);
    assert.equal((await oscar.post(`/api/usuarios/${ids.REC}/contrasena`, { contrasena: CLAVE })).estado, 200);
    assert.equal((await recepcion.entrar('recepcion')).estado, 200);
    await fallar('recepcion', 3);
    await oscar.post(`/api/usuarios/${ids.REC}/desactivar`);
    await oscar.post(`/api/usuarios/${ids.REC}/activar`);
    assert.equal((await recepcion.entrar('recepcion')).estado, 200);
  });

  test('límite de intentos: el programa de la terminal desbloquea al propietario', async () => {
    await fallar('oscar', 3);
    assert.equal((await navegador().entrar('oscar')).estado, 429);
    crearPropietario();
    assert.equal((await oscar.entrar('oscar')).estado, 200);
  });

  test('cerrar sesión invalida el identificador en el servicio', async () => {
    const b = navegador();
    await b.entrar('recepcion');
    const copia = b.galleta;
    await b.salir();
    b.galleta = copia;
    assert.equal((await b.get('/api/sesion')).estado, 401);
  });
});

const orden = (cambios = {}) => ({
  cliente: { nombre: 'Juan Pérez', telefono: '5550000001', ...cambios.cliente },
  bicicleta: { marca: 'Benotto', tipo: 'Montaña', color: 'Rojo', rodada: '26', ...cambios.bicicleta },
  comoLlega: cambios.comoLlega ?? 'Llanta trasera ponchada',
  trabajo: cambios.trabajo ?? 'Cambiar cámara trasera',
});

/** La solicitud se rechaza con ERR-002 en esos campos y no se crea nada. */
async function rechaza(cuerpo, ...campos) {
  const antes = await totales();
  const r = await recepcion.post('/api/ordenes', cuerpo);
  assert.equal(r.estado, 400, JSON.stringify(r.datos));
  assert.equal(r.datos.codigo, 'ERR-002');
  assert.deepEqual(Object.keys(r.datos.campos).sort(), campos.sort());
  assert.deepEqual(await totales(), antes);
}

describe('RF-001 · recibir una bicicleta', () => {
  let primera;

  test('CA-001 / CP-001: dos bicicletas válidas reciben folios distintos en Recibida', async () => {
    const a = await recepcion.post('/api/ordenes', orden());
    const b = await oscar.post('/api/ordenes', orden({ cliente: { nombre: 'Ana López', telefono: '55 5000-0002' } }));
    assert.equal(a.estado, 201);
    assert.equal(b.estado, 201);
    assert.equal(a.datos.orden.estado, 'Recibida');
    assert.equal(b.datos.orden.estado, 'Recibida');
    assert.match(a.datos.orden.folio, /^ORD-\d+$/);
    assert.notEqual(a.datos.orden.folio, b.datos.orden.folio);
    assert.equal(b.datos.orden.telefono, '5550000002');
    assert.equal(a.datos.orden.numeroSerie, null);
    assert.deepEqual(a.datos.orden.bitacora.map((e) => [e.autor, e.texto]), [['Recepción', 'Recibida.']]);
    primera = a.datos.orden;
  });

  test('CP-001: teléfono vacío → ERR-002 sin registro', () => rechaza(orden({ cliente: { telefono: '' } }), 'telefono'));
  test('CA-001: nombre vacío → ERR-002 sin registro', () => rechaza(orden({ cliente: { nombre: '   ' } }), 'nombre'));

  test('teléfono: 9 y 11 dígitos o letras se rechazan (DAT-001)', async () => {
    for (const telefono of ['123', '555000000', '55500000011', 'abc', '55500000a1', '+525550000001']) {
      await rechaza(orden({ cliente: { telefono } }), 'telefono');
    }
  });

  test('nombre: 1 y 101 caracteres se rechazan; 2 y 100 se aceptan (DAT-001)', async () => {
    await rechaza(orden({ cliente: { nombre: 'A', telefono: '5550000010' } }), 'nombre');
    await rechaza(orden({ cliente: { nombre: 'A'.repeat(101), telefono: '5550000010' } }), 'nombre');
    for (const [nombre, telefono] of [['Al', '5550000011'], ['Á'.repeat(100), '5550000012']]) {
      assert.equal((await recepcion.post('/api/ordenes', orden({ cliente: { nombre, telefono } }))).estado, 201);
    }
  });

  test('cómo llega y trabajo: obligatorios y hasta 500 caracteres (DAT-003)', async () => {
    const cliente = { telefono: '5550000013' };
    await rechaza(orden({ cliente, comoLlega: '' }), 'comoLlega');
    await rechaza(orden({ cliente, trabajo: '  ' }), 'trabajo');
    await rechaza(orden({ cliente, comoLlega: 'x'.repeat(501), trabajo: 'y'.repeat(501) }), 'comoLlega', 'trabajo');
    const r = await recepcion.post('/api/ordenes', orden({ cliente, comoLlega: 'x'.repeat(500), trabajo: 'y'.repeat(500) }));
    assert.equal(r.estado, 201);
  });

  test('datos de la bicicleta obligatorios, número de serie opcional (DAT-002)', async () => {
    await rechaza(orden({ bicicleta: { marca: '', tipo: '', color: '', rodada: '' } }), 'marca', 'tipo', 'color', 'rodada');
    await rechaza(orden({ bicicleta: { marca: 'm'.repeat(41), numeroSerie: 's'.repeat(41) } }), 'marca', 'numeroSerie');
  });

  test('un cuerpo vacío o de tipos equivocados se rechaza sin fallar', async () => {
    const campos = ['color', 'comoLlega', 'marca', 'nombre', 'rodada', 'telefono', 'tipo', 'trabajo'];
    await rechaza({}, ...campos);
    await rechaza({ cliente: 5, bicicleta: [], comoLlega: 7, trabajo: {} }, ...campos);
  });

  test('si el teléfono ya existe, se ofrece el cliente registrado y no se crea nada', async () => {
    const antes = await totales();
    const r = await recepcion.post('/api/ordenes', orden());
    assert.equal(r.estado, 409);
    assert.equal(r.datos.codigo, 'CLIENTE_REGISTRADO');
    assert.equal(r.datos.clientes[0].nombre, 'Juan Pérez');
    assert.equal(r.datos.clientes[0].bicicletas.length, 1);
    assert.deepEqual(await totales(), antes);
    const busqueda = await recepcion.post('/api/clientes/buscar', { telefono: '55 5000 0001' });
    assert.deepEqual(busqueda.datos.clientes, r.datos.clientes);
  });

  test('reutiliza cliente y bicicleta registrados: solo se crea la orden', async () => {
    const [cliente] = (await recepcion.post('/api/clientes/buscar', { telefono: '5550000001' })).datos.clientes;
    const [c, b, o] = await totales();
    const r = await recepcion.post('/api/ordenes', {
      cliente: { id: cliente.id }, bicicleta: { id: cliente.bicicletas[0].id },
      comoLlega: 'Sin accesorios', trabajo: 'Servicio general' });
    assert.equal(r.estado, 201);
    assert.equal(r.datos.orden.cliente, 'Juan Pérez');
    assert.deepEqual(await totales(), [c, b, o + 1]);
  });

  test('no permite usar la bicicleta de otro cliente', async () => {
    const buscar = async (telefono) => (await recepcion.post('/api/clientes/buscar', { telefono })).datos.clientes[0];
    const juan = await buscar('5550000001');
    const ana = await buscar('5550000002');
    await rechaza({ cliente: { id: juan.id }, bicicleta: { id: ana.bicicletas[0].id }, comoLlega: 'x', trabajo: 'y' },
      'bicicleta');
    await rechaza({ cliente: { id: 999999 }, bicicleta: orden().bicicleta, comoLlega: 'x', trabajo: 'y' }, 'cliente');
  });

  test('si la persona confirma que es otra, se registra un cliente nuevo con el mismo teléfono', async () => {
    const [c] = await totales();
    const r = await recepcion.post('/api/ordenes', orden({ cliente: { nombre: 'María Pérez', confirmarNuevo: true } }));
    assert.equal(r.estado, 201);
    assert.equal(await contar('cliente'), c + 1);
  });

  test('diez órdenes simultáneas: folios únicos y consecutivos', async () => {
    const respuestas = await Promise.all(Array.from({ length: 10 }, (_, i) =>
      recepcion.post('/api/ordenes', orden({ cliente: { telefono: `55600000${String(i).padStart(2, '0')}` } }))));
    const numeros = respuestas.map((r) => Number(r.datos.orden.folio.slice(4))).sort((a, b) => a - b);
    assert.equal(new Set(numeros).size, 10);
    assert.equal(numeros[9] - numeros[0], 9);
  });

  test('dos registros simultáneos del mismo teléfono nuevo no duplican al cliente', async () => {
    const [c] = await totales();
    const cuerpo = orden({ cliente: { telefono: '5570000000' } });
    const estados = await Promise.all([recepcion, oscar].map(async (b) => (await b.post('/api/ordenes', cuerpo)).estado));
    assert.deepEqual(estados.sort(), [201, 409]);
    assert.equal(await contar('cliente'), c + 1);
  });

  test('PER-001 y PER-006: el mecánico no registra órdenes ni clientes y solo ve las asignadas a él', async () => {
    const antes = await totales();
    for (const r of [await mecanico.post('/api/ordenes', orden()),
      await mecanico.post('/api/clientes/buscar', { telefono: '5550000001' })]) {
      assert.equal(r.estado, 403);
      assert.equal(r.datos.mensaje, 'Acceso no autorizado');
    }
    // Entrega 2: su lista solo trae las órdenes asignadas a él; una ajena responde igual que una inexistente.
    assert.deepEqual((await mecanico.get('/api/ordenes')).datos.ordenes, []);
    const ajena = await mecanico.get(`/api/ordenes/${primera.folio}`);
    const inexistente = await mecanico.get('/api/ordenes/ORD-999999');
    assert.equal(ajena.estado, 404);
    assert.deepEqual(ajena.datos, inexistente.datos);
    assert.deepEqual(await totales(), antes);
  });

  test('la orden guardada se consulta por su folio y aparece en la lista', async () => {
    const r = await oscar.get(`/api/ordenes/${primera.folio}`);
    assert.equal(r.estado, 200);
    assert.equal(r.datos.orden.trabajo, 'Cambiar cámara trasera');
    const lista = (await recepcion.get('/api/ordenes')).datos.ordenes;
    assert.ok(lista.some((o) => o.folio === primera.folio));
  });

  test('un folio inexistente responde ERR-001', async () => {
    const r = await recepcion.get('/api/ordenes/ORD-999999');
    assert.equal(r.estado, 404);
    assert.equal(r.datos.codigo, 'ERR-001');
  });

  test('el folio no se puede cambiar (DAT-003)', async () => {
    await assert.rejects(bd.query("update taller.orden set folio = 'ORD-1' where folio = $1", [primera.folio]),
      /folio no se puede cambiar/);
  });

  test('un texto con HTML o comillas se guarda tal cual, sin ejecutarse', async () => {
    const trabajo = `<img src=x onerror=alert(1)> '); drop table taller.orden; --`;
    const r = await recepcion.post('/api/ordenes', orden({ cliente: { telefono: '5580000000' }, trabajo }));
    assert.equal(r.datos.orden.trabajo, trabajo);
  });
});

describe('fallos y cabeceras', () => {
  test('ERR-010: un fallo interno no muestra detalles técnicos y da una referencia', async () => {
    const s = crearServidor({ query: async () => { throw new Error('detalle interno secreto'); } });
    const raiz = await escuchar(s);
    const r = await navegador(() => raiz).get('/salud');
    s.close();
    assert.equal(r.estado, 500);
    assert.equal(r.datos.codigo, 'ERR-010');
    assert.match(r.datos.mensaje, /Referencia: [0-9a-f]{8}/);
    assert.ok(!r.datos.mensaje.includes('secreto'));
  });

  test('las respuestas llevan política de contenido y no se guardan en caché', async () => {
    const r = await oscar.get('/api/sesion');
    assert.match(r.cabeceras.get('content-security-policy'), /frame-ancestors 'none'/);
    assert.equal(r.cabeceras.get('cache-control'), 'no-store');
    assert.equal((await fetch(base + '/../src/servidor.js')).status, 404);
  });
});
