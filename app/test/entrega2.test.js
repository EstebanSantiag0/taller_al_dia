// Pruebas del servicio de la Entrega 2: criterios CA-002 a CA-023 (SRS v0.3, anexo A) y las reglas RN-001 a RN-019.
// Se ejecutan con: npm test. Todos los datos son FICTICIOS.
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { randomBytes, randomUUID } from 'node:crypto';
import { crearPool } from '../src/bd.js';
import { crearServidor } from '../src/servidor.js';

if (new URL(process.env.DATABASE_URL).hostname !== '127.0.0.1') {
  throw new Error('Las pruebas solo se ejecutan contra la base temporal (use npm test).');
}

const bd = crearPool();
const CLAVE = randomBytes(9).toString('base64url');
let servidor, base;

function navegador() {
  let galleta = '';
  const pedir = async (metodo, ruta, cuerpo) => {
    const r = await fetch(base + ruta, {
      method: metodo,
      headers: { ...(metodo === 'POST' ? { 'Content-Type': 'application/json' } : {}), ...(galleta ? { Cookie: galleta } : {}) },
      body: metodo === 'POST' ? JSON.stringify(cuerpo ?? {}) : undefined,
    });
    const nueva = r.headers.get('set-cookie');
    if (nueva) galleta = nueva.includes('Max-Age=0') ? '' : nueva.split(';')[0];
    return { estado: r.status, datos: await r.json() };
  };
  return {
    get: (ruta) => pedir('GET', ruta),
    post: (ruta, cuerpo) => pedir('POST', ruta, cuerpo),
    borrar: (ruta) => pedir('DELETE', ruta),
    entrar: (usuario) => pedir('POST', '/api/sesion', { usuario, contrasena: CLAVE }),
  };
}

const oscar = navegador(), recepcion = navegador(), m1 = navegador(), m2 = navegador();
const ids = {};
const clave = () => randomUUID();
const uno = async (sql, valores) => (await bd.query(sql, valores)).rows[0];
const existencia = async (id) => (await uno('select existencia from taller.variante where id = $1', [id])).existencia;
const movimientos = async (id) => (await uno('select count(*)::int as n from taller.movimiento where variante_id = $1', [id])).n;
const ok = (r, estado = 200) => { assert.equal(r.estado, estado, JSON.stringify(r.datos)); return r.datos; };
const falla = (r, estado, codigo) => { assert.equal(r.estado, estado, JSON.stringify(r.datos)); assert.equal(r.datos.codigo, codigo); return r.datos; };

let consecutivo = 0;
/** Variante FICTICIA con medidas únicas. */
async function variante({ existencia: e = 10, minimo = null, precio = 250, articulo = 'Cadena', atributos } = {}) {
  consecutivo += 1;
  const r = await oscar.post('/api/inventario', {
    articulo, atributos: atributos || { velocidades: `${consecutivo} vel. FICTICIO` }, existencia: e, minimo, precio,
  });
  return ok(r, 201).variante;
}

let telefono = 5550001000;
async function nuevaOrden(quien = recepcion, nombre = 'Cliente FICTICIO') {
  telefono += 1;
  const r = await quien.post('/api/ordenes', {
    cliente: { nombre, telefono: String(telefono), confirmarNuevo: true },
    bicicleta: { marca: 'Benotto', tipo: 'Montaña', color: 'Rojo', rodada: '26' },
    comoLlega: 'Llanta ponchada', trabajo: 'Revisión general',
  });
  return ok(r, 201).orden.folio;
}

const manoDeObra = (precio, extra = {}) => ({ tipo: 'mano_obra', descripcion: 'Ajuste general', precio, ...extra });
const pieza = (varianteId, cantidad, precio, extra = {}) => ({ tipo: 'refaccion', varianteId, cantidad, precio, ...extra });
const detalle = async (folio, quien = recepcion) => ok(await quien.get(`/api/ordenes/${folio}`)).orden;

/** Orden con presupuesto aceptado (guardado por Óscar, que no requiere autorización) y, si se pide, un mecánico. */
async function ordenEnReparacion(lineas, mecanico = ids.M1) {
  const folio = await nuevaOrden();
  ok(await oscar.post(`/api/ordenes/${folio}/presupuestos`, { lineas }), 201);
  const r = ok(await recepcion.post(`/api/ordenes/${folio}/presupuestos/1/respuesta`, { acepta: true }));
  if (mecanico) ok(await oscar.post(`/api/ordenes/${folio}/mecanico`, { mecanicoId: mecanico }));
  return { folio, estado: r.estado };
}

before(async () => {
  execFileSync(process.execPath, ['scripts/crear-propietario.js'], {
    env: { ...process.env, PROPIETARIO_USUARIO: 'duena', PROPIETARIO_NOMBRE: 'Óscar Ramírez (prueba)', PROPIETARIO_CONTRASENA: CLAVE },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  servidor = crearServidor(bd);
  await new Promise((listo) => servidor.listen(0, '127.0.0.1', listo));
  base = `http://127.0.0.1:${servidor.address().port}`;
  ok(await oscar.entrar('duena'));
  for (const [usuario, nombre, rol, clave] of [['rec2', 'Laura (FICTICIO)', 'REC', 'REC'], ['mec1', 'Mecánico 1 (FICTICIO)', 'MEC', 'M1'],
    ['mec2', 'Mecánico 2 (FICTICIO)', 'MEC', 'M2'], ['mec3', 'Mecánico 3 (FICTICIO)', 'MEC', 'M3']]) {
    ids[clave] = ok(await oscar.post('/api/usuarios', { usuario, nombre, rol, contrasena: CLAVE }), 201).usuario.id;
  }
  ok(await recepcion.entrar('rec2'));
  ok(await m1.entrar('mec1'));
  ok(await m2.entrar('mec2'));
});

after(async () => {
  servidor.close();
  await bd.end();
});

describe('RF-002 · catálogo de servicios', () => {
  test('CA-002 / CP-002: cambiar el precio base no altera la versión aceptada; Recepción no edita', async () => {
    const cadena = await variante({ existencia: 5 });
    const s = ok(await oscar.post('/api/servicios', {
      nombre: `Cambio de cadena ${consecutivo} FICTICIO`, precioBase: '150', piezas: [{ varianteId: cadena.id, cantidad: 1 }],
    }), 201).servicio;
    assert.equal(s.precioBase, 150);
    assert.equal(s.piezas[0].cantidad, 1);
    const { folio } = await ordenEnReparacion([manoDeObra(150, { servicioId: s.id })], null);
    ok(await oscar.post(`/api/servicios/${s.id}`, { nombre: s.nombre, precioBase: 180, piezas: [{ varianteId: cadena.id, cantidad: 1 }] }));
    const v1 = (await detalle(folio)).presupuestos[0];
    assert.equal(v1.estado, 'aceptado');
    assert.equal(v1.lineas[0].precio, 150);
    assert.equal(v1.total, 150);
    // Las nuevas proponen 180: Recepción con 180 no pide autorización; con 150 sí.
    const otra = await nuevaOrden();
    assert.equal(ok(await recepcion.post(`/api/ordenes/${otra}/presupuestos`, { lineas: [manoDeObra(180, { servicioId: s.id })] }), 201).porAutorizar, false);
    assert.equal(await existencia(cadena.id), 5, 'las piezas sugeridas no se descuentan (RN-015)');
    falla(await recepcion.post(`/api/servicios/${s.id}`, { nombre: 'X', precioBase: 1 }), 403, 'ERR-001');
    falla(await recepcion.post('/api/servicios', { nombre: 'Nuevo', precioBase: 1 }), 403, 'ERR-001');
    assert.ok(ok(await recepcion.get('/api/servicios')).servicios.some((x) => x.id === s.id), 'Recepción consulta');
  });

  test('nombre único, precio válido y piezas sin repetir (ERR-002)', async () => {
    const cadena = await variante();
    ok(await oscar.post('/api/servicios', { nombre: 'Parchar cámara FICTICIO', precioBase: 60 }), 201);
    falla(await oscar.post('/api/servicios', { nombre: 'parchar cámara ficticio', precioBase: 60 }), 400, 'ERR-002');
    const r = falla(await oscar.post('/api/servicios', {
      nombre: 'Otro', precioBase: '-1', piezas: [{ varianteId: cadena.id, cantidad: 1 }, { varianteId: cadena.id, cantidad: 0 }],
    }), 400, 'ERR-002');
    assert.deepEqual(Object.keys(r.campos).sort(), ['cantidad-1', 'pieza-1', 'precioBase']);
  });
});

describe('RF-003, RF-004 y RF-005 · presupuesto, autorización y respuesta', () => {
  test('CA-003 / CP-003: mano de obra 150 y cadena 250 → total 400, pendiente, Esperando aprobación', async () => {
    const cadena = await variante({ precio: 250 });
    const folio = await nuevaOrden();
    const r = ok(await recepcion.post(`/api/ordenes/${folio}/presupuestos`, {
      lineas: [manoDeObra(150, { descripcion: 'Cambio de cadena' }), pieza(cadena.id, 1, 250)],
    }), 201);
    assert.equal(r.version, 1);
    const o = await detalle(folio);
    const v1 = o.presupuestos[0];
    assert.equal(o.estado, 'Esperando aprobación');
    assert.equal(v1.estado, 'pendiente');
    assert.equal(v1.manoDeObra, 150);
    assert.equal(v1.refacciones, 250);
    assert.equal(v1.total, 400);
    assert.equal(v1.lineas[1].descripcion, cadena.descripcion, 'la descripción la pone el servicio');
    assert.equal(await existencia(cadena.id), 10, 'presupuestar no descuenta');
  });

  test('CA-004 / CP-004: la cámara del cliente no se descuenta y solo se cobra la mano de obra', async () => {
    const camara = await variante({ articulo: 'Cámara', atributos: { rodada: '26', ancho: '1.95', valvula: `Presta ${consecutivo}` }, existencia: 4, precio: 90 });
    const { folio } = await ordenEnReparacion([manoDeObra(80, { descripcion: 'Cambiar cámara' }),
      pieza(camara.id, 1, 90, { delCliente: true })]);
    const o = await detalle(folio);
    assert.equal(o.total, 80);
    assert.equal(o.presupuestos[0].lineas[1].precio, 0);
    const vista = await detalle(folio, m1);
    assert.equal(vista.piezas[0].delCliente, true);
    ok(await m1.post(`/api/ordenes/${folio}/piezas`, { clave: clave(), piezas: [] }));
    assert.equal(await existencia(camara.id), 4);
    assert.equal((await detalle(folio)).estado, 'Lista para entregar');
  });

  test('CA-005 / CP-005: precio 200 sobre base 150 queda por autorizar; ERR-009 hasta que Óscar autoriza', async () => {
    const s = ok(await oscar.post('/api/servicios', { nombre: `Afinación ${consecutivo++} FICTICIO`, precioBase: 150 }), 201).servicio;
    const folio = await nuevaOrden();
    assert.equal(ok(await recepcion.post(`/api/ordenes/${folio}/presupuestos`,
      { lineas: [manoDeObra(200, { servicioId: s.id })] }), 201).porAutorizar, true);
    falla(await recepcion.post(`/api/ordenes/${folio}/presupuestos/1/respuesta`, { acepta: true }), 409, 'ERR-009');
    falla(await recepcion.post(`/api/ordenes/${folio}/presupuestos/1/autorizar`, { revision: 1 }), 403, 'ERR-001'); // CA-022
    const bandeja = ok(await oscar.get('/api/pendientes')).autorizaciones;
    assert.ok(bandeja.some((a) => a.folio === folio && a.version === 1 && a.total === 200));
    ok(await oscar.post(`/api/ordenes/${folio}/presupuestos/1/autorizar`, { revision: 1 }));
    falla(await oscar.post(`/api/ordenes/${folio}/presupuestos/1/autorizar`, { revision: 1 }), 409, 'ERR-007');
    assert.equal(ok(await recepcion.post(`/api/ordenes/${folio}/presupuestos/1/respuesta`, { acepta: true })).estado, 'En reparación');
  });

  test('RN-019 (M17-1, CAM-004): línea libre, pieza especial y precio de pieza cambiado piden autorización; Óscar no', async () => {
    const cadena = await variante({ precio: 250 });
    const caso = async (quien, lineas) => {
      const folio = await nuevaOrden();
      return ok(await quien.post(`/api/ordenes/${folio}/presupuestos`, { lineas }), 201).porAutorizar;
    };
    assert.equal(await caso(recepcion, [manoDeObra(100)]), true, 'línea libre');
    assert.equal(await caso(recepcion, [pieza(null, 1, 700, { especial: true, descripcion: 'Desviador especial' })]), true, 'pieza especial');
    assert.equal(await caso(recepcion, [pieza(cadena.id, 1, 230)]), true, 'precio de pieza distinto del inventario');
    assert.equal(await caso(recepcion, [pieza(cadena.id, 2, 250)]), false, 'precio del inventario');
    assert.equal(await caso(recepcion, [pieza(cadena.id, 1, 0, { delCliente: true })]), false, 'pieza del cliente');
    assert.equal(await caso(oscar, [manoDeObra(999), pieza(null, 1, 700, { especial: true, descripcion: 'Rin especial' })]), false, 'lo guarda Óscar');
  });

  test('CA-006 / CP-006: aceptar con existencia 0 → ERR-003 avisado, aceptado, Esperando refacción, sin descontar', async () => {
    const llanta = await variante({ articulo: 'Llanta', atributos: { rodada: '29', ancho: `2.${consecutivo}` }, existencia: 0, precio: 400 });
    const folio = await nuevaOrden();
    ok(await oscar.post(`/api/ordenes/${folio}/presupuestos`, { lineas: [manoDeObra(50), pieza(llanta.id, 1, 400)] }), 201);
    const r = ok(await recepcion.post(`/api/ordenes/${folio}/presupuestos/1/respuesta`, { acepta: true }));
    assert.equal(r.estado, 'Esperando refacción');
    assert.equal(r.faltantes[0].varianteId, llanta.id);
    assert.equal(r.faltantes[0].existencia, 0);
    const o = await detalle(folio);
    assert.equal(o.presupuestos[0].estado, 'aceptado');
    assert.equal(o.faltantes[0].descripcion, llanta.descripcion);
    assert.equal(await existencia(llanta.id), 0);
    assert.equal(await movimientos(llanta.id), 0);
    // Con existencia suficiente queda En reparación.
    const otra = await variante({ existencia: 3 });
    assert.equal((await ordenEnReparacion([pieza(otra.id, 2, 250)], null)).estado, 'En reparación');
    assert.equal(await existencia(otra.id), 3);
  });

  test('CA-007 / CP-007: rechazar el inicial → rechazado, Cancelada por devolver y sin cobro', async () => {
    const folio = await nuevaOrden();
    // Una línea libre de Recepción pediría la autorización de Óscar; aquí la guarda él.
    ok(await oscar.post(`/api/ordenes/${folio}/presupuestos`, { lineas: [manoDeObra(0, { descripcion: 'Diagnóstico sin costo' })] }), 201);
    assert.equal(ok(await recepcion.post(`/api/ordenes/${folio}/presupuestos/1/respuesta`, { acepta: false })).estado, 'Cancelada');
    const o = await detalle(folio);
    assert.equal(o.presupuestos[0].estado, 'rechazado');
    assert.equal(o.estado, 'Cancelada');
    assert.equal(o.porDevolver, true);
    assert.equal(o.enRevision, false);
    assert.equal(o.cancelacion.motivo, 'Rechazó el presupuesto inicial');
    assert.deepEqual(o.pagos, []);
    assert.equal(o.saldo, 0);
    falla(await recepcion.post(`/api/ordenes/${folio}/presupuestos/1/respuesta`, { acepta: true }), 409, 'ERR-007');
    ok(await recepcion.post(`/api/ordenes/${folio}/devolucion`));
    assert.equal((await detalle(folio)).porDevolver, false);
    falla(await recepcion.post(`/api/ordenes/${folio}/devolucion`), 409, 'ERR-007');
  });

  test('ERR-002: sin líneas, cantidades no enteras, precios negativos o pieza inexistente', async () => {
    const folio = await nuevaOrden();
    falla(await recepcion.post(`/api/ordenes/${folio}/presupuestos`, { lineas: [] }), 400, 'ERR-002');
    const r = falla(await recepcion.post(`/api/ordenes/${folio}/presupuestos`, {
      lineas: [manoDeObra('-5'), pieza(999999, 1.5, 10), { tipo: 'otra' }],
    }), 400, 'ERR-002');
    assert.deepEqual(Object.keys(r.campos).sort(), ['cantidad-1', 'precio-0', 'tipo-2']);
    falla(await recepcion.post(`/api/ordenes/${folio}/presupuestos`, { lineas: [pieza(999999, 1, 10)] }), 400, 'ERR-002');
    assert.equal((await detalle(folio)).estado, 'Recibida');
  });

  test('RF-003: un pendiente se edita; gana la primera edición y la otra recibe ERR-008', async () => {
    const folio = await nuevaOrden();
    ok(await recepcion.post(`/api/ordenes/${folio}/presupuestos`, { lineas: [manoDeObra(100)] }), 201);
    const [a, b] = await Promise.all([
      recepcion.post(`/api/ordenes/${folio}/presupuestos/1`, { revision: 1, lineas: [manoDeObra(120)] }),
      oscar.post(`/api/ordenes/${folio}/presupuestos/1`, { revision: 1, lineas: [manoDeObra(130)] }),
    ]);
    assert.deepEqual([a.estado, b.estado].sort(), [200, 409]);
    assert.equal([a, b].find((x) => x.estado === 409).datos.codigo, 'ERR-008');
    const v1 = (await detalle(folio)).presupuestos[0];
    assert.equal(v1.revision, 2);
    assert.ok([120, 130].includes(v1.total));
  });

  test('RN-001: un presupuesto aceptado no se edita ni se borra, ni siquiera desde la base', async () => {
    const { folio } = await ordenEnReparacion([manoDeObra(100)], null);
    falla(await oscar.post(`/api/ordenes/${folio}/presupuestos/1`, { revision: 1, lineas: [manoDeObra(1)] }), 409, 'ERR-008');
    falla(await oscar.borrar(`/api/ordenes/${folio}/presupuestos/1`), 409, 'ERR-006');
    const { id } = await uno('select p.id from taller.presupuesto p join taller.orden o on o.id = p.orden_id where o.folio = $1', [folio]);
    await assert.rejects(bd.query("update taller.linea set precio = 1 where presupuesto_id = $1", [id]), /no cambian/);
    await assert.rejects(bd.query("update taller.presupuesto set estado = 'pendiente' where id = $1", [id]), /no cambia/);
  });

  test('ERR-008: transiciones no enumeradas se rechazan sin cambios', async () => {
    const folio = await nuevaOrden();
    falla(await recepcion.post(`/api/ordenes/${folio}/presupuestos/1/respuesta`, { acepta: true }), 404, 'ERR-001');
    ok(await recepcion.post(`/api/ordenes/${folio}/presupuestos`, { lineas: [manoDeObra(10)] }), 201);
    falla(await recepcion.post(`/api/ordenes/${folio}/presupuestos`, { lineas: [manoDeObra(10)] }), 409, 'ERR-008');
    falla(await recepcion.post(`/api/ordenes/${folio}/entregar`), 409, 'ERR-008');
  });

  test('dos respuestas simultáneas al mismo presupuesto: solo la primera tiene efecto', async () => {
    const folio = await nuevaOrden();
    ok(await oscar.post(`/api/ordenes/${folio}/presupuestos`, { lineas: [manoDeObra(10)] }), 201);
    const r = await Promise.all([true, false].map((acepta) =>
      recepcion.post(`/api/ordenes/${folio}/presupuestos/1/respuesta`, { acepta })));
    assert.deepEqual(r.map((x) => x.estado).sort(), [200, 409]);
    assert.equal(r.find((x) => x.estado === 409).datos.codigo, 'ERR-007');
  });
});

describe('RF-006, RF-007 y RF-008 · asignación, búsqueda y vista del mecánico', () => {
  test('CA-008 / CP-008: asignar M1, reasignar a M2; un solo responsable e historial completo; Recepción no asigna', async () => {
    const { folio } = await ordenEnReparacion([manoDeObra(10)], null);
    ok(await oscar.post(`/api/ordenes/${folio}/mecanico`, { mecanicoId: ids.M1 }));
    assert.equal((await detalle(folio, m1)).folio, folio);
    ok(await oscar.post(`/api/ordenes/${folio}/mecanico`, { mecanicoId: ids.M2 }));
    const o = await detalle(folio);
    assert.equal(o.mecanico, 'Mecánico 2 (FICTICIO)');
    assert.deepEqual(o.asignaciones.map((a) => [a.anterior, a.nuevo, a.por]), [
      [null, 'Mecánico 1 (FICTICIO)', 'Óscar Ramírez (prueba)'],
      ['Mecánico 1 (FICTICIO)', 'Mecánico 2 (FICTICIO)', 'Óscar Ramírez (prueba)']]);
    assert.ok(o.asignaciones.every((a) => a.instante));
    falla(await m1.get(`/api/ordenes/${folio}`), 404, 'ERR-001'); // el anterior pierde acceso de inmediato
    falla(await recepcion.post(`/api/ordenes/${folio}/mecanico`, { mecanicoId: ids.M1 }), 403, 'ERR-001');
    falla(await m2.post(`/api/ordenes/${folio}/mecanico`, { mecanicoId: ids.M2 }), 403, 'ERR-001');
    falla(await oscar.post(`/api/ordenes/${folio}/mecanico`, { mecanicoId: ids.REC }), 400, 'ERR-002');
    await assert.rejects(bd.query('delete from taller.asignacion'), /no puede borrarse/);
  });

  test('CA-009 / CP-009: búsqueda por folio, parte del nombre y teléfono; por marca no se ofrece', async () => {
    const folio = await nuevaOrden(recepcion, 'Ramón Íñiguez FICTICIO');
    const tel = String(telefono);
    const buscar = async (q) => ok(await recepcion.post('/api/ordenes/buscar', { q })).ordenes.map((o) => o.folio);
    assert.deepEqual(await buscar(folio), [folio]);
    assert.deepEqual(await buscar(folio.toLowerCase()), [folio]);
    assert.ok((await buscar('ramon iñig')).includes(folio), 'sin importar acentos ni mayúsculas');
    assert.ok((await buscar(tel)).includes(folio));
    assert.ok((await buscar(tel.slice(-4))).includes(folio));
    const tarjeta = ok(await recepcion.post('/api/ordenes/buscar', { q: folio })).ordenes[0];
    for (const dato of ['marca', 'trabajo', 'mecanico', 'estado', 'sePuedeEntregar']) assert.ok(dato in tarjeta, dato);
    assert.deepEqual(await buscar('Benotto'), [], 'no se busca por marca');
    falla(await recepcion.post('/api/ordenes/buscar', { q: 'a' }), 400, 'ERR-002');
    falla(await recepcion.post('/api/ordenes/buscar', { q: '55' }), 400, 'ERR-002');
    assert.deepEqual(await buscar('100%_\\'), []);
    falla(await m1.post('/api/ordenes/buscar', { q: folio }), 403, 'ERR-001');
  });

  test('CA-010 / CP-010: M1 solo ve las suyas, sin precios ni pagos; la de M2 da ERR-001; su observación queda con autor', async () => {
    const cadena = await variante();
    const propia = (await ordenEnReparacion([manoDeObra(150), pieza(cadena.id, 1, 250)], ids.M1)).folio;
    const ajena = (await ordenEnReparacion([manoDeObra(150)], ids.M2)).folio;
    const lista = ok(await m1.get('/api/ordenes')).ordenes.map((o) => o.folio);
    assert.ok(lista.includes(propia));
    assert.ok(!lista.includes(ajena));
    const r = falla(await m1.get(`/api/ordenes/${ajena}`), 404, 'ERR-001');
    assert.deepEqual(r, (await m1.get('/api/ordenes/ORD-99999999')).datos);
    falla(await m1.post(`/api/ordenes/${ajena}/observaciones`, { texto: 'hola' }), 404, 'ERR-001');
    const vista = await detalle(propia, m1);
    const texto = JSON.stringify(vista);
    for (const prohibido of ['precio', 'total', 'saldo', 'pagos', 'telefono', 'cliente']) assert.ok(!texto.includes(`"${prohibido}`), prohibido);
    assert.equal(vista.piezas[0].descripcion, cadena.descripcion);
    ok(await m1.post(`/api/ordenes/${propia}/observaciones`, { texto: 'El cuadro tiene una fisura FICTICIO' }), 201);
    const nota = (await detalle(propia)).bitacora.at(-1);
    assert.equal(nota.autor, 'Mecánico 1 (FICTICIO)');
    assert.equal(nota.texto, 'El cuadro tiene una fisura FICTICIO');
    assert.ok(nota.instante);
    falla(await m1.post(`/api/ordenes/${propia}/observaciones`, { texto: '  ' }), 400, 'ERR-002');
  });

  test('RN-006: el mecánico no ve los cobros en la bitácora', async () => {
    const { folio } = await ordenEnReparacion([manoDeObra(300)]);
    ok(await recepcion.post(`/api/ordenes/${folio}/pagos`, { clave: clave(), monto: 100, metodo: 'efectivo' }), 201);
    assert.ok((await detalle(folio)).bitacora.some((e) => e.texto.startsWith('Anticipo')));
    assert.ok(!(await detalle(folio, m1)).bitacora.some((e) => e.texto.includes('$')));
  });
});

describe('RF-009 · presupuesto adicional', () => {
  test('CA-011 / CP-011: v2 por 300 sobre v1 de 400; rechazo → En reparación con 400; acepta → 700', async () => {
    const { folio } = await ordenEnReparacion([manoDeObra(400, { descripcion: 'Servicio completo' })]);
    ok(await oscar.post(`/api/ordenes/${folio}/presupuestos`, { lineas: [manoDeObra(300, { descripcion: 'Enderezar rin' })] }), 201);
    let o = await detalle(folio);
    assert.equal(o.estado, 'Esperando aprobación');
    assert.equal(o.presupuestos[1].adicional, true);
    assert.deepEqual(o.presupuestos[1].lineas.map((l) => l.heredada), [true, false]);
    assert.equal(o.presupuestos[0].total, 400);
    falla(await m1.post(`/api/ordenes/${folio}/piezas`, { clave: clave(), piezas: [] }), 409, 'ERR-008');
    ok(await recepcion.post(`/api/ordenes/${folio}/presupuestos/2/respuesta`, { acepta: false }));
    o = await detalle(folio);
    assert.equal(o.estado, 'En reparación');
    assert.equal(o.total, 400);
    assert.equal(o.presupuestos[0].estado, 'aceptado');
    ok(await oscar.post(`/api/ordenes/${folio}/presupuestos`, { lineas: [manoDeObra(300, { descripcion: 'Enderezar rin' })] }), 201);
    ok(await recepcion.post(`/api/ordenes/${folio}/presupuestos/3/respuesta`, { acepta: true }));
    o = await detalle(folio);
    assert.equal(o.estado, 'En reparación');
    assert.equal(o.total, 700);
    assert.equal(o.presupuestos[2].lineas[0].descripcion, 'Servicio completo');
  });
});

describe('RF-010 a RF-014 · piezas, inventario y correcciones', () => {
  test('CA-012 / CP-012: existencia 5, confirmar 2 y repetir la clave → existencia 3 y un solo movimiento', async () => {
    const cadena = await variante({ existencia: 5 });
    const { folio } = await ordenEnReparacion([manoDeObra(100), pieza(cadena.id, 2, 250)]);
    const operacion = clave();
    const cuerpo = { clave: operacion, piezas: [{ varianteId: cadena.id, cantidad: 2 }] };
    assert.equal(ok(await m1.post(`/api/ordenes/${folio}/piezas`, cuerpo)).estado, 'Lista para entregar');
    const repetida = falla(await m1.post(`/api/ordenes/${folio}/piezas`, cuerpo), 409, 'ERR-007');
    assert.equal(repetida.resultado.estado, 'Lista para entregar');
    assert.equal(await existencia(cadena.id), 3);
    assert.equal(await movimientos(cadena.id), 2, 'entrada inicial y un consumo');
    assert.equal((await detalle(folio)).consumos.length, 1);
  });

  test('CA-013 / CP-013: existencia 1, confirmar 2 → ERR-003, existencia 1, sin movimiento, Esperando refacción', async () => {
    const cadena = await variante({ existencia: 1 });
    const { folio } = await ordenEnReparacion([manoDeObra(100), pieza(cadena.id, 1, 250)]);
    const r = falla(await m1.post(`/api/ordenes/${folio}/piezas`, { clave: clave(), piezas: [{ varianteId: cadena.id, cantidad: 2 }] }), 409, 'ERR-003');
    assert.equal(r.faltantes[0].existencia, 1);
    assert.equal(r.estado, 'Esperando refacción');
    assert.equal(await existencia(cadena.id), 1);
    assert.equal(await movimientos(cadena.id), 1);
    assert.equal((await detalle(folio)).estado, 'Esperando refacción');
  });

  test('RF-010: el mecánico registra piezas que no estaban en el presupuesto (decisión del 1 dic) y nunca deja existencia negativa', async () => {
    const otra = await variante({ existencia: 2 });
    const { folio } = await ordenEnReparacion([manoDeObra(100)]);
    ok(await m1.post(`/api/ordenes/${folio}/piezas`, { clave: clave(), piezas: [{ varianteId: otra.id, cantidad: 2 }] }));
    assert.equal(await existencia(otra.id), 0);
    await assert.rejects(bd.query('update taller.variante set existencia = existencia - 1 where id = $1', [otra.id]), /existencia/);
    await assert.rejects(bd.query('delete from taller.movimiento where variante_id = $1', [otra.id]), /no puede borrarse/);
  });

  test('RF-010: dos mecánicos usan la misma variante a la vez; el segundo se evalúa con la existencia ya actualizada', async () => {
    const cadena = await variante({ existencia: 3 });
    const a = (await ordenEnReparacion([manoDeObra(1)], ids.M1)).folio;
    const b = (await ordenEnReparacion([manoDeObra(1)], ids.M2)).folio;
    const r = await Promise.all([[m1, a], [m2, b]].map(([quien, folio]) =>
      quien.post(`/api/ordenes/${folio}/piezas`, { clave: clave(), piezas: [{ varianteId: cadena.id, cantidad: 2 }] })));
    assert.deepEqual(r.map((x) => x.estado).sort(), [200, 409]);
    assert.equal(await existencia(cadena.id), 1);
  });

  test('PER-007: solo el mecánico responsable confirma piezas', async () => {
    const { folio } = await ordenEnReparacion([manoDeObra(1)], ids.M1);
    falla(await m2.post(`/api/ordenes/${folio}/piezas`, { clave: clave(), piezas: [] }), 404, 'ERR-001');
    falla(await recepcion.post(`/api/ordenes/${folio}/piezas`, { clave: clave(), piezas: [] }), 403, 'ERR-001');
    falla(await m1.post(`/api/ordenes/${folio}/piezas`, { piezas: [] }), 400, 'ERR-002');
  });

  test('CA-014 / CP-014: llegan 2 piezas de la variante faltante → +2 con movimiento de entrada y En reparación', async () => {
    const llanta = await variante({ articulo: 'Llanta', atributos: { rodada: '26', ancho: `1.${consecutivo}` }, existencia: 0 });
    const { folio, estado } = await ordenEnReparacion([pieza(llanta.id, 1, 400)]);
    assert.equal(estado, 'Esperando refacción');
    falla(await recepcion.post(`/api/inventario/${llanta.id}/entrada`, { clave: clave(), cantidad: 2, folio }), 403, 'ERR-001');
    const r = ok(await oscar.post(`/api/inventario/${llanta.id}/entrada`, { clave: clave(), cantidad: 2, folio }), 201);
    assert.equal(r.orden.estado, 'En reparación');
    assert.equal(await existencia(llanta.id), 2);
    const historial = ok(await oscar.get(`/api/inventario/${llanta.id}/movimientos`)).movimientos;
    assert.deepEqual(historial.map((m) => [m.tipo, m.cantidad]), [['entrada', 2]]);
    const o = await detalle(folio);
    assert.equal(o.estado, 'En reparación');
    assert.deepEqual(o.faltantes, []);
    falla(await oscar.post(`/api/inventario/${llanta.id}/entrada`, { clave: clave(), cantidad: 1, folio }), 409, 'ERR-008');
  });

  test('CA-015 / CP-015: cámaras R26 y R29 con existencia propia y marca FICTICIO; mínimo vacío permitido', async () => {
    const r26 = await variante({ articulo: 'Cámara', atributos: { rodada: '26', ancho: '1.95', valvula: 'Schrader' }, existencia: 4 });
    const r29 = await variante({ articulo: 'Cámara', atributos: { rodada: '29', ancho: '2.10', valvula: 'Schrader' }, existencia: 7 });
    const lista = ok(await recepcion.get('/api/inventario')).variantes;
    const de = (id) => lista.find((v) => v.id === id);
    assert.equal(de(r26.id).existencia, 4);
    assert.equal(de(r29.id).existencia, 7);
    assert.ok(de(r26.id).ficticio && de(r29.id).ficticio);
    assert.equal(de(r26.id).minimo, null);
    assert.equal(de(r26.id).minimoPendiente, true);
    // RN-012: la misma combinación no se repite (sin importar mayúsculas).
    falla(await oscar.post('/api/inventario', { articulo: 'Cámara', atributos: { rodada: '26', ancho: '1.95', valvula: 'schrader' }, precio: 1 }), 400, 'ERR-002');
    const faltan = falla(await oscar.post('/api/inventario', { articulo: 'Cámara', atributos: { rodada: '26' }, precio: 1 }), 400, 'ERR-002');
    assert.deepEqual(Object.keys(faltan.campos).sort(), ['atributo-ancho', 'atributo-valvula']);
    falla(await recepcion.post('/api/inventario', { articulo: 'Parche', precio: 5 }), 403, 'ERR-001');
    const mecanico = ok(await m1.get('/api/inventario')).variantes;
    assert.ok(mecanico.every((v) => !('precio' in v)), 'el mecánico no ve precios');
  });

  test('CA-016 / CP-016: mínimo 3 → sin aviso con 4; aviso con 3 y con 2; sin mínimo nunca avisa', async () => {
    const balata = await variante({ articulo: 'Balata', atributos: { compatibilidad: `V-brake ${consecutivo}` }, existencia: 4, minimo: 3 });
    const sinMinimo = await variante({ articulo: 'Parche', atributos: { tipo: `Universal ${consecutivo}` }, existencia: 0 });
    const aviso = async (id) => ok(await oscar.get('/api/inventario')).variantes.find((v) => v.id === id);
    assert.equal((await aviso(balata.id)).aviso, false);
    for (const esperado of [3, 2]) {
      const { folio } = await ordenEnReparacion([pieza(balata.id, 1, 50)]);
      ok(await m1.post(`/api/ordenes/${folio}/piezas`, { clave: clave(), piezas: [{ varianteId: balata.id, cantidad: 1 }] }));
      const v = await aviso(balata.id);
      assert.equal(v.existencia, esperado);
      assert.equal(v.aviso, true);
    }
    const v = await aviso(sinMinimo.id);
    assert.equal(v.aviso, false);
    assert.equal(v.minimoPendiente, true);
    assert.ok(ok(await oscar.get('/api/pendientes')).avisosInventario >= 1);
  });

  test('CA-017 / CP-017: corregir +1 un consumo de 2; aprobar dos veces ajusta una; otra rechazada no cambia nada', async () => {
    const camara = await variante({ existencia: 5 });
    const { folio } = await ordenEnReparacion([pieza(camara.id, 2, 90)]);
    ok(await m1.post(`/api/ordenes/${folio}/piezas`, { clave: clave(), piezas: [{ varianteId: camara.id, cantidad: 2 }] }));
    const consumo = (await detalle(folio)).consumos[0];
    falla(await m2.post(`/api/movimientos/${consumo.id}/correccion`, { motivo: 'No es mía', ajuste: 1 }), 404, 'ERR-001');
    falla(await m1.post(`/api/movimientos/${consumo.id}/correccion`, { motivo: 'Usé 1', ajuste: 3 }), 400, 'ERR-002');
    const solicitud = ok(await m1.post(`/api/movimientos/${consumo.id}/correccion`, { motivo: 'Registré 2, usé 1', ajuste: 1 }), 201).correccion;
    falla(await m1.post(`/api/movimientos/${consumo.id}/correccion`, { motivo: 'Otra vez', ajuste: 1 }), 400, 'ERR-002');
    assert.ok(ok(await oscar.get('/api/pendientes')).correcciones.some((c) => c.id === solicitud.id));
    falla(await recepcion.post(`/api/correcciones/${solicitud.id}/aprobar`, { clave: clave() }), 403, 'ERR-001'); // CA-022
    assert.equal(await existencia(camara.id), 3);
    ok(await oscar.post(`/api/correcciones/${solicitud.id}/aprobar`, { clave: clave() }));
    falla(await oscar.post(`/api/correcciones/${solicitud.id}/aprobar`, { clave: clave() }), 409, 'ERR-007');
    assert.equal(await existencia(camara.id), 4);
    const historial = ok(await oscar.get(`/api/inventario/${camara.id}/movimientos`)).movimientos;
    assert.deepEqual(historial.map((m) => [m.tipo, m.cantidad]), [['correccion', 1], ['consumo', -2], ['entrada', 5]]);
    const otra = ok(await m1.post(`/api/movimientos/${consumo.id}/correccion`, { motivo: 'Me equivoqué', ajuste: -1 }), 201).correccion;
    ok(await oscar.post(`/api/correcciones/${otra.id}/rechazar`));
    falla(await oscar.post(`/api/correcciones/${otra.id}/aprobar`, { clave: clave() }), 409, 'ERR-007');
    assert.equal(await existencia(camara.id), 4);
  });
});

describe('RF-015 a RF-017 · cobro, entrega y cancelación', () => {
  test('CA-018 / CP-018: total 1 000, anticipo 400 → saldo 600; 700 se rechaza; la misma clave no duplica', async () => {
    const { folio } = await ordenEnReparacion([manoDeObra(1000)]);
    const operacion = clave();
    const r = ok(await recepcion.post(`/api/ordenes/${folio}/pagos`, { clave: operacion, monto: '400', metodo: 'transferencia' }), 201);
    assert.equal(r.saldo, 600);
    assert.equal(r.pago.tipo, 'anticipo');
    const mucho = falla(await recepcion.post(`/api/ordenes/${folio}/pagos`, { clave: clave(), monto: 700, metodo: 'efectivo' }), 400, 'ERR-002');
    assert.match(mucho.campos.monto, /600\.00/);
    falla(await recepcion.post(`/api/ordenes/${folio}/pagos`, { clave: operacion, monto: '400', metodo: 'transferencia' }), 409, 'ERR-007');
    const o = await detalle(folio);
    assert.equal(o.pagos.length, 1);
    assert.equal(o.saldo, 600);
    for (const [monto, metodo, campo] of [[0, 'efectivo', 'monto'], ['1.234', 'efectivo', 'monto'], [10, 'tarjeta', 'metodo']]) {
      const e = falla(await recepcion.post(`/api/ordenes/${folio}/pagos`, { clave: clave(), monto, metodo }), 400, 'ERR-002');
      assert.ok(campo in e.campos, campo);
    }
    falla(await m1.post(`/api/ordenes/${folio}/pagos`, { clave: clave(), monto: 1, metodo: 'efectivo' }), 403, 'ERR-001');
  });

  test('CA-019 / CP-019: Lista para entregar con saldo 100 → ERR-004; tras pagar 100 se entrega; la segunda vez ERR-007', async () => {
    const { folio } = await ordenEnReparacion([manoDeObra(100)]);
    ok(await m1.post(`/api/ordenes/${folio}/piezas`, { clave: clave(), piezas: [] }));
    const e = falla(await recepcion.post(`/api/ordenes/${folio}/entregar`), 409, 'ERR-004');
    assert.equal(e.saldo, 100);
    const pago = ok(await recepcion.post(`/api/ordenes/${folio}/pagos`, { clave: clave(), monto: 100, metodo: 'efectivo' }), 201);
    assert.equal(pago.pago.tipo, 'liquidacion');
    assert.equal((await detalle(folio)).sePuedeEntregar, true);
    assert.equal(ok(await recepcion.post(`/api/ordenes/${folio}/entregar`)).estado, 'Entregada');
    falla(await recepcion.post(`/api/ordenes/${folio}/entregar`), 409, 'ERR-007');
    const o = await detalle(folio);
    assert.equal(o.estado, 'Entregada');
    assert.equal(o.entrega.entregadaPor, 'Laura (FICTICIO)');
  });

  test('RF-015: un abono en Lista para entregar se registra como abono', async () => {
    const { folio } = await ordenEnReparacion([manoDeObra(300)]);
    ok(await m1.post(`/api/ordenes/${folio}/piezas`, { clave: clave(), piezas: [] }));
    assert.equal(ok(await recepcion.post(`/api/ordenes/${folio}/pagos`, { clave: clave(), monto: 100, metodo: 'efectivo' }), 201).pago.tipo, 'abono');
  });

  test('CA-020 / CP-020: cancelar con anticipo y piezas → revisión de Óscar con todo intacto; sin motivo ERR-002; Entregada ERR-008; borrar ERR-006', async () => {
    // Las piezas se descuentan al terminar, así que la orden con anticipo y piezas descontadas está Lista para entregar.
    const cadena = await variante({ existencia: 5 });
    const { folio } = await ordenEnReparacion([pieza(cadena.id, 1, 250), manoDeObra(750)]);
    ok(await recepcion.post(`/api/ordenes/${folio}/pagos`, { clave: clave(), monto: 400, metodo: 'efectivo' }), 201);
    ok(await m1.post(`/api/ordenes/${folio}/piezas`, { clave: clave(), piezas: [{ varianteId: cadena.id, cantidad: 1 }] }));
    falla(await recepcion.post(`/api/ordenes/${folio}/cancelar`, { motivo: ' ' }), 400, 'ERR-002');
    falla(await recepcion.post(`/api/ordenes/${folio}/cancelar`, { motivo: 'no' }), 400, 'ERR-002');
    falla(await m1.post(`/api/ordenes/${folio}/cancelar`, { motivo: 'El cliente ya no la quiere' }), 403, 'ERR-001');
    const r = ok(await recepcion.post(`/api/ordenes/${folio}/cancelar`, { motivo: 'El cliente ya no la quiere' }));
    assert.equal(r.enRevision, true);
    let o = await detalle(folio);
    assert.equal(o.estado, 'Cancelada');
    assert.equal(o.pagos.length, 1);
    assert.equal(o.consumos.length, 1);
    assert.equal(await existencia(cadena.id), 4, 'no devuelve piezas');
    assert.ok(ok(await oscar.get('/api/pendientes')).revisiones.some((x) => x.folio === folio));
    falla(await recepcion.post(`/api/ordenes/${folio}/cancelar`, { motivo: 'Otra vez' }), 409, 'ERR-008');
    falla(await recepcion.borrar(`/api/ordenes/${folio}`), 409, 'ERR-006');
    await assert.rejects(bd.query('delete from taller.pago where orden_id = (select id from taller.orden where folio = $1)', [folio]), /no puede borrarse/);
    falla(await recepcion.post(`/api/ordenes/${folio}/revision`, { resolucion: 'Devolví el anticipo' }), 403, 'ERR-001');
    ok(await oscar.post(`/api/ordenes/${folio}/revision`, { resolucion: 'Se devolvió el anticipo en efectivo, fuera del sistema' }));
    o = await detalle(folio);
    assert.equal(o.enRevision, false);
    assert.equal(o.cancelacion.resueltaPor, 'Óscar Ramírez (prueba)');
    // Sin trabajo ni pagos no hace falta la revisión.
    const limpia = await nuevaOrden();
    assert.equal(ok(await recepcion.post(`/api/ordenes/${limpia}/cancelar`, { motivo: 'Se arrepintió' })).enRevision, false);
    // Entregada: ERR-008.
    const entregada = (await ordenEnReparacion([manoDeObra(0, { descripcion: 'Revisión sin costo' })])).folio;
    ok(await m1.post(`/api/ordenes/${entregada}/piezas`, { clave: clave(), piezas: [] }));
    ok(await recepcion.post(`/api/ordenes/${entregada}/entregar`));
    falla(await recepcion.post(`/api/ordenes/${entregada}/cancelar`, { motivo: 'Tarde' }), 409, 'ERR-008');
  });
});

describe('RF-018, RF-020 y permisos', () => {
  test('CA-021 / CP-021: ingresos por semana (lunes a domingo, Ciudad de México) y conteos de pendientes y terminados', async () => {
    const antes = ok(await oscar.get('/api/estadisticas'));
    const { folio } = await ordenEnReparacion([manoDeObra(500)]);
    const { id: ordenId } = await uno('select id from taller.orden where folio = $1', [folio]);
    // Dos pagos FICTICIOS: uno esta semana y otro hace 7 días (la semana anterior).
    for (const [monto, dias] of [[200, 0], [150, 7]]) {
      const k = clave();
      await bd.query("insert into taller.operacion (clave, tipo, usuario_id) values ($1, 'pago', $2)", [k, ids.REC]);
      await bd.query(`insert into taller.pago (orden_id, monto, metodo, tipo, usuario_id, operacion, instante)
        values ($1, $2, 'efectivo', 'anticipo', $3, $4, now() - make_interval(days => $5))`, [ordenId, monto, ids.REC, k, dias]);
    }
    const r = ok(await oscar.get('/api/estadisticas'));
    assert.equal(r.semanas.length, 8);
    assert.equal(r.semanas[0].ingresos - antes.semanas[0].ingresos, 200);
    assert.equal(r.semanas[1].ingresos - antes.semanas[1].ingresos, 150);
    assert.equal(r.pendientes - antes.pendientes, 1);
    assert.equal(new Date(`${r.semanas[0].inicio}T12:00:00Z`).getUTCDay(), 1, 'la semana empieza en lunes');
    const { n } = await uno(`select count(*)::int as n from taller.orden where estado = 'Entregada'
      and date_trunc('week', entregada_en at time zone 'America/Mexico_City') = date_trunc('week', now() at time zone 'America/Mexico_City')`);
    assert.equal(r.semanas[0].terminados, n);
    falla(await recepcion.get('/api/estadisticas'), 403, 'ERR-001');
    falla(await m1.get('/api/estadisticas'), 403, 'ERR-001');
  });

  test('CA-023 / CP-023: se pierde la respuesta de un pago y de unas piezas; Comprobar da el resultado real y Reintentar no duplica', async () => {
    const cadena = await variante({ existencia: 4 });
    const { folio } = await ordenEnReparacion([manoDeObra(500), pieza(cadena.id, 1, 250)]);
    const pago = clave();
    const sinEnviar = clave();
    // La solicitud llega al servicio, pero la interfaz no recibe la respuesta (se ignora a propósito).
    await recepcion.post(`/api/ordenes/${folio}/pagos`, { clave: pago, monto: 100, metodo: 'transferencia' });
    const comprobado = ok(await recepcion.get(`/api/operaciones/${pago}`));
    assert.equal(comprobado.estado, 'guardado');
    assert.equal(comprobado.resultado.saldo, 650);
    assert.equal(ok(await recepcion.get(`/api/operaciones/${sinEnviar}`)).estado, 'no guardado');
    assert.equal(ok(await oscar.get(`/api/operaciones/${pago}`)).estado, 'no guardado', 'solo quien la envió la consulta');
    const reintento = falla(await recepcion.post(`/api/ordenes/${folio}/pagos`, { clave: pago, monto: 100, metodo: 'transferencia' }), 409, 'ERR-007');
    assert.equal(reintento.resultado.saldo, 650);
    assert.equal((await detalle(folio)).pagos.length, 1);
    const piezas = clave();
    await m1.post(`/api/ordenes/${folio}/piezas`, { clave: piezas, piezas: [{ varianteId: cadena.id, cantidad: 1 }] });
    assert.equal(ok(await m1.get(`/api/operaciones/${piezas}`)).estado, 'guardado');
    falla(await m1.post(`/api/ordenes/${folio}/piezas`, { clave: piezas, piezas: [{ varianteId: cadena.id, cantidad: 1 }] }), 409, 'ERR-007');
    assert.equal(await existencia(cadena.id), 3);
    falla(await recepcion.get('/api/operaciones/corta'), 404, 'ERR-001');
  });

  test('CA-022 / CP-022: Recepción no autoriza precios ni correcciones, no administra inventario, personal ni estadísticas', async () => {
    for (const r of [await recepcion.get('/api/pendientes'), await recepcion.get('/api/personal'),
      await recepcion.get('/api/auditoria'), await recepcion.post('/api/correcciones/1/aprobar', { clave: clave() }),
      await recepcion.post('/api/correcciones/1/rechazar'), await recepcion.post('/api/inventario/1', { precio: 1 }),
      await recepcion.post('/api/ordenes/ORD-1/presupuestos/1/autorizar', { revision: 1 })]) {
      falla(r, 403, 'ERR-001');
    }
    const { n } = await uno("select count(*)::int as n from taller.auditoria where accion = 'acceso_denegado' and detalle like '%autorizar%'");
    assert.ok(n >= 1, 'el intento queda en auditoría');
  });

  test('El propietario ve personal con su carga de trabajo y la auditoría', async () => {
    const { folio } = await ordenEnReparacion([manoDeObra(1)], ids.M2);
    const p = ok(await oscar.get('/api/personal'));
    assert.ok(p.mecanicos.find((m) => m.id === ids.M2).ordenes.some((o) => o.folio === folio));
    const sin = await ordenEnReparacion([manoDeObra(1)], null);
    assert.ok(ok(await oscar.get('/api/personal')).sinAsignar.some((o) => o.folio === sin.folio));
    assert.ok(ok(await oscar.get('/api/pendientes')).sinAsignar.some((o) => o.folio === sin.folio));
    const registros = ok(await oscar.get('/api/auditoria')).registros;
    assert.ok(registros.some((r) => r.accion === 'mecanico_asignado'));
    assert.ok(!JSON.stringify(registros).includes(CLAVE), 'sin contraseñas');
  });
});
