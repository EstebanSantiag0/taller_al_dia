// Interfaz de Taller al Día (Entregas 1 y 2). Solo muestra: quien decide permisos y valida datos es el servicio.
// Todo el texto se inserta como texto (nunca como HTML).
const raiz = document.getElementById('app');
const aviso = document.getElementById('aviso');
const NOMBRE_ROL = { REC: 'Recepción', MEC: 'Mecánico', PRO: 'Propietario' };
const TALLER = ['REC', 'PRO'];
const ABIERTAS = ['Recibida', 'Esperando aprobación', 'En reparación', 'Esperando refacción', 'Lista para entregar'];
const COBRABLES = ['Esperando aprobación', 'En reparación', 'Esperando refacción', 'Lista para entregar'];
let yo = null; // persona con sesión
// PEN-005 (M15-4): el servicio cierra la sesión tras 15 minutos sin actividad en computadora y 7 días en celular.
// La interfaz regresa al inicio a tiempo para no dejar datos a la vista en la computadora de recepción.
let minutosSesion = 15;
let ultimoContacto = 0; // cuándo se envió la última solicitud atendida (renueva el plazo)

/* ---------- utilidades ---------- */
function h(etiqueta, atributos = {}, ...hijos) {
  const el = document.createElement(etiqueta);
  for (const [nombre, valor] of Object.entries(atributos)) {
    if (valor === false || valor === null || valor === undefined) continue;
    if (nombre.startsWith('on')) el.addEventListener(nombre.slice(2), valor);
    else el.setAttribute(nombre, valor === true ? '' : valor);
  }
  el.append(...hijos.flat(Infinity).filter((x) => x !== false && x !== null && x !== undefined));
  return el;
}
const icono = (nombre) => h('span', { class: 'icono', 'aria-hidden': 'true' }, nombre);
const chip = (texto, tono = '') => h('span', { class: `chip ${tono}` }, texto);
const ficticio = () => chip('Datos de prueba FICTICIOS', 'alerta');
const boton = (texto, atributos = {}, nombreIcono) =>
  h('button', { type: 'button', ...atributos }, nombreIcono && icono(nombreIcono), h('span', {}, texto));
const enlace = (texto, href, nombreIcono, clase = 'boton') =>
  h('a', { class: clase, href }, nombreIcono && icono(nombreIcono), h('span', {}, texto));
const telefono = (t) => t.replace(/^(\d{2})(\d{4})(\d{4})$/, '$1 $2 $3');
const fecha = (iso) => new Intl.DateTimeFormat('es-MX',
  { dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/Mexico_City' }).format(new Date(iso));
const dia = (texto) => new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'short', timeZone: 'UTC' })
  .format(new Date(`${texto}T12:00:00Z`));
const dinero = (n) => new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' }).format(n);
const bici = (b) => [b.marca, b.tipo, b.color, `rodada ${b.rodada}`].join(' · ');
const errorCaja = (texto) => h('div', { class: 'alerta-caja', role: 'alert' }, icono('error'), h('span', {}, texto));
const notaCaja = (texto, tono = 'info', nombreIcono = 'notifications') =>
  h('div', { class: `alerta-caja ${tono}` }, icono(nombreIcono), h('span', {}, texto));
const logo = () => h('div', { class: 'logo', 'aria-hidden': 'true' }, h('img', { src: '/logo.png', alt: '' })); // RF-021
const seccion = (titulo, ...hijos) => h('section', { class: 'tarjeta' }, h('h2', {}, titulo), ...hijos);
const dato = (nombre, valor) => [h('dt', {}, nombre), h('dd', {}, valor)];
const TONO_ESTADO = {
  Recibida: 'info', 'Esperando aprobación': 'alerta', 'En reparación': 'info', 'Esperando refacción': 'alerta',
  'Lista para entregar': 'exito', Entregada: '', Cancelada: 'error',
};
const chipEstado = (estado) => chip(estado, TONO_ESTADO[estado] ?? '');
const TONO_PRESUPUESTO = { pendiente: 'alerta', aceptado: 'exito', rechazado: 'error' };

let reloj;
function avisar(texto) {
  clearTimeout(reloj);
  aviso.replaceChildren(h('p', {}, texto));
  reloj = setTimeout(() => aviso.replaceChildren(), 5000);
}

/** Clave de operación (SUP-010): se genera una vez y se reutiliza en cada reintento. */
function nuevaClave() {
  if (crypto.randomUUID) return crypto.randomUUID();
  return [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function api(metodo, ruta, cuerpo, { espera = 20_000 } = {}) {
  let respuesta;
  const enviada = Date.now();
  const corte = new AbortController();
  const temporizador = setTimeout(() => corte.abort(), espera);
  try {
    respuesta = await fetch(ruta, {
      method: metodo,
      headers: metodo === 'POST' ? { 'Content-Type': 'application/json' } : {},
      body: metodo === 'POST' ? JSON.stringify(cuerpo ?? {}) : undefined,
      signal: corte.signal,
    });
  } catch {
    const detalle = metodo === 'GET' ? 'Revise su conexión e intente de nuevo.'
      : 'No se pudo confirmar si se guardó: revise antes de repetir.';
    throw { estado: 0, mensaje: `No hay conexión con el sistema. ${detalle}` };
  } finally {
    clearTimeout(temporizador);
  }
  const datos = await respuesta.json().catch(() => ({ mensaje: 'El sistema respondió de forma inesperada.' }));
  if (respuesta.ok) {
    ultimoContacto = enviada;
    if (datos.minutosSinUso) minutosSesion = datos.minutosSinUso;
    return datos;
  }
  if (respuesta.status === 401 && yo) {
    yo = null;
    verAcceso('Su sesión terminó. Inicie sesión de nuevo.');
  }
  throw { estado: respuesta.status, ...datos };
}

/* ---------- RF-020: operaciones «por comprobar» ---------- */
// Pagos, confirmación de piezas, entradas y aprobación de correcciones llevan clave. Si la respuesta no llega, la
// operación queda «por comprobar» en este navegador hasta que se consulte su resultado real.
const llavePendientes = () => `taller.porComprobar.${yo?.id}`;
function pendientesLocales() {
  try { return JSON.parse(localStorage.getItem(llavePendientes()) || '[]'); } catch { return []; }
}
function guardarPendientes(lista) {
  try { localStorage.setItem(llavePendientes(), JSON.stringify(lista)); } catch { /* sin almacenamiento */ }
  pintarPendientes();
}
const quitarPendiente = (clave) => guardarPendientes(pendientesLocales().filter((p) => p.clave !== clave));
const pendientesDe = (folio) => pendientesLocales().filter((p) => p.folio === folio);

/**
 * Envía una operación con clave. Devuelve el resultado guardado; si la respuesta no llega, la deja «por comprobar»;
 * si el servicio la rechaza, queda «no guardado» y se lanza su error.
 */
async function enviarOperacion(op) {
  try {
    const r = await api('POST', op.ruta, { ...op.cuerpo, clave: op.clave });
    quitarPendiente(op.clave);
    return r;
  } catch (e) {
    if (e.estado === 0) {
      guardarPendientes([...pendientesLocales().filter((p) => p.clave !== op.clave), { ...op, cuando: Date.now() }]);
      throw { ...e, porComprobar: true,
        mensaje: 'No se pudo confirmar el resultado. La operación quedó «por comprobar»: use Comprobar antes de repetirla.' };
    }
    quitarPendiente(op.clave);
    // ERR-007 con la misma clave: ya se había guardado; se muestra el resultado original.
    if (e.codigo === 'ERR-007' && e.resultado && Object.keys(e.resultado).length && e.resultado.codigo !== 'ERR-003') {
      return { ...e.resultado, yaRegistrada: true };
    }
    if (e.codigo === 'ERR-007' && e.resultado?.codigo === 'ERR-003') {
      throw { ...e, codigo: 'ERR-003', mensaje: 'Ya se había intentado: no había existencia suficiente. Nada se descontó.' };
    }
    throw e;
  }
}
const operar = (ruta, cuerpo, descripcion, folio) => enviarOperacion({ clave: nuevaClave(), ruta, cuerpo, descripcion, folio });

async function comprobar(op) {
  try {
    const r = await api('GET', `/api/operaciones/${op.clave}`);
    if (r.estado === 'guardado') {
      quitarPendiente(op.clave);
      avisar(`Comprobado: «${op.descripcion}» sí se guardó.`);
      navegar();
    } else {
      guardarPendientes(pendientesLocales().map((p) => (p.clave === op.clave ? { ...p, noGuardado: true } : p)));
      avisar(`«${op.descripcion}» no se guardó. Puede reintentarla sin riesgo de duplicarla.`);
    }
  } catch (e) {
    avisar(e.mensaje || 'No se pudo comprobar. Revise su conexión.');
  }
}

async function reintentar(op) {
  try {
    const r = await enviarOperacion(op);
    avisar(r.yaRegistrada ? `«${op.descripcion}» ya estaba guardada; no se repitió.` : `«${op.descripcion}» guardada.`);
    navegar();
  } catch (e) {
    avisar(e.mensaje || 'No se pudo guardar.');
  }
}

function pintarPendientes() {
  const zona = document.getElementById('por-comprobar');
  if (!zona) return;
  const lista = pendientesLocales();
  zona.replaceChildren(...(lista.length ? [h('div', { class: 'alerta-caja alerta por-comprobar', role: 'alert' },
    h('strong', {}, icono('sync_problem'), ' Operaciones por comprobar'),
    h('ul', {}, lista.map((op) => h('li', {},
      h('span', {}, `${op.descripcion}${op.folio ? ` · ${op.folio}` : ''} · `,
        h('strong', {}, op.noGuardado ? 'no guardado' : 'por comprobar')),
      h('div', { class: 'fila' },
        boton('Comprobar', { onclick: () => comprobar(op) }, 'search'),
        boton('Reintentar', { onclick: () => reintentar(op) }, 'refresh'))))))] : []));
}

/* ---------- formularios ---------- */
/** Campo con etiqueta y lugar para su error (ERR-002). */
function campo(nombre, etiqueta, atributos = {}, ayuda) {
  const { opciones, ...resto } = atributos;
  let entrada;
  if (opciones) {
    entrada = h('select', { id: `c-${nombre}`, name: nombre, ...resto },
      opciones.map(([valor, texto]) => h('option', { value: valor }, texto)));
  } else {
    entrada = h(resto.rows ? 'textarea' : 'input', { id: `c-${nombre}`, name: nombre, autocomplete: 'off', ...resto });
  }
  const nota = ayuda && h('span', { class: 'tenue', id: `a-${nombre}` }, ayuda);
  const falla = h('span', { class: 'mensaje-error', id: `e-${nombre}`, hidden: true });
  if (nota) entrada.setAttribute('aria-describedby', nota.id);
  const poner = (texto) => {
    falla.hidden = !texto;
    falla.replaceChildren(...(texto ? [icono('error'), h('span', {}, texto)] : []));
    if (texto) entrada.setAttribute('aria-invalid', 'true'); else entrada.removeAttribute('aria-invalid');
    const describe = [nota?.id, texto && falla.id].filter(Boolean).join(' ');
    if (describe) entrada.setAttribute('aria-describedby', describe); else entrada.removeAttribute('aria-describedby');
  };
  entrada.addEventListener(opciones ? 'change' : 'input', () => poner(''));
  const control = resto.type === 'password' ? conOjo(entrada) : entrada;
  return {
    nodo: h('div', { class: 'campo' }, h('label', { for: entrada.id }, etiqueta), control, nota, falla),
    entrada, poner,
    get valor() { return entrada.value; },
  };
}

function conOjo(entrada) {
  const ojo = h('button', { type: 'button', 'aria-pressed': 'false', 'aria-label': 'Mostrar contraseña' }, icono('visibility'));
  ojo.addEventListener('click', () => {
    const mostrar = entrada.type === 'password';
    entrada.type = mostrar ? 'text' : 'password';
    ojo.setAttribute('aria-pressed', String(mostrar));
    ojo.firstChild.textContent = mostrar ? 'visibility_off' : 'visibility';
  });
  entrada.classList.add('entrada-clave');
  return h('div', { class: 'con-boton' }, entrada, ojo);
}

/** Envía un formulario una sola vez, marca los campos con error y enfoca el primero. */
function formulario(atributos, campos, enviar, ...hijos) {
  const general = h('div', {});
  const form = h('form', { novalidate: true, method: 'post', ...atributos }, general, ...hijos);
  form.addEventListener('submit', async (evento) => {
    evento.preventDefault();
    const botones = [...form.querySelectorAll('button[type=submit]')];
    if (botones.some((b) => b.disabled)) return;
    botones.forEach((b) => { b.disabled = true; });
    general.replaceChildren();
    campos.forEach((c) => c.poner(''));
    try {
      await enviar();
    } catch (e) {
      if (!e.mensaje) throw e;
      const marcados = campos.filter((c) => e.campos?.[c.entrada.name]);
      marcados.forEach((c) => c.poner(e.campos[c.entrada.name]));
      const sueltos = Object.entries(e.campos || {})
        .filter(([n]) => !campos.some((c) => c.entrada.name === n)).map(([, t]) => t);
      if (e.codigo !== 'CLIENTE_REGISTRADO') general.append(errorCaja([e.mensaje, ...sueltos].join(' ')));
      if (marcados.length) marcados[0].entrada.focus();
      else general.scrollIntoView({ block: 'nearest' });
    } finally {
      botones.forEach((b) => { b.disabled = false; });
    }
  });
  return form;
}

function dialogo(titulo, textoAccion, campos, accion, ...hijos) {
  const caja = h('dialog', { 'aria-labelledby': 'd-titulo' });
  caja.append(formulario({}, campos, async () => { await accion(); caja.close(); },
    h('h2', { id: 'd-titulo' }, titulo), ...hijos,
    h('div', { class: 'acciones' },
      boton('Cancelar', { onclick: () => caja.close() }),
      h('button', { type: 'submit', class: 'principal' }, textoAccion))));
  caja.addEventListener('close', () => caja.remove());
  document.body.append(caja);
  caja.showModal();
  return caja;
}

function radio(nombre, valor, texto, marcado, alCambiar) {
  return h('label', {}, h('input', { type: 'radio', name: nombre, value: valor, checked: marcado, onchange: alCambiar }),
    h('span', {}, texto));
}

function casilla(nombre, texto, marcada) {
  const entrada = h('input', { type: 'checkbox', name: nombre, checked: marcada });
  return { nodo: h('label', { class: 'casilla' }, entrada, h('span', {}, texto)), entrada };
}

/* ---------- acceso (RF-019) ---------- */
function verAcceso(mensaje) {
  document.querySelectorAll('dialog').forEach((d) => d.remove());
  const usuario = campo('usuario', 'Usuario', { type: 'text', autocomplete: 'username', autocapitalize: 'none', spellcheck: 'false', autocorrect: 'off', maxlength: 30 });
  const contrasena = campo('contrasena', 'Contraseña', { type: 'password', autocomplete: 'current-password', maxlength: 200 });
  const form = formulario({ class: 'tarjeta', 'aria-labelledby': 't-acceso' }, [usuario, contrasena], async () => {
    ({ usuario: yo } = await api('POST', '/api/sesion', { usuario: usuario.valor, contrasena: contrasena.valor }));
    history.replaceState(null, '', '#/');
    navegar();
  },
  h('div', { class: 'cabeza' }, logo(),
    h('h1', { id: 't-acceso' }, 'Taller al Día'), h('p', { class: 'tenue' }, 'Inicie sesión con su propia cuenta')),
  mensaje && errorCaja(mensaje),
  usuario.nodo, contrasena.nodo,
  h('button', { type: 'submit', class: 'principal' }, icono('login'), h('span', {}, 'Entrar')),
  h('p', { class: 'tenue' }, '¿Olvidó su contraseña? Pida al propietario del taller que la restablezca.'));
  raiz.replaceChildren(h('main', { class: 'acceso' }, form, ficticio()));
  usuario.entrada.focus();
}

async function salir() {
  try {
    await api('DELETE', '/api/sesion');
  } catch (e) {
    avisar(e.mensaje);
    return;
  }
  yo = null;
  history.replaceState(null, '', '#/');
  verAcceso();
}

/* ---------- estructura ---------- */
function pantalla(seccionActual, ...hijos) {
  // En celular el menú inferior lleva lo principal; lo demás del propietario está en «Más».
  const enlaces = {
    REC: [['#/', 'Reparaciones', 'build', 'ordenes'], ['#/inventario', 'Inventario', 'inventory_2', 'inventario'],
      ['#/servicios', 'Servicios', 'sell', 'servicios']],
    PRO: [['#/', 'Reparaciones', 'build', 'ordenes'], ['#/pendientes', 'Pendientes', 'notifications', 'pendientes'],
      ['#/inventario', 'Inventario', 'inventory_2', 'inventario'], ['#/servicios', 'Servicios', 'sell', 'servicios', 'solo-pc'],
      ['#/personal', 'Personal', 'engineering', 'personal', 'solo-pc'],
      ['#/estadisticas', 'Estadísticas', 'insights', 'estadisticas', 'solo-pc'],
      ['#/usuarios', 'Usuarios', 'group', 'usuarios', 'solo-pc'], ['#/mas', 'Más', 'more_horiz', 'mas', 'solo-celular']],
    MEC: [],
  }[yo.rol];
  const secundarias = ['servicios', 'personal', 'estadisticas', 'usuarios', 'auditoria'];
  const activa = (clave) => clave === seccionActual || (clave === 'mas' && secundarias.includes(seccionActual));
  const principal = h('main', { class: 'contenido', tabindex: '-1' }, h('div', { id: 'por-comprobar' }), ...hijos);
  raiz.replaceChildren(h('div', { class: 'marco' },
    h('header', { class: 'menu' },
      h('div', { class: 'marca' }, logo(),
        h('div', {}, h('strong', {}, 'Taller al Día'), h('small', { class: 'solo-pc' }, 'Taller de bicicletas'),
          h('small', { class: 'solo-celular' }, `Cuenta: ${yo.nombre}`))),
      enlaces.length > 0 && h('nav', { 'aria-label': 'Menú principal' }, enlaces.map(([href, texto, i, clave, clase]) =>
        h('a', { href, class: clase, 'aria-current': activa(clave) && 'page' }, icono(i), h('span', {}, texto)))),
      h('div', { class: 'cuenta' },
        h('div', {}, h('strong', {}, yo.nombre), h('span', { class: 'tenue' }, `@${yo.usuario} · ${NOMBRE_ROL[yo.rol]}`)),
        h('button', { type: 'button', onclick: salir }, icono('logout'),
          h('span', { class: 'solo-pc' }, 'Cerrar sesión'), h('span', { class: 'solo-celular' }, 'Salir')))),
    principal));
  pintarPendientes();
  principal.focus({ preventScroll: true });
  window.scrollTo(0, 0);
  return principal;
}

const titulo = (texto, explicacion, ...acciones) => h('div', { class: 'encabezado' },
  h('div', {}, h('h1', {}, texto), explicacion && h('p', { class: 'tenue' }, explicacion)), ...acciones);

/** Título con flecha de regreso (en celular, arriba a la izquierda). */
const conAtras = (href, etiqueta, ...resto) => h('div', { class: 'con-atras' },
  h('a', { class: 'boton atras', href, 'aria-label': etiqueta }, icono('arrow_back')), ...resto);

/** Estados cargando y error de una pantalla que pide datos. */
async function cargar(zona, pedir, pintar) {
  const intento = location.hash;
  zona.replaceChildren(h('p', { class: 'cargando', role: 'status' }, 'Cargando…'));
  try {
    const datos = await pedir();
    if (location.hash === intento && zona.isConnected) {
      zona.replaceChildren(...[pintar(datos)].flat(Infinity).filter((x) => x !== false && x !== null && x !== undefined));
    }
  } catch (e) {
    if (!zona.isConnected) return;
    zona.replaceChildren(errorCaja(e.mensaje || 'No se pudo cargar.'),
      boton('Reintentar', { onclick: () => cargar(zona, pedir, pintar) }));
  }
}

const vacio = (nombreIcono, tituloTexto, texto) => h('div', { class: 'tarjeta vacio' }, icono(nombreIcono),
  h('h2', {}, tituloTexto), texto && h('p', { class: 'tenue' }, texto));

function sinAcceso() {
  pantalla('', h('div', { class: 'tarjeta vacio' }, icono('lock'), h('h1', {}, 'Acceso no autorizado'),
    h('p', { class: 'tenue' }, 'Su cuenta no tiene permiso para abrir esta pantalla. No se hizo ningún cambio.'),
    h('a', { class: 'boton principal', href: '#/' }, 'Volver al inicio')));
}

/** Acción con confirmación en el servicio; muestra el error en un aviso. */
async function accion(fn, exito) {
  try {
    const r = await fn();
    if (exito) avisar(typeof exito === 'function' ? exito(r) : exito);
    navegar();
    return r;
  } catch (e) {
    avisar(e.mensaje || 'No se pudo completar.');
    if (e.codigo === 'ERR-008' || e.codigo === 'ERR-007') navegar();
    return null;
  }
}

/* ---------- órdenes (RF-001, RF-007) ---------- */
function tarjetaOrden(o) {
  return h('li', {},
    h('a', { class: 'orden', href: `#/orden/${o.folio}` },
      h('div', { class: 'fila' }, chip(o.folio, 'folio'), chipEstado(o.estado),
        o.sePuedeEntregar && chip('Se puede entregar', 'exito'),
        o.porDevolver && chip('Por devolver', 'alerta'), o.enRevision && chip('En revisión de Óscar', 'alerta')),
      o.cliente && h('strong', {}, o.cliente), o.telefono && h('span', { class: 'tenue' }, telefono(o.telefono)),
      h('span', {}, bici(o)), h('span', { class: 'tenue' }, o.trabajo),
      o.cliente && h('span', { class: 'tenue' }, icono('engineering'), ` ${o.mecanico || 'Sin mecánico asignado'}`)));
}

function verOrdenes() {
  const zona = h('div', { class: 'contenedor' });
  const q = campo('q', 'Buscar por folio, nombre o teléfono', { type: 'search', maxlength: 100, enterkeyhint: 'search' });
  const filtro = campo('filtro', 'Mostrar', { opciones: [['abiertas', 'Abiertas y pendientes de cerrar'], ['entregar', 'Listas para entregar'], ['todas', 'Todas']] });
  let ordenes = [];
  let buscando = '';
  const pintar = () => {
    const visibles = ordenes.filter((o) => buscando || filtro.valor === 'todas'
      || (filtro.valor === 'entregar' ? o.estado === 'Lista para entregar'
        : ABIERTAS.includes(o.estado) || o.porDevolver || o.enRevision));
    if (!visibles.length) {
      if (buscando) return vacio('search', 'Sin resultados', `Ninguna orden coincide con «${buscando}». Se busca solo por folio, nombre o teléfono.`);
      if (!ordenes.length) return vacio('pedal_bike', 'Todavía no hay órdenes', 'Registre la primera bicicleta con el botón «Recibir una bicicleta».');
      return vacio('pedal_bike', 'Nada que mostrar', 'Cambie el filtro para ver otras órdenes.');
    }
    return h('ul', { class: 'lista' }, visibles.map(tarjetaOrden));
  };
  const pedir = () => (buscando ? api('POST', '/api/ordenes/buscar', { q: buscando }) : api('GET', '/api/ordenes'));
  const refrescar = () => cargar(zona, pedir, (r) => { ordenes = r.ordenes; return pintar(); });
  filtro.entrada.addEventListener('change', () => zona.replaceChildren(pintar()));
  const buscador = formulario({ class: 'tarjeta buscador', role: 'search' }, [q], async () => {
    buscando = q.valor.trim();
    if (buscando) await api('POST', '/api/ordenes/buscar', { q: buscando }).then((r) => { ordenes = r.ordenes; zona.replaceChildren(pintar()); });
    else refrescar();
  }, h('div', { class: 'fila-buscar' }, q.nodo,
    h('button', { type: 'submit', class: 'principal' }, icono('search'), h('span', {}, 'Buscar')),
    boton('Limpiar', { onclick: () => { q.entrada.value = ''; buscando = ''; refrescar(); } })), filtro.nodo);
  pantalla('ordenes',
    titulo('Reparaciones', 'Bicicletas recibidas en el taller.',
      h('a', { class: 'boton principal', href: '#/nueva' }, icono('add_circle'), h('span', {}, 'Recibir una bicicleta'))),
    buscador, zona, h('div', {}, ficticio()));
  refrescar();
}

const TIPOS = ['Montaña', 'Ruta', 'Urbana', 'Híbrida', 'Infantil', 'BMX'];
const RODADAS = ['12', '16', '20', '24', '26', '27.5', '29', '700c'];
const COMO_LLEGA = ['Llanta ponchada', 'Rayones en cuadro', 'Sin accesorios', 'Deja luces', 'Deja candado', 'Muy sucia'];

function verNueva() {
  const nombre = campo('nombre', 'Nombre del cliente', { type: 'text', maxlength: 100 });
  const tel = campo('telefono', 'Teléfono', { type: 'tel', inputmode: 'tel', maxlength: 16 }, '10 dígitos.');
  const marca = campo('marca', 'Marca', { type: 'text', maxlength: 40 });
  const tipo = campo('tipo', 'Tipo', { type: 'text', maxlength: 40, list: 'tipos' });
  const color = campo('color', 'Color', { type: 'text', maxlength: 40 });
  const rodada = campo('rodada', 'Rodada', { type: 'text', maxlength: 10, list: 'rodadas' });
  const serie = campo('numeroSerie', 'Número de serie (si lo tiene)', { type: 'text', maxlength: 40 });
  const llega = campo('comoLlega', '¿Cómo llega?', { rows: 3, maxlength: 500 });
  const trabajo = campo('trabajo', 'Trabajo solicitado', { rows: 3, maxlength: 500 });
  const campos = [nombre, tel, marca, tipo, color, rodada, serie, llega, trabajo];

  let elegido = null; // cliente registrado que se reutiliza
  let biciId = null; // bicicleta registrada que se reutiliza
  let otraPersona = false; // se confirmó que el teléfono es de otra persona
  let consultado = '';

  const oferta = h('div', { 'aria-live': 'polite' });
  const datosCliente = h('div', { class: 'rejilla' }, nombre.nodo, tel.nodo);
  const datosBici = h('div', { class: 'rejilla' }, marca.nodo, tipo.nodo, color.nodo, rodada.nodo, serie.nodo);
  const registradas = h('div', {});

  function usar(cliente) {
    elegido = cliente;
    biciId = null;
    datosCliente.hidden = true;
    [nombre, tel].forEach((c) => c.poner(''));
    oferta.replaceChildren(h('div', { class: 'alerta-caja oferta' },
      h('span', {}, `Cliente registrado: ${cliente.nombre} · ${telefono(cliente.telefono)}`),
      boton('Cambiar de cliente', { onclick: () => soltar() })));
    if (!cliente.bicicletas.length) return;
    const elegir = (id) => () => { biciId = id; datosBici.hidden = id !== null; };
    registradas.replaceChildren(h('fieldset', {}, h('legend', {}, 'Bicicletas registradas'),
      h('div', { class: 'opciones' },
        cliente.bicicletas.map((b) => radio('bicicleta', b.id, bici(b), false, elegir(b.id))),
        radio('bicicleta', '', 'Otra bicicleta', true, elegir(null)))));
  }

  function soltar() {
    elegido = null; biciId = null; consultado = ''; otraPersona = false;
    datosCliente.hidden = false; datosBici.hidden = false;
    oferta.replaceChildren(); registradas.replaceChildren();
    tel.entrada.value = '';
    tel.entrada.focus();
  }

  function ofrecer(clientes) {
    oferta.replaceChildren(h('div', { class: 'alerta-caja oferta' },
      h('strong', {}, 'Este teléfono ya está registrado'),
      h('div', { class: 'fila' },
        clientes.map((c) => boton(`Usar a ${c.nombre}`, { class: 'principal', onclick: () => usar(c) })),
        boton('Es otra persona', { onclick: () => { otraPersona = true; oferta.replaceChildren(
          h('p', { class: 'tenue' }, 'Se registrará un cliente nuevo con este teléfono.')); } }))));
  }

  // Al completar los 10 dígitos se ofrece el cliente registrado (RF-001).
  tel.entrada.addEventListener('input', async () => {
    const digitos = tel.valor.replace(/[\s-]/g, '');
    if (digitos === consultado) return;
    consultado = digitos;
    otraPersona = false;
    oferta.replaceChildren();
    if (!/^\d{10}$/.test(digitos)) return;
    try {
      const { clientes } = await api('POST', '/api/clientes/buscar', { telefono: digitos });
      if (consultado === digitos && !elegido && clientes.length) ofrecer(clientes);
    } catch { /* al guardar se vuelve a comprobar en el servicio */ }
  });

  const agregar = (texto) => () => {
    const actual = llega.entrada.value.trim();
    llega.entrada.value = (actual ? `${actual}, ${texto.toLowerCase()}` : texto).slice(0, 500);
    llega.poner('');
  };

  const form = formulario({ class: 'tarjeta' }, campos, async () => {
    const cuerpo = {
      cliente: elegido ? { id: elegido.id }
        : { nombre: nombre.valor, telefono: tel.valor, confirmarNuevo: otraPersona },
      bicicleta: biciId ? { id: biciId }
        : { marca: marca.valor, tipo: tipo.valor, color: color.valor, rodada: rodada.valor, numeroSerie: serie.valor },
      comoLlega: llega.valor,
      trabajo: trabajo.valor,
    };
    try {
      const { orden } = await api('POST', '/api/ordenes', cuerpo);
      location.hash = `#/orden/${orden.folio}`;
      avisar(`Orden ${orden.folio} guardada.`);
    } catch (e) {
      if (e.codigo === 'CLIENTE_REGISTRADO') {
        ofrecer(e.clientes);
        oferta.scrollIntoView({ block: 'center' });
        oferta.querySelector('button').focus();
      }
      throw e;
    }
  },
  h('h2', {}, 'Cliente'), datosCliente, oferta,
  h('h2', {}, 'Bicicleta'), registradas, datosBici,
  h('h2', {}, 'Recepción'), llega.nodo,
  h('div', { class: 'fila sugerencias' }, COMO_LLEGA.map((t) => boton(`+ ${t}`, { onclick: agregar(t) }))),
  trabajo.nodo,
  h('datalist', { id: 'tipos' }, TIPOS.map((t) => h('option', { value: t }))),
  h('datalist', { id: 'rodadas' }, RODADAS.map((t) => h('option', { value: t }))),
  h('div', { class: 'acciones' }, h('a', { class: 'boton', href: '#/' }, 'Cancelar'),
    h('button', { type: 'submit', class: 'principal' }, 'Guardar como Recibida')));

  // En celular, flecha arriba para salir sin guardar (pedido del líder, 27 nov); en computadora basta «Cancelar».
  pantalla('ordenes', conAtras('#/', 'Cancelar y volver a Reparaciones',
    titulo('Recibir una bicicleta', 'El sistema asigna el folio al guardar.')), form);
}

/* ---------- detalle de la orden (Recepción y propietario) ---------- */
function tablaLineas(p, { conPrecios = true } = {}) {
  const grupo = (tipo, nombre) => {
    const lineas = p.lineas.filter((l) => l.tipo === tipo);
    if (!lineas.length) return null;
    return h('div', { class: 'grupo-lineas' }, h('h3', {}, nombre),
      h('ul', { class: 'lineas' }, lineas.map((l) => h('li', {},
        h('div', { class: 'linea-texto' },
          h('span', {}, l.tipo === 'refaccion' ? `${l.descripcion} × ${l.cantidad}` : l.descripcion),
          h('span', { class: 'fila etiquetas' },
            l.heredada && chip('Aprobado antes'), l.delCliente && chip('Del cliente'),
            l.especial && chip('Pieza especial'),
            p.porAutorizar && l.requiereAutorizacion && chip('Precio por autorizar', 'alerta'),
            conPrecios && l.precioBase !== null && l.precio !== l.precioBase && !l.delCliente
              && h('span', { class: 'tenue' }, `Base ${dinero(l.precioBase)}`))),
        conPrecios && h('span', { class: 'importe' }, dinero(l.importe))))),
      conPrecios && h('div', { class: 'subtotal' }, h('span', {}, `Subtotal ${nombre.toLowerCase()}`),
        h('span', { class: 'importe' }, dinero(tipo === 'mano_obra' ? p.manoDeObra : p.refacciones))));
  };
  return [grupo('mano_obra', 'Mano de obra'), grupo('refaccion', 'Refacciones'),
    conPrecios && h('div', { class: 'total' }, h('span', {}, 'Total'), h('span', { class: 'importe' }, dinero(p.total)))];
}

function tarjetaPresupuesto(o, p, ultima) {
  const pendiente = p.estado === 'pendiente' && ultima && o.estado === 'Esperando aprobación';
  const acciones = [];
  if (pendiente && p.porAutorizar && yo.rol === 'PRO') {
    acciones.push(boton('Autorizar precios', { class: 'principal', onclick: () => accion(
      () => api('POST', `/api/ordenes/${o.folio}/presupuestos/${p.version}/autorizar`, { revision: p.revision }),
      `Precios del presupuesto v${p.version} autorizados.`) }, 'check_circle'));
  }
  if (pendiente && !p.porAutorizar) {
    acciones.push(boton('El cliente acepta', { class: 'principal', onclick: () => responder(o, p, true) }, 'check'),
      boton('El cliente rechaza', { onclick: () => responder(o, p, false) }, 'close'));
  }
  if (pendiente) acciones.push(enlace('Modificar', `#/orden/${o.folio}/presupuesto/${p.version}`, 'edit'));
  return h('article', { class: `presupuesto ${p.estado}` },
    h('div', { class: 'fila' }, h('strong', {}, `v${p.version} · ${p.adicional ? 'adicional' : 'inicial'}`),
      chip(p.estado, TONO_PRESUPUESTO[p.estado]), p.estado === 'pendiente' && p.porAutorizar && chip('Por autorizar', 'alerta')),
    h('p', { class: 'tenue' }, [`Hecho por ${p.creadoPor}, ${fecha(p.creado)}`,
      p.autorizadoPor && p.estado === 'pendiente' && `precios autorizados por ${p.autorizadoPor}`,
      p.respondidoEn && `respuesta registrada por ${p.respondidoPor}, ${fecha(p.respondidoEn)}`].filter(Boolean).join(' · ')),
    tablaLineas(p),
    pendiente && p.porAutorizar && yo.rol !== 'PRO'
      && notaCaja('Tiene precios distintos del catálogo, trabajo fuera del catálogo o una pieza especial. Óscar debe autorizarlo desde su cuenta antes de registrar la respuesta del cliente.', 'alerta', 'lock'),
    acciones.length > 0 && h('div', { class: 'acciones' }, acciones));
}

function responder(o, p, acepta) {
  const texto = acepta
    ? `Se registrará que el cliente aceptó el presupuesto v${p.version} por ${dinero(p.total)}. Ya no se podrá modificar.`
    : p.adicional
      ? `Se registrará el rechazo del adicional v${p.version}. La reparación sigue con lo ya aprobado.`
      : `Se registrará el rechazo del presupuesto inicial. La orden queda Cancelada, sin cobro, y la bicicleta por devolver.`;
  dialogo(acepta ? 'El cliente acepta' : 'El cliente rechaza', acepta ? 'Registrar aceptación' : 'Registrar rechazo', [], async () => {
    const r = await api('POST', `/api/ordenes/${o.folio}/presupuestos/${p.version}/respuesta`, { acepta });
    avisar(r.faltantes?.length
      ? `Aceptado. Falta existencia de ${r.faltantes.map((f) => f.descripcion).join(', ')}: la orden queda Esperando refacción.`
      : `Respuesta registrada. La orden queda ${r.estado}.`);
    navegar();
  }, h('p', {}, texto));
}

function dialogoPago(o) {
  const monto = campo('monto', 'Monto (MXN)', { type: 'text', inputmode: 'decimal', maxlength: 14 },
    `Saldo: ${dinero(o.saldo)}. Si hay que comprar una pieza especial, capture el anticipo acordado con el cliente.`);
  const metodo = h('fieldset', {}, h('legend', {}, 'Método'),
    h('div', { class: 'opciones' }, radio('metodo', 'efectivo', 'Efectivo', true), radio('metodo', 'transferencia', 'Transferencia', false)));
  dialogo('Registrar pago', 'Guardar pago', [monto], async () => {
    const elegido = metodo.querySelector('input:checked')?.value;
    try {
      const r = await operar(`/api/ordenes/${o.folio}/pagos`, { monto: monto.valor, metodo: elegido },
        `Pago de ${monto.valor} (${elegido})`, o.folio);
      avisar(`${r.yaRegistrada ? 'Ese pago ya estaba guardado. ' : 'Pago guardado. '}Saldo: ${dinero(r.saldo)}.`);
      navegar();
    } catch (e) {
      if (e.porComprobar) { document.querySelector('dialog[open]')?.close(); avisar(e.mensaje); navegar(); return; }
      throw e;
    }
  }, monto.nodo, metodo);
}

function dialogoCancelar(o) {
  const motivo = campo('motivo', 'Motivo de la cancelación', { rows: 3, maxlength: 500 }, 'Obligatorio, de 3 a 500 caracteres.');
  dialogo(`Cancelar ${o.folio}`, 'Cancelar orden', [motivo], async () => {
    const r = await api('POST', `/api/ordenes/${o.folio}/cancelar`, { motivo: motivo.valor });
    avisar(r.enRevision ? 'Orden cancelada. Queda en revisión de Óscar.' : 'Orden cancelada.');
    navegar();
  }, h('p', {}, 'No se borra nada: pagos y piezas se conservan, no se devuelven piezas al inventario ni se anulan cobros. Si hubo trabajo o pagos, Óscar revisa el caso.'),
  motivo.nodo);
}

function dialogoRevision(o) {
  const resolucion = campo('resolucion', 'Resolución', { rows: 3, maxlength: 500 }, 'Por ejemplo: se devolvió el anticipo en efectivo, fuera del sistema.');
  dialogo('Cerrar la revisión', 'Guardar resolución', [resolucion], async () => {
    await api('POST', `/api/ordenes/${o.folio}/revision`, { resolucion: resolucion.valor });
    avisar('Revisión cerrada.');
    navegar();
  }, resolucion.nodo);
}

async function dialogoAsignar(o) {
  let personal;
  try { personal = await api('GET', '/api/personal'); } catch (e) { avisar(e.mensaje); return; }
  const activos = personal.mecanicos.filter((m) => m.activo);
  if (!activos.length) { avisar('No hay mecánicos con cuenta activa. Créelos en Usuarios.'); return; }
  const mecanico = campo('mecanicoId', 'Mecánico responsable', {
    opciones: [['', 'Elija un mecánico'], ...activos.map((m) => [m.id, `${m.nombre} · ${m.ordenes.length} orden(es) abierta(s)`])],
  });
  dialogo(o.mecanico ? 'Cambiar mecánico' : 'Asignar mecánico', 'Guardar', [mecanico], async () => {
    const r = await api('POST', `/api/ordenes/${o.folio}/mecanico`, { mecanicoId: Number(mecanico.valor) || null });
    avisar(`Orden asignada a ${r.mecanico}.`);
    navegar();
  }, h('p', { class: 'tenue' }, 'Un solo responsable por orden. El cambio queda en el historial y el anterior deja de verla.'), mecanico.nodo);
}

async function dialogoLlegada(o) {
  let inventario;
  try { inventario = await api('GET', '/api/inventario'); } catch (e) { avisar(e.mensaje); return; }
  const sugeridas = new Set(o.faltantes.map((f) => f.varianteId));
  const variante = campo('variante', 'Pieza que llegó', {
    opciones: [['', 'Elija la pieza'], ...inventario.variantes
      .sort((a, b) => sugeridas.has(b.id) - sugeridas.has(a.id))
      .map((v) => [v.id, `${sugeridas.has(v.id) ? '★ ' : ''}${v.descripcion} (hay ${v.existencia} ${v.unidad})`])],
  });
  if (o.faltantes[0]) variante.entrada.value = String(o.faltantes[0].varianteId);
  const cantidad = campo('cantidad', 'Cantidad que llegó', { type: 'number', inputmode: 'numeric', min: 1, step: 1 });
  dialogo('Registrar llegada de pieza', 'Registrar entrada', [variante, cantidad], async () => {
    if (!variante.valor) throw { mensaje: 'Revise los campos indicados.', campos: { variante: 'Elija la pieza.' } };
    try {
      await operar(`/api/inventario/${variante.valor}/entrada`, { cantidad: cantidad.valor, folio: o.folio },
        `Entrada de ${cantidad.valor} pieza(s)`, o.folio);
      avisar('Entrada registrada. La orden vuelve a En reparación.');
      navegar();
    } catch (e) {
      if (e.porComprobar) { document.querySelector('dialog[open]')?.close(); avisar(e.mensaje); navegar(); return; }
      throw e;
    }
  }, h('p', { class: 'tenue' }, `Faltaba: ${o.faltantes.map((f) => `${f.descripcion} (había ${f.existencia}, se necesitan ${f.necesaria})`).join('; ') || 'sin detalle'}.`),
  variante.nodo, cantidad.nodo);
}

function formularioNota(folio) {
  const texto = campo('texto', 'Agregar una nota a la bitácora', { rows: 2, maxlength: 500 });
  return formulario({ class: 'nota' }, [texto], async () => {
    await api('POST', `/api/ordenes/${folio}/observaciones`, { texto: texto.valor });
    avisar('Nota guardada en la bitácora.');
    navegar();
  }, texto.nodo, h('div', { class: 'acciones' }, h('button', { type: 'submit' }, 'Guardar nota')));
}

const bitacora = (o) => seccion('Bitácora',
  h('dl', {}, o.bitacora.map((e) => dato(fecha(e.instante), `${e.autor}: ${e.texto}`))), formularioNota(o.folio));

function verOrden(folio) {
  const zona = h('div', { class: 'contenido-interno' });
  pantalla('ordenes', h('div', {}, enlace('Reparaciones', '#/', 'arrow_back')), zona);
  cargar(zona, () => api('GET', `/api/ordenes/${folio}`), ({ orden: o }) => {
    const ultima = o.presupuestos.at(-1);
    const porComprobar = pendientesDe(o.folio);
    const principales = [];
    if (o.estado === 'Recibida') principales.push(enlace('Hacer presupuesto', `#/orden/${o.folio}/presupuesto`, 'receipt_long', 'boton principal'));
    if (o.estado === 'En reparación') principales.push(enlace('Presupuesto adicional', `#/orden/${o.folio}/presupuesto`, 'receipt_long'));
    if (o.estado === 'Esperando refacción' && yo.rol === 'PRO') principales.push(boton('Registrar llegada de pieza', { class: 'principal', onclick: () => dialogoLlegada(o) }, 'inventory_2'));
    if (o.estado === 'Lista para entregar') {
      const bloqueo = o.saldo > 0 ? `Solo se entrega con saldo en cero. Saldo: ${dinero(o.saldo)}.`
        : porComprobar.length ? 'Hay pagos por comprobar en esta orden. Compruébelos antes de entregar (ERR-005).' : null;
      principales.push(boton('Entregar bicicleta', {
        class: 'principal', 'aria-disabled': bloqueo ? 'true' : null,
        onclick: () => (bloqueo ? avisar(bloqueo) : dialogo('Entregar bicicleta', 'Registrar entrega', [], async () => {
          await api('POST', `/api/ordenes/${o.folio}/entregar`);
          avisar('Bicicleta entregada.');
          navegar();
        }, h('p', {}, `Saldo en cero. Se registrará la entrega de ${o.folio}.`))),
      }, 'handshake'));
      if (bloqueo) principales.push(h('p', { class: 'tenue bloqueo' }, bloqueo));
    }
    if (COBRABLES.includes(o.estado) && o.saldo > 0) principales.push(boton('Registrar pago', { onclick: () => dialogoPago(o) }, 'payments'));
    if (o.estado === 'Cancelada' && o.porDevolver) {
      principales.push(boton('Registrar devolución de la bicicleta', { onclick: () => dialogo('Devolución', 'Registrar devolución', [], async () => {
        await api('POST', `/api/ordenes/${o.folio}/devolucion`);
        avisar('Devolución registrada.');
        navegar();
      }, h('p', {}, 'Se registrará que el cliente recogió su bicicleta.')) }, 'undo'));
    }
    if (o.estado === 'Cancelada' && o.enRevision && yo.rol === 'PRO') principales.push(boton('Cerrar revisión', { class: 'principal', onclick: () => dialogoRevision(o) }, 'task_alt'));

    const resumen = h('div', { class: 'tarjeta' },
      h('div', { class: 'fila' }, h('h1', {}, `Orden ${o.folio}`), chipEstado(o.estado),
        o.porDevolver && chip('Por devolver', 'alerta'), o.enRevision && chip('En revisión de Óscar', 'alerta')),
      o.estado === 'Esperando refacción' && o.faltantes.length > 0 && notaCaja(
        `Falta: ${o.faltantes.map((f) => `${f.descripcion} (hay ${f.existencia}, se necesitan ${f.necesaria})`).join('; ')}.`
        + (yo.rol === 'PRO' ? '' : ' Óscar registra la llegada de la pieza.'), 'alerta', 'warning'),
      o.cancelacion && notaCaja(`Cancelada por ${o.cancelacion.canceladaPor}, ${fecha(o.cancelacion.canceladaEn)}: ${o.cancelacion.motivo}.`
        + (o.enRevision ? ' En revisión de Óscar.' : '')
        + (o.cancelacion.resolucion ? ` Resolución de ${o.cancelacion.resueltaPor}: ${o.cancelacion.resolucion}.` : '')
        + (o.cancelacion.devueltaEn ? ` Bicicleta devuelta el ${fecha(o.cancelacion.devueltaEn)}.` : ''), 'error', 'cancel'),
      o.entrega && notaCaja(`Entregada por ${o.entrega.entregadaPor}, ${fecha(o.entrega.entregadaEn)}.`, 'exito', 'handshake'),
      principales.length > 0 && h('div', { class: 'acciones izquierda' }, principales),
      h('dl', {}, dato('Cliente', o.cliente), dato('Teléfono', telefono(o.telefono)), dato('Bicicleta', bici(o)),
        dato('Número de serie', o.numeroSerie || 'Sin número de serie'), dato('Cómo llega', o.comoLlega),
        dato('Trabajo solicitado', o.trabajo), dato('Registrada', fecha(o.creada))));

    const mecanico = seccion('Mecánico',
      h('p', {}, o.mecanico ? `Responsable: ${o.mecanico}` : 'Sin mecánico asignado.'),
      o.asignaciones.length > 0 && h('ul', { class: 'historial' }, o.asignaciones.map((a) =>
        h('li', { class: 'tenue' }, `${fecha(a.instante)} · ${a.anterior ? `${a.anterior} → ` : ''}${a.nuevo} (por ${a.por})`))),
      yo.rol === 'PRO' && ABIERTAS.includes(o.estado) && h('div', { class: 'acciones izquierda' },
        boton(o.mecanico ? 'Cambiar mecánico' : 'Asignar mecánico', { onclick: () => dialogoAsignar(o) }, 'assignment_ind')),
      yo.rol === 'REC' && h('p', { class: 'tenue' }, 'Óscar asigna y cambia al mecánico.'));

    const aceptado = o.presupuestos.some((p) => p.estado === 'aceptado');
    const cobro = seccion('Cobro',
      !aceptado && !o.pagos.length ? h('p', { class: 'tenue' }, 'Sin presupuesto aceptado: todavía no hay nada que cobrar.')
        : h('dl', {}, dato('Total aceptado', dinero(o.total)), dato('Pagado', dinero(o.pagado)), dato('Saldo', dinero(o.saldo))),
      o.pagos.length > 0 && h('ul', { class: 'historial' }, o.pagos.map((p) => h('li', {},
        `${fecha(p.instante)} · ${{ anticipo: 'Anticipo', abono: 'Abono', liquidacion: 'Liquidación' }[p.tipo]} de ${dinero(p.monto)} en ${p.metodo} (${p.usuario})`))),
      porComprobar.length > 0 && notaCaja('Hay operaciones por comprobar en esta orden (arriba).', 'alerta', 'sync_problem'));

    const piezas = o.consumos.length > 0 && seccion('Piezas usadas',
      h('ul', { class: 'historial' }, o.consumos.map((m) => h('li', {}, `${m.descripcion} × ${m.cantidad} ${m.unidad} · ${m.usuario}, ${fecha(m.instante)}`,
        m.correcciones.map((c) => h('span', { class: 'tenue' }, ` · corrección ${c.ajuste > 0 ? '+' : ''}${c.ajuste}: ${c.estado}`))))));

    return [resumen,
      seccion('Presupuestos', o.presupuestos.length
        ? o.presupuestos.map((p) => tarjetaPresupuesto(o, p, p === ultima))
        : h('p', { class: 'tenue' }, 'Todavía no hay presupuesto.')),
      cobro, mecanico, piezas, bitacora(o),
      h('div', { class: 'acciones' },
        ABIERTAS.includes(o.estado) && boton('Cancelar orden', { class: 'peligro', onclick: () => dialogoCancelar(o) }, 'cancel'),
        h('a', { class: 'boton', href: '#/nueva' }, 'Recibir otra bicicleta'))];
  });
}

/* ---------- editor de presupuesto (RF-003, RF-004, RF-009) ---------- */
/** Lo ya aprobado que hereda un adicional, con sus subtotales. */
function aprobado(lineas) {
  const conImporte = lineas.map((l) => ({ ...l, heredada: true, importe: l.importe ?? l.precio * l.cantidad }));
  const suma = (tipo) => conImporte.filter((l) => l.tipo === tipo).reduce((t, l) => t + l.importe, 0);
  return { lineas: conImporte, porAutorizar: false, manoDeObra: suma('mano_obra'), refacciones: suma('refaccion'),
    total: suma('mano_obra') + suma('refaccion') };
}

function verPresupuesto(folio, version) {
  const zona = h('div', { class: 'contenido-interno' });
  pantalla('ordenes', conAtras(`#/orden/${folio}`, 'Volver a la orden',
    titulo(version ? `Modificar presupuesto v${version}` : 'Presupuesto', `Orden ${folio}`)), zona);
  cargar(zona, () => Promise.all([api('GET', `/api/ordenes/${folio}`), api('GET', '/api/servicios'), api('GET', '/api/inventario')]),
    ([{ orden: o }, { servicios }, { variantes }]) => editor(o, servicios, variantes, version));
}

function editor(o, servicios, variantes, version) {
  const editando = version ? o.presupuestos.find((p) => p.version === version) : null;
  const aceptada = o.presupuestos.filter((p) => p.estado === 'aceptado').at(-1);
  const adicional = editando ? editando.adicional : o.estado === 'En reparación';
  if (version && (!editando || editando.estado !== 'pendiente')) {
    return [errorCaja('Este presupuesto ya no se puede modificar.'), enlace('Volver a la orden', `#/orden/${o.folio}`)];
  }
  if (!version && !['Recibida', 'En reparación'].includes(o.estado)) {
    return [errorCaja(`La orden está ${o.estado}: no se puede hacer un presupuesto nuevo.`), enlace('Volver a la orden', `#/orden/${o.folio}`)];
  }
  const heredadas = editando ? editando.lineas.filter((l) => l.heredada) : adicional ? aceptada.lineas : [];
  const deVariante = (id) => variantes.find((v) => v.id === id);
  // Líneas nuevas: { tipo, servicioId, varianteId, especial, delCliente, descripcion, cantidad, precio, precioBase }
  let lineas = editando ? editando.lineas.filter((l) => !l.heredada).map((l) => ({ ...l, precio: String(l.precio) })) : [];
  const lista = h('div', { class: 'lineas-editor' });
  const totalNodo = h('strong', { class: 'importe' });
  const general = h('div', {});
  const pideAutorizacion = (l) => {
    const precio = Number(l.precio);
    if (l.tipo === 'mano_obra') return !l.servicioId || precio !== l.precioBase;
    if (l.delCliente) return false;
    if (l.especial) return true;
    return precio !== l.precioBase;
  };

  function filaLinea(l, i) {
    const tipoTexto = l.tipo === 'mano_obra' ? (l.servicioId ? 'Servicio del catálogo' : 'Mano de obra libre')
      : l.delCliente ? 'Pieza del cliente (no se descuenta, vale $0)' : l.especial ? 'Pieza especial (fuera del inventario)' : 'Pieza del inventario';
    const errores = h('div', { class: 'mensaje-error-linea' });
    const desc = h('input', { type: 'text', name: `descripcion-${i}`, maxlength: 200, value: l.descripcion || '',
      'aria-label': `Descripción de la línea ${i + 1}`, readonly: l.tipo === 'refaccion' && l.varianteId && !l.delCliente ? true : null,
      oninput: (e) => { l.descripcion = e.target.value; } });
    const cantidad = l.tipo === 'refaccion' && h('input', { type: 'number', name: `cantidad-${i}`, min: 1, step: 1, inputmode: 'numeric',
      value: l.cantidad ?? 1, 'aria-label': `Cantidad de la línea ${i + 1}`, oninput: (e) => { l.cantidad = e.target.value; recalcular(); } });
    const precio = h('input', { type: 'text', name: `precio-${i}`, inputmode: 'decimal', maxlength: 14, value: l.delCliente ? '0' : (l.precio ?? ''),
      disabled: l.delCliente, 'aria-label': `Precio unitario de la línea ${i + 1}`, oninput: (e) => { l.precio = e.target.value; recalcular(); } });
    const marca = h('span', { class: 'marca-autorizacion' });
    l.pintar = () => {
      const pide = yo.rol !== 'PRO' && pideAutorizacion(l);
      marca.replaceChildren(...(pide ? [chip('Pedirá autorización de Óscar', 'alerta')] : []));
    };
    l.errores = errores;
    l.nodos = { desc, cantidad, precio };
    // Al corregir la línea se retiran sus avisos de error.
    for (const n of [desc, cantidad, precio].filter(Boolean)) {
      n.addEventListener('input', () => {
        Object.values(l.nodos).filter(Boolean).forEach((x) => x.removeAttribute('aria-invalid'));
        errores.replaceChildren();
      });
    }
    l.pintar();
    return h('div', { class: 'linea-editable' },
      h('div', { class: 'fila' }, h('strong', {}, tipoTexto), marca,
        l.precioBase !== null && l.precioBase !== undefined && h('span', { class: 'tenue' }, `Precio base ${dinero(l.precioBase)}`)),
      h('div', { class: 'linea-campos' },
        h('label', { class: 'campo descripcion' }, h('span', {}, 'Descripción'), desc),
        cantidad && h('label', { class: 'campo' }, h('span', {}, 'Cantidad'), cantidad),
        h('label', { class: 'campo' }, h('span', {}, l.tipo === 'refaccion' ? 'Precio unitario' : 'Precio'), precio),
        boton('Quitar', { class: 'quitar', 'aria-label': `Quitar la línea ${i + 1}`, onclick: () => { lineas.splice(i, 1); pintar(); } }, 'delete')),
      errores);
  }

  function recalcular() {
    const suma = [...heredadas.map((l) => l.importe ?? l.precio * l.cantidad),
      ...lineas.map((l) => (l.delCliente ? 0 : (Number(l.precio) || 0) * (l.tipo === 'refaccion' ? Number(l.cantidad) || 0 : 1)))]
      .reduce((a, b) => a + b, 0);
    totalNodo.textContent = dinero(Math.round(suma * 100) / 100);
    lineas.forEach((l) => l.pintar?.());
  }

  function pintar() {
    lista.replaceChildren(...(lineas.length ? lineas.map(filaLinea)
      : [h('p', { class: 'tenue' }, 'Agregue servicios, mano de obra o piezas con los botones de abajo.')]));
    recalcular();
  }

  const servicio = campo('servicio', 'Servicio del catálogo', { opciones: [['', 'Elija un servicio'], ...servicios.map((s) => [s.id, `${s.nombre} · ${dinero(s.precioBase)}`])] });
  const pieza = campo('pieza', 'Pieza del inventario', { opciones: [['', 'Elija una pieza'], ...variantes.map((v) => [v.id, `${v.descripcion} · ${dinero(v.precio)} · hay ${v.existencia} ${v.unidad}`])] });
  const agregarServicio = () => {
    const s = servicios.find((x) => String(x.id) === servicio.valor);
    if (!s) { servicio.poner('Elija un servicio.'); return; }
    // RN-015: se copian el precio base y las piezas sugeridas como propuesta editable; nada se descuenta.
    lineas.push({ tipo: 'mano_obra', servicioId: s.id, descripcion: s.nombre, precio: String(s.precioBase), precioBase: s.precioBase });
    for (const p of s.piezas) {
      lineas.push({ tipo: 'refaccion', varianteId: p.varianteId, descripcion: p.descripcion, cantidad: p.cantidad, precio: String(p.precio), precioBase: p.precio });
    }
    servicio.entrada.value = '';
    pintar();
  };
  const agregarPieza = () => {
    const v = deVariante(Number(pieza.valor));
    if (!v) { pieza.poner('Elija una pieza.'); return; }
    lineas.push({ tipo: 'refaccion', varianteId: v.id, descripcion: v.descripcion, cantidad: 1, precio: String(v.precio), precioBase: v.precio });
    pieza.entrada.value = '';
    pintar();
  };
  const agregar = (l) => () => { lineas.push(l); pintar(); lista.lastElementChild?.querySelector('input')?.focus(); };

  async function guardar(evento) {
    evento.preventDefault();
    const enviar = evento.submitter || evento.target.querySelector('button[type=submit]');
    if (enviar.disabled) return;
    enviar.disabled = true;
    general.replaceChildren();
    lineas.forEach((l) => l.errores?.replaceChildren());
    const cuerpo = {
      lineas: lineas.map((l) => ({
        tipo: l.tipo, servicioId: l.servicioId ?? null, varianteId: l.delCliente && !l.varianteId ? null : l.varianteId ?? null,
        especial: l.especial === true, delCliente: l.delCliente === true, descripcion: l.descripcion,
        cantidad: l.tipo === 'refaccion' ? l.cantidad : 1, precio: l.delCliente ? 0 : l.precio,
      })),
    };
    try {
      if (editando) await api('POST', `/api/ordenes/${o.folio}/presupuestos/${editando.version}`, { ...cuerpo, revision: editando.revision });
      else await api('POST', `/api/ordenes/${o.folio}/presupuestos`, cuerpo);
      avisar('Presupuesto guardado. La orden queda Esperando aprobación.');
      location.hash = `#/orden/${o.folio}`;
    } catch (e) {
      const campos = e.campos || {};
      const sueltos = [];
      for (const [nombre, texto] of Object.entries(campos)) {
        const [, clase, indice] = /^(\w+)-(\d+)$/.exec(nombre) || [];
        const l = indice !== undefined && lineas[Number(indice)];
        if (l) {
          l.errores.append(h('span', { class: 'mensaje-error' }, icono('error'), h('span', {}, texto)));
          const nodo = l.nodos[{ descripcion: 'desc', cantidad: 'cantidad', precio: 'precio' }[clase]];
          if (nodo) nodo.setAttribute('aria-invalid', 'true');
        } else sueltos.push(texto);
      }
      general.append(errorCaja([e.mensaje || 'No se pudo guardar.', ...sueltos].join(' ')));
      (lista.querySelector('[aria-invalid="true"]') || general).scrollIntoView({ block: 'center' });
      lista.querySelector('[aria-invalid="true"]')?.focus();
    } finally {
      enviar.disabled = false;
    }
  }

  pintar();
  return h('form', { class: 'tarjeta editor', novalidate: true, onsubmit: guardar },
    general,
    adicional && notaCaja('Presupuesto adicional: lo ya aprobado se conserva sin cambios y el trabajo nuevo no se hace hasta que el cliente acepte.', 'info', 'receipt_long'),
    heredadas.length > 0 && h('div', { class: 'heredadas' }, h('h2', {}, 'Aprobado antes (no cambia)'), tablaLineas(aprobado(heredadas))),
    h('h2', {}, adicional ? 'Trabajo adicional' : 'Líneas del presupuesto'),
    lista,
    h('div', { class: 'agregar' },
      h('div', { class: 'fila-buscar' }, servicio.nodo, boton('Agregar servicio', { onclick: agregarServicio }, 'add')),
      h('div', { class: 'fila-buscar' }, pieza.nodo, boton('Agregar pieza', { onclick: agregarPieza }, 'add')),
      h('div', { class: 'fila' },
        boton('Mano de obra libre', { onclick: agregar({ tipo: 'mano_obra', servicioId: null, descripcion: '', precio: '', precioBase: null }) }, 'add'),
        boton('Pieza especial', { onclick: agregar({ tipo: 'refaccion', especial: true, descripcion: '', cantidad: 1, precio: '', precioBase: null }) }, 'add'),
        boton('Pieza del cliente', { onclick: agregar({ tipo: 'refaccion', delCliente: true, descripcion: '', cantidad: 1, precio: '0', precioBase: null }) }, 'add'))),
    yo.rol !== 'PRO' && h('p', { class: 'tenue' }, 'Si cambia un precio del catálogo o del inventario, agrega trabajo fuera del catálogo o una pieza especial, el presupuesto quedará por autorizar por Óscar.'),
    h('div', { class: 'total grande' }, h('span', {}, 'Total'), totalNodo),
    h('div', { class: 'acciones' }, enlace('Cancelar', `#/orden/${o.folio}`),
      h('button', { type: 'submit', class: 'principal' }, icono('receipt_long'), h('span', {}, 'Guardar presupuesto'))),
    ficticio());
}

/* ---------- pendientes de Óscar ---------- */
function verPendientes() {
  const zona = h('div', { class: 'contenido-interno' });
  pantalla('pendientes', titulo('Pendientes', 'Lo que espera su autorización o su decisión.'), zona);
  cargar(zona, () => api('GET', '/api/pendientes'), (p) => {
    const nada = !p.autorizaciones.length && !p.correcciones.length && !p.revisiones.length && !p.sinAsignar.length;
    const filaEnlace = (href, ...texto) => h('li', {}, h('a', { class: 'renglon', href }, ...texto, icono('chevron_right')));
    return [
      nada && vacio('task_alt', 'Nada pendiente', 'No hay precios por autorizar, correcciones, revisiones ni órdenes sin mecánico.'),
      p.autorizaciones.length > 0 && seccion(`Precios por autorizar (${p.autorizaciones.length})`,
        h('ul', { class: 'renglones' }, p.autorizaciones.map((a) => filaEnlace(`#/orden/${a.folio}`,
          chip(a.folio, 'folio'), h('span', {}, `v${a.version}${a.adicional ? ' adicional' : ''} · ${dinero(a.total)} · de ${a.creadoPor}`))))),
      p.correcciones.length > 0 && seccion(`Correcciones de inventario (${p.correcciones.length})`,
        h('ul', { class: 'renglones' }, p.correcciones.map((c) => h('li', { class: 'correccion' },
          h('div', {}, h('div', { class: 'fila' }, chip(c.folio, 'folio'), h('strong', {}, c.descripcion)),
            h('p', {}, `Se registraron ${-c.original} ${c.unidad}; ajuste ${c.ajuste > 0 ? '+' : ''}${c.ajuste}. Existencia actual: ${c.existencia}.`),
            h('p', { class: 'tenue' }, `${c.solicitante}: «${c.motivo}»`)),
          h('div', { class: 'fila botones' },
            boton('Aprobar', { class: 'principal', onclick: () => accion(() => operar(`/api/correcciones/${c.id}/aprobar`, {}, `Aprobar corrección de ${c.descripcion}`, c.folio), 'Corrección aprobada: se aplicó una sola vez.') }, 'check'),
            boton('Rechazar', { onclick: () => accion(() => api('POST', `/api/correcciones/${c.id}/rechazar`), 'Corrección rechazada; el inventario no cambia.') }, 'close')))))),
      p.revisiones.length > 0 && seccion(`Cancelaciones en revisión (${p.revisiones.length})`,
        h('ul', { class: 'renglones' }, p.revisiones.map((r) => filaEnlace(`#/orden/${r.folio}`, chip(r.folio, 'folio'), h('span', {}, r.motivo))))),
      p.sinAsignar.length > 0 && seccion(`Sin mecánico asignado (${p.sinAsignar.length})`,
        h('ul', { class: 'renglones' }, p.sinAsignar.map((o) => filaEnlace(`#/orden/${o.folio}`, chip(o.folio, 'folio'), chipEstado(o.estado))))),
      p.avisosInventario > 0 && h('div', { class: 'tarjeta' },
        notaCaja(`${p.avisosInventario} pieza(s) llegaron a su mínimo de reposición.`, 'alerta', 'inventory_2'),
        enlace('Ver inventario', '#/inventario', 'inventory_2')),
    ];
  });
}

/* ---------- inventario (RF-011 a RF-013) ---------- */
function dialogoVariante(articulos) {
  const articulo = campo('articulo', 'Artículo', { opciones: [['', 'Elija el artículo'], ...articulos.map((a) => [a.nombre, a.nombre])] });
  const medidas = h('div', { class: 'rejilla' });
  let atributos = [];
  const campos = [];
  articulo.entrada.addEventListener('change', () => {
    const a = articulos.find((x) => x.nombre === articulo.valor);
    atributos = (a?.atributos || []).map((at) => campo(`atributo-${at.clave}`, `${at.etiqueta}${at.obligatorio ? '' : ' (opcional)'}`, { type: 'text', maxlength: 30 }));
    medidas.replaceChildren(...atributos.map((c) => c.nodo));
    // Las medidas dependen del artículo: se agregan a los campos del formulario para marcar sus errores.
    campos.splice(0, campos.length, articulo, ...atributos, existencia, minimo, precio);
  });
  const existencia = campo('existencia', 'Existencia inicial', { type: 'number', min: 0, step: 1, inputmode: 'numeric', value: '0' });
  const minimo = campo('minimo', 'Mínimo de reposición (opcional)', { type: 'number', min: 0, step: 1, inputmode: 'numeric' }, 'Vacío = pendiente: no se avisa (PEN-001).');
  const precio = campo('precio', 'Precio de venta por unidad (MXN)', { type: 'text', inputmode: 'decimal', maxlength: 14 });
  const ficticia = casilla('ficticio', 'Dato de prueba (FICTICIO)', true);
  campos.push(articulo, existencia, minimo, precio);
  dialogo('Nueva variante', 'Guardar variante', campos, async () => {
    await api('POST', '/api/inventario', {
      articulo: articulo.valor, existencia: existencia.valor, minimo: minimo.valor, precio: precio.valor, ficticio: ficticia.entrada.checked,
      atributos: Object.fromEntries(atributos.map((c) => [c.entrada.name.replace('atributo-', ''), c.valor])),
    });
    avisar('Variante guardada.');
    navegar();
  }, articulo.nodo, medidas, h('div', { class: 'rejilla' }, existencia.nodo, minimo.nodo), precio.nodo, ficticia.nodo);
}

function dialogoEditarVariante(v) {
  const minimo = campo('minimo', 'Mínimo de reposición (opcional)', { type: 'number', min: 0, step: 1, inputmode: 'numeric', value: v.minimo ?? '' }, 'Vacío = pendiente: no se avisa.');
  const precio = campo('precio', 'Precio de venta por unidad (MXN)', { type: 'text', inputmode: 'decimal', maxlength: 14, value: String(v.precio) });
  const ficticia = casilla('ficticio', 'Dato de prueba (FICTICIO)', v.ficticio);
  dialogo(v.descripcion, 'Guardar cambios', [minimo, precio], async () => {
    await api('POST', `/api/inventario/${v.id}`, { minimo: minimo.valor, precio: precio.valor, ficticio: ficticia.entrada.checked });
    avisar('Variante actualizada.');
    navegar();
  }, h('p', { class: 'tenue' }, 'El artículo y las medidas no cambian: si son otras, es otra variante.'), minimo.nodo, precio.nodo, ficticia.nodo);
}

function dialogoEntrada(v) {
  const cantidad = campo('cantidad', `Cantidad que llegó (${v.unidad})`, { type: 'number', min: 1, step: 1, inputmode: 'numeric' });
  dialogo(`Entrada: ${v.descripcion}`, 'Registrar entrada', [cantidad], async () => {
    try {
      const r = await operar(`/api/inventario/${v.id}/entrada`, { cantidad: cantidad.valor }, `Entrada de ${cantidad.valor} ${v.unidad} de ${v.descripcion}`);
      avisar(`Entrada registrada. Existencia: ${r.variante?.existencia ?? 'actualizada'}.`);
      navegar();
    } catch (e) {
      if (e.porComprobar) { document.querySelector('dialog[open]')?.close(); avisar(e.mensaje); navegar(); return; }
      throw e;
    }
  }, h('p', { class: 'tenue' }, `Existencia actual: ${v.existencia} ${v.unidad}. Si la pieza era para una orden en espera, regístrela desde esa orden.`), cantidad.nodo);
}

async function dialogoMovimientos(v) {
  let r;
  try { r = await api('GET', `/api/inventario/${v.id}/movimientos`); } catch (e) { avisar(e.mensaje); return; }
  const nombre = { consumo: 'Consumo', entrada: 'Entrada', correccion: 'Corrección' };
  const caja = h('dialog', { 'aria-labelledby': 'd-mov' }, h('div', { class: 'dialogo-contenido' },
    h('h2', { id: 'd-mov' }, v.descripcion),
    h('p', { class: 'tenue' }, `Existencia: ${r.variante.existencia} ${v.unidad}. Los movimientos no se borran ni se editan.`),
    r.movimientos.length ? h('ul', { class: 'historial' }, r.movimientos.map((m) => h('li', {},
      `${fecha(m.instante)} · ${nombre[m.tipo]} ${m.cantidad > 0 ? '+' : ''}${m.cantidad}${m.folio ? ` · ${m.folio}` : ''} · ${m.usuario}${m.motivo ? ` · «${m.motivo}»` : ''}`)))
      : h('p', {}, 'Sin movimientos.'),
    h('div', { class: 'acciones' }, boton('Cerrar', { onclick: () => caja.close() }))));
  caja.addEventListener('close', () => caja.remove());
  document.body.append(caja);
  caja.showModal();
}

function verInventario() {
  const zona = h('div', { class: 'contenido-interno' });
  let datos;
  const filtro = campo('filtro', 'Filtrar por artículo o medida', { type: 'search', maxlength: 60 });
  const pintar = () => {
    const texto = filtro.valor.trim().toLowerCase();
    const visibles = datos.variantes.filter((v) => !texto || v.descripcion.toLowerCase().includes(texto));
    if (!datos.variantes.length) return vacio('inventory_2', 'Sin variantes', yo.rol === 'PRO' ? 'Registre la primera con «Nueva variante». Use datos marcados FICTICIO mientras llega el catálogo de Óscar (PEN-003).' : 'Óscar todavía no registra piezas.');
    if (!visibles.length) return vacio('search', 'Sin resultados', 'Ninguna variante coincide con el filtro.');
    const grupos = [...new Set(visibles.map((v) => v.articulo))];
    return grupos.map((a) => seccion(a, h('ul', { class: 'renglones' }, visibles.filter((v) => v.articulo === a).map((v) => h('li', { class: 'variante' },
      h('div', {},
        h('div', { class: 'fila' }, h('strong', {}, v.descripcion), v.ficticio && chip('FICTICIO', 'alerta'),
          v.aviso && chip('Reponer: llegó al mínimo', 'error')),
        h('p', { class: 'tenue' }, `Existencia: ${v.existencia} ${v.unidad} · Mínimo: ${v.minimoPendiente ? 'pendiente (sin aviso)' : v.minimo}`
          + (v.precio !== undefined ? ` · Precio: ${dinero(v.precio)}` : ''))),
      h('div', { class: 'fila botones' },
        yo.rol === 'PRO' && boton('Entrada', { 'aria-label': `Registrar entrada de ${v.descripcion}`, onclick: () => dialogoEntrada(v) }, 'add'),
        yo.rol === 'PRO' && boton('Editar', { 'aria-label': `Editar ${v.descripcion}`, onclick: () => dialogoEditarVariante(v) }, 'edit'),
        boton('Movimientos', { 'aria-label': `Movimientos de ${v.descripcion}`, onclick: () => dialogoMovimientos(v) }, 'history')))))));
  };
  const lista = h('div', { class: 'contenido-interno' });
  filtro.entrada.addEventListener('input', () => datos && lista.replaceChildren(...[pintar()].flat()));
  pantalla('inventario',
    titulo('Inventario', 'Existencias por variante. Nunca quedan en negativo y se descuentan una sola vez, al confirmar las piezas.',
      yo.rol === 'PRO' && boton('Nueva variante', { class: 'principal', onclick: () => dialogoVariante(datos?.articulos || []) }, 'add_circle')),
    yo.rol === 'REC' && notaCaja('Recepción consulta el inventario; Óscar registra variantes, entradas y mínimos.', 'info', 'lock'),
    zona, h('div', {}, ficticio()));
  cargar(zona, () => api('GET', '/api/inventario'), (r) => {
    datos = r;
    lista.replaceChildren(...[pintar()].flat());
    return [h('div', { class: 'tarjeta' }, filtro.nodo), lista];
  });
}

/* ---------- servicios (RF-002) ---------- */
function dialogoServicio(variantes, s) {
  const nombre = campo('nombre', 'Nombre del servicio', { type: 'text', maxlength: 80, value: s?.nombre ?? '' });
  const precio = campo('precioBase', 'Precio base de mano de obra (MXN)', { type: 'text', inputmode: 'decimal', maxlength: 14, value: s ? String(s.precioBase) : '' });
  const ficticia = casilla('ficticio', 'Dato de prueba (FICTICIO)', s?.ficticio ?? true);
  let piezas = (s?.piezas || []).map((p) => ({ varianteId: p.varianteId, cantidad: p.cantidad }));
  const zonaPiezas = h('div', { class: 'piezas-sugeridas' });
  const pintarPiezas = () => zonaPiezas.replaceChildren(...piezas.map((p, i) => h('div', { class: 'fila-buscar' },
    h('label', { class: 'campo' }, h('span', {}, `Pieza ${i + 1}`), h('select', { name: `pieza-${i}`, onchange: (e) => { p.varianteId = Number(e.target.value) || null; } },
      h('option', { value: '' }, 'Elija una pieza'),
      variantes.map((v) => h('option', { value: v.id, selected: v.id === p.varianteId }, v.descripcion)))),
    h('label', { class: 'campo cantidad' }, h('span', {}, 'Cantidad'), h('input', { type: 'number', name: `cantidad-${i}`, min: 1, step: 1, value: p.cantidad, oninput: (e) => { p.cantidad = e.target.value; } })),
    boton('Quitar', { onclick: () => { piezas.splice(i, 1); pintarPiezas(); } }, 'delete'))));
  pintarPiezas();
  dialogo(s ? 'Editar servicio' : 'Nuevo servicio', 'Guardar servicio', [nombre, precio], async () => {
    const cuerpo = { nombre: nombre.valor, precioBase: precio.valor, ficticio: ficticia.entrada.checked, piezas };
    if (s) await api('POST', `/api/servicios/${s.id}`, cuerpo);
    else await api('POST', '/api/servicios', cuerpo);
    avisar('Servicio guardado. Los presupuestos ya aceptados no cambian.');
    navegar();
  }, nombre.nodo, precio.nodo, h('h3', {}, 'Piezas sugeridas (no se descuentan)'), zonaPiezas,
  boton('Agregar pieza sugerida', { onclick: () => { piezas.push({ varianteId: null, cantidad: 1 }); pintarPiezas(); } }, 'add'),
  ficticia.nodo);
}

function verServicios() {
  const zona = h('div', { class: 'contenido-interno' });
  let variantes = [];
  pantalla('servicios',
    titulo('Servicios', 'Catálogo con precio base y piezas sugeridas. Cambiarlo no altera presupuestos ya aceptados.',
      yo.rol === 'PRO' && boton('Nuevo servicio', { class: 'principal', onclick: () => dialogoServicio(variantes) }, 'add_circle')),
    yo.rol === 'REC' && notaCaja('Recepción consulta el catálogo; solo Óscar lo modifica.', 'info', 'lock'),
    zona, h('div', {}, ficticio()));
  cargar(zona, () => Promise.all([api('GET', '/api/servicios'), api('GET', '/api/inventario')]), ([{ servicios }, inv]) => {
    variantes = inv.variantes;
    if (!servicios.length) return vacio('sell', 'Sin servicios', yo.rol === 'PRO' ? 'Agregue el primero con «Nuevo servicio».' : 'Óscar todavía no registra servicios.');
    return h('ul', { class: 'lista' }, servicios.map((s) => h('li', {}, h('div', { class: 'orden' },
      h('div', { class: 'fila' }, h('strong', {}, s.nombre), s.ficticio && chip('FICTICIO', 'alerta')),
      h('span', {}, `Mano de obra: ${dinero(s.precioBase)}`),
      h('span', { class: 'tenue' }, s.piezas.length ? `Piezas sugeridas: ${s.piezas.map((p) => `${p.descripcion} × ${p.cantidad}`).join('; ')}` : 'Sin piezas sugeridas'),
      yo.rol === 'PRO' && h('div', { class: 'acciones izquierda' }, boton('Editar', { 'aria-label': `Editar ${s.nombre}`, onclick: () => dialogoServicio(variantes, s) }, 'edit'))))));
  });
}

/* ---------- personal (RF-006) ---------- */
function verPersonal() {
  const zona = h('div', { class: 'contenido-interno' });
  pantalla('personal', titulo('Personal', 'Mecánicos y su carga de trabajo. Cada orden tiene un solo responsable; los cambios quedan en el historial.'), zona);
  cargar(zona, () => api('GET', '/api/personal'), ({ mecanicos, sinAsignar }) => {
    const activos = mecanicos.filter((m) => m.activo);
    return [
      !mecanicos.length && notaCaja('Todavía no hay cuentas de mecánico. Créelas en Usuarios con el rol «Mecánico».', 'info', 'engineering'),
      mecanicos.length > 0 && h('ul', { class: 'lista' }, mecanicos.map((m) => h('li', {}, h('div', { class: 'orden' },
        h('div', { class: 'fila' }, h('strong', {}, m.nombre), !m.activo && chip('Desactivado', 'error')),
        h('span', {}, `${m.ordenes.length} orden(es) abierta(s)`),
        m.ordenes.length > 0 && h('div', { class: 'fila' }, m.ordenes.map((o) => h('a', { class: 'chip folio', href: `#/orden/${o.folio}` }, `${o.folio} · ${o.estado}`))))))),
      seccion(`Órdenes abiertas sin mecánico (${sinAsignar.length})`,
        sinAsignar.length ? h('ul', { class: 'renglones' }, sinAsignar.map((o) => {
          const elegir = h('select', { 'aria-label': `Mecánico para ${o.folio}` }, h('option', { value: '' }, 'Elija'),
            activos.map((m) => h('option', { value: m.id }, `${m.nombre} (${m.ordenes.length})`)));
          return h('li', { class: 'variante' },
            h('div', {}, h('div', { class: 'fila' }, h('a', { class: 'chip folio', href: `#/orden/${o.folio}` }, o.folio), chipEstado(o.estado)),
              h('p', { class: 'tenue' }, `${bici(o)} · ${o.trabajo}`)),
            h('div', { class: 'fila botones' }, elegir, boton('Asignar', { onclick: () => {
              if (!elegir.value) { avisar('Elija un mecánico.'); return; }
              accion(() => api('POST', `/api/ordenes/${o.folio}/mecanico`, { mecanicoId: Number(elegir.value) }), (r) => `${o.folio} asignada a ${r.mecanico}.`);
            } }, 'assignment_ind')));
        })) : h('p', { class: 'tenue' }, 'Todas las órdenes abiertas tienen responsable.')),
    ];
  });
}

/* ---------- estadísticas (RF-018, SUP-004) ---------- */
/** La política de contenido no permite estilos en línea: el ancho se pone desde JavaScript. */
function barra(fraccion) {
  const relleno = h('span', {});
  relleno.style.width = `${Math.round(fraccion * 100)}%`;
  return relleno;
}

function verEstadisticas() {
  const zona = h('div', { class: 'contenido-interno' });
  pantalla('estadisticas', titulo('Estadísticas', 'Semanas de lunes a domingo (hora de la Ciudad de México). Ingresos por la fecha del pago guardado, anticipos incluidos.'), zona);
  cargar(zona, () => api('GET', '/api/estadisticas'), (r) => {
    const maximo = Math.max(1, ...r.semanas.map((s) => s.ingresos));
    return [
      h('div', { class: 'cifras' },
        h('div', { class: 'tarjeta cifra' }, h('span', { class: 'tenue' }, 'Trabajos pendientes (órdenes abiertas)'), h('strong', {}, String(r.pendientes))),
        h('div', { class: 'tarjeta cifra' }, h('span', { class: 'tenue' }, 'Terminados esta semana (entregados)'), h('strong', {}, String(r.semanas[0].terminados))),
        h('div', { class: 'tarjeta cifra' }, h('span', { class: 'tenue' }, 'Ingresos esta semana'), h('strong', {}, dinero(r.semanas[0].ingresos)))),
      seccion('Ingresos y trabajos terminados por semana',
        h('table', { class: 'tabla' },
          h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, 'Semana'), h('th', { scope: 'col' }, 'Ingresos'), h('th', { scope: 'col' }, 'Terminados'))),
          h('tbody', {}, r.semanas.map((s) => h('tr', {},
            h('th', { scope: 'row' }, `${dia(s.inicio)} – ${dia(s.fin)}`),
            h('td', {}, h('div', { class: 'barra' }, barra(s.ingresos / maximo)), dinero(s.ingresos)),
            h('td', {}, String(s.terminados))))))),
      seccion('Pendientes por estado', h('dl', {}, Object.entries(r.porEstado).map(([e, n]) => dato(e, String(n))))),
    ];
  });
}

/* ---------- usuarios (RF-019) y auditoría ---------- */
function verUsuarios() {
  const zona = h('div', {});
  const refrescar = () => cargar(zona, () => api('GET', '/api/usuarios'), ({ usuarios }) =>
    h('ul', { class: 'tarjeta lista-usuarios' }, usuarios.map(fila)));

  function fila(u) {
    const propia = u.id === yo.id;
    return h('li', { class: 'persona' },
      h('div', { class: 'quien' }, h('strong', {}, u.nombre), h('div', { class: 'tenue' }, `@${u.usuario} · ${NOMBRE_ROL[u.rol]}`)),
      h('div', { class: 'estado' }, chip(u.activo ? 'Activo' : 'Desactivado', u.activo ? 'exito' : 'error'),
        propia && chip('Su cuenta')),
      h('div', { class: 'fila botones' },
        boton('Cambiar contraseña', { 'aria-label': `Cambiar contraseña de ${u.nombre}`, onclick: () => restablecer(u) }),
        !propia && boton(u.activo ? 'Desactivar' : 'Activar',
          { 'aria-label': `${u.activo ? 'Desactivar' : 'Activar'} a ${u.nombre}`, onclick: () => (u.activo ? desactivar(u) : activar(u)) })));
  }

  function desactivar(u) {
    dialogo('Desactivar usuario', 'Desactivar', [], async () => {
      await api('POST', `/api/usuarios/${u.id}/desactivar`);
      avisar(`${u.nombre} ya no puede iniciar sesión.`);
      refrescar();
    }, h('p', {}, `${u.nombre} ya no podrá iniciar sesión. Su sesión abierta se cierra y sus registros se conservan.`));
  }

  async function activar(u) {
    try {
      await api('POST', `/api/usuarios/${u.id}/activar`);
      avisar(`${u.nombre} puede iniciar sesión de nuevo.`);
      refrescar();
    } catch (e) {
      avisar(e.mensaje);
    }
  }

  function restablecer(u) {
    const clave = campo('contrasena', 'Contraseña nueva', { type: 'password', autocomplete: 'new-password', maxlength: 200 }, 'Al menos 8 caracteres.');
    dialogo('Cambiar contraseña', 'Guardar contraseña', [clave], async () => {
      await api('POST', `/api/usuarios/${u.id}/contrasena`, { contrasena: clave.valor });
      avisar(`Contraseña de ${u.nombre} actualizada.`);
    }, h('p', {}, `${u.nombre} (@${u.usuario}). Sus otras sesiones abiertas se cerrarán y, si estaba bloqueada por intentos fallidos, podrá entrar.`), clave.nodo);
  }

  function nuevo() {
    const nombre = campo('nombre', 'Nombre', { type: 'text', maxlength: 100 });
    const usuario = campo('usuario', 'Nombre de usuario (único)', { type: 'text', maxlength: 30, autocapitalize: 'none', spellcheck: 'false' }, 'Sin acentos ni espacios. Ejemplo: laura.gomez');
    const clave = campo('contrasena', 'Contraseña inicial', { type: 'password', autocomplete: 'new-password', maxlength: 200 }, 'Al menos 8 caracteres.');
    const roles = h('fieldset', {}, h('legend', {}, 'Rol (uno por persona)'),
      h('div', { class: 'opciones' }, Object.entries(NOMBRE_ROL).map(([valor, texto]) => radio('rol', valor, texto, false))));
    dialogo('Nuevo usuario', 'Crear usuario', [nombre, usuario, clave], async () => {
      await api('POST', '/api/usuarios', {
        nombre: nombre.valor, usuario: usuario.valor, contrasena: clave.valor,
        rol: roles.querySelector('input:checked')?.value,
      });
      avisar('Usuario creado.');
      refrescar();
    }, nombre.nodo, usuario.nodo, roles, clave.nodo);
  }

  pantalla('usuarios',
    titulo('Usuarios y cuentas', 'Cada persona entra con su propia cuenta y tiene un solo rol.',
      boton('Nuevo usuario', { class: 'principal', onclick: nuevo }, 'person_add')),
    zona,
    h('div', { class: 'fila' }, ficticio(), enlace('Ver auditoría', '#/auditoria', 'history')));
  refrescar();
}

const ACCIONES = {
  acceso_denegado: 'Acceso denegado', inicio_fallido: 'Inicio de sesión fallido', inicio_bloqueado: 'Inicio bloqueado',
  inicio_cuenta_desactivada: 'Intento con cuenta desactivada', usuario_creado: 'Usuario creado', usuario_activado: 'Usuario activado',
  usuario_desactivado: 'Usuario desactivado', contrasena_restablecida: 'Contraseña cambiada', presupuesto_creado: 'Presupuesto',
  presupuesto_editado: 'Presupuesto modificado', precio_autorizado: 'Precio autorizado', presupuesto_aceptado: 'Presupuesto aceptado',
  presupuesto_rechazado: 'Presupuesto rechazado', mecanico_asignado: 'Asignación', piezas_confirmadas: 'Piezas confirmadas',
  piezas_sin_existencia: 'Piezas sin existencia', pago: 'Pago', entrega: 'Entrega', cancelacion: 'Cancelación',
  revision_cerrada: 'Revisión cerrada', devolucion: 'Devolución', variante_creada: 'Variante creada', variante_editada: 'Variante editada',
  entrada: 'Entrada de inventario', correccion_solicitada: 'Corrección solicitada', correccion_aprobada: 'Corrección aprobada',
  correccion_rechazada: 'Corrección rechazada', servicio_creado: 'Servicio creado', servicio_editado: 'Servicio editado',
};

function verAuditoria() {
  const zona = h('div', {});
  pantalla('auditoria', conAtras('#/usuarios', 'Volver a Usuarios',
    titulo('Auditoría', 'Quién hizo qué y cuándo (últimos 300 registros). Nunca guarda contraseñas.')), zona);
  cargar(zona, () => api('GET', '/api/auditoria'), ({ registros }) => (registros.length
    ? h('ul', { class: 'tarjeta renglones' }, registros.map((r) => h('li', {},
      h('span', { class: 'tenue' }, fecha(r.instante)), ' · ', h('strong', {}, ACCIONES[r.accion] || r.accion),
      ` · ${r.usuario || 'sin sesión'}${r.detalle ? ` · ${r.detalle}` : ''}`)))
    : vacio('history', 'Sin registros')));
}

function verMas() {
  pantalla('mas', titulo('Más', `Cuenta: ${yo.nombre}`),
    h('ul', { class: 'tarjeta renglones' }, [['#/servicios', 'Servicios', 'sell'], ['#/personal', 'Personal', 'engineering'],
      ['#/estadisticas', 'Estadísticas', 'insights'], ['#/usuarios', 'Usuarios', 'group'], ['#/auditoria', 'Auditoría', 'history']]
      .map(([href, texto, i]) => h('li', {}, h('a', { class: 'renglon', href }, icono(i), h('span', {}, texto), icono('chevron_right'))))));
}

/* ---------- mecánico (RF-008, RF-010, RF-014) ---------- */
function verMisOrdenes() {
  const zona = h('div', { class: 'contenedor' });
  pantalla('', titulo(`Hola, ${yo.nombre}`, 'Sus órdenes asignadas. Precios y cobros los ve Recepción.'), zona);
  cargar(zona, () => api('GET', '/api/ordenes'), ({ ordenes }) => (ordenes.length
    ? h('ul', { class: 'lista' }, ordenes.map(tarjetaOrden))
    : h('div', { class: 'tarjeta vacio' }, icono('build'), h('h2', {}, 'Sin órdenes asignadas'),
      h('p', {}, 'Su cuenta de mecánico está activa.'),
      h('p', { class: 'tenue' }, 'Cuando Óscar le asigne una orden, aparecerá aquí.'))));
}

function dialogoTerminar(o, variantes) {
  // Lo presupuestado viene marcado; también puede registrar otra pieza que haya usado (decisión del 1 dic 2026).
  const lineas = [];
  for (const p of o.piezas.filter((x) => x.varianteId && !x.delCliente)) {
    const ya = lineas.find((l) => l.varianteId === p.varianteId);
    if (ya) ya.cantidad += p.cantidad; else lineas.push({ varianteId: p.varianteId, descripcion: p.descripcion, cantidad: p.cantidad, usada: true });
  }
  const zonaLineas = h('div', { class: 'renglones' });
  const pintar = () => zonaLineas.replaceChildren(...(lineas.length ? lineas.map((l, i) => h('div', { class: 'pieza-usada' },
    h('label', { class: 'casilla' }, h('input', { type: 'checkbox', checked: l.usada, onchange: (e) => { l.usada = e.target.checked; } }), h('span', {}, l.descripcion)),
    h('label', { class: 'campo cantidad' }, h('span', {}, 'Cantidad usada'),
      h('input', { type: 'number', name: `cantidad-${i}`, min: 1, step: 1, inputmode: 'numeric', value: l.cantidad, oninput: (e) => { l.cantidad = e.target.value; } }))))
    : [h('p', { class: 'tenue' }, 'El presupuesto no tiene piezas del inventario.')]));
  pintar();
  const otra = campo('otra', 'Otra pieza que usó', { opciones: [['', 'Elija una pieza'], ...variantes.map((v) => [v.id, `${v.descripcion} (hay ${v.existencia} ${v.unidad})`])] });
  const delCliente = o.piezas.filter((p) => p.delCliente);
  dialogo('Terminar y confirmar piezas', 'Confirmar y terminar', [], async () => {
    const piezas = lineas.filter((l) => l.usada).map((l) => ({ varianteId: l.varianteId, cantidad: l.cantidad }));
    try {
      await operar(`/api/ordenes/${o.folio}/piezas`, { piezas }, 'Confirmar piezas y terminar', o.folio);
      avisar('Trabajo terminado. Las piezas se descontaron una sola vez.');
      navegar();
    } catch (e) {
      if (e.porComprobar) { document.querySelector('dialog[open]')?.close(); avisar(e.mensaje); navegar(); return; }
      if (e.codigo === 'ERR-003') { document.querySelector('dialog[open]')?.close(); avisar(e.mensaje); navegar(); return; }
      throw e;
    }
  }, h('p', { class: 'tenue' }, 'Marque solo lo que de verdad usó. Se descuenta una sola vez; si falta existencia no se descuenta nada y la orden queda Esperando refacción.'),
  zonaLineas,
  h('div', { class: 'fila-buscar' }, otra.nodo, boton('Agregar', { onclick: () => {
    const v = variantes.find((x) => String(x.id) === otra.valor);
    if (!v) { otra.poner('Elija una pieza.'); return; }
    const ya = lineas.find((l) => l.varianteId === v.id);
    if (ya) ya.usada = true; else lineas.push({ varianteId: v.id, descripcion: v.descripcion, cantidad: 1, usada: true });
    otra.entrada.value = '';
    pintar();
  } }, 'add')),
  delCliente.length > 0 && notaCaja(`Del cliente (no se descuentan): ${delCliente.map((p) => `${p.descripcion} × ${p.cantidad}`).join('; ')}.`, 'info', 'pedal_bike'));
}

function dialogoCorreccion(o, m) {
  const ajuste = campo('ajuste', 'Ajuste', { type: 'number', step: 1, inputmode: 'numeric' }, `Se registraron ${m.cantidad}. Escriba +1 si registró una de más (regresa al inventario) o −1 si usó una más.`);
  const motivo = campo('motivo', 'Motivo', { rows: 2, maxlength: 500 });
  dialogo(`Corregir: ${m.descripcion}`, 'Enviar solicitud', [ajuste, motivo], async () => {
    await api('POST', `/api/movimientos/${m.id}/correccion`, { ajuste: ajuste.valor, motivo: motivo.valor });
    avisar('Solicitud enviada. Óscar la aprueba o rechaza; mientras tanto el inventario no cambia.');
    navegar();
  }, ajuste.nodo, motivo.nodo);
}

function verOrdenMecanico(folio) {
  const zona = h('div', { class: 'contenido-interno' });
  pantalla('', conAtras('#/', 'Volver a mis órdenes', titulo(`Orden ${folio}`, 'Su trabajo en esta bicicleta.')), zona);
  cargar(zona, () => Promise.all([api('GET', `/api/ordenes/${folio}`), api('GET', '/api/inventario')]), ([{ orden: o }, { variantes }]) => [
    h('div', { class: 'tarjeta' },
      h('div', { class: 'fila' }, chip(o.folio, 'folio'), chipEstado(o.estado)),
      o.presupuestoPendiente && notaCaja('Hay un presupuesto esperando la respuesta del cliente. No haga el trabajo nuevo hasta que lo acepte.', 'alerta', 'lock'),
      o.estado === 'Esperando refacción' && notaCaja(`Falta: ${o.faltantes.map((f) => `${f.descripcion} (hay ${f.existencia}, se necesitan ${f.necesaria})`).join('; ') || 'una pieza'}. Óscar registra cuando llegue.`, 'alerta', 'warning'),
      h('dl', {}, dato('Bicicleta', bici(o)), dato('Número de serie', o.numeroSerie || 'Sin número de serie'),
        dato('Cómo llega', o.comoLlega), dato('Trabajo solicitado', o.trabajo)),
      o.estado === 'En reparación' && h('div', { class: 'acciones izquierda' },
        boton('Terminar y confirmar piezas', { class: 'principal', onclick: () => dialogoTerminar(o, variantes) }, 'task_alt'))),
    seccion('Trabajo aprobado',
      o.trabajos.length ? h('ul', { class: 'historial' }, o.trabajos.map((t) => h('li', {}, t.descripcion))) : h('p', { class: 'tenue' }, 'Todavía no hay presupuesto aceptado.'),
      o.piezas.length > 0 && h('h3', {}, 'Piezas'),
      o.piezas.length > 0 && h('ul', { class: 'historial' }, o.piezas.map((p) => h('li', {}, `${p.descripcion} × ${p.cantidad}`,
        p.delCliente && h('span', { class: 'tenue' }, ' · del cliente, no se descuenta'), p.especial && h('span', { class: 'tenue' }, ' · pieza especial'))))),
    o.consumos.length > 0 && seccion('Piezas que registró',
      h('ul', { class: 'renglones' }, o.consumos.map((m) => {
        const pendiente = m.correcciones.some((c) => c.estado === 'pendiente');
        return h('li', { class: 'variante' }, h('div', {}, h('strong', {}, `${m.descripcion} × ${m.cantidad}`),
          m.correcciones.map((c) => h('p', { class: 'tenue' }, `Corrección ${c.ajuste > 0 ? '+' : ''}${c.ajuste}: ${c.estado}`))),
        !pendiente && boton('Solicitar corrección', { onclick: () => dialogoCorreccion(o, m) }, 'edit'));
      }))),
    bitacora(o),
  ]);
}

/* ---------- sesión sin actividad (PEN-005, M15-4) ---------- */
const plazo = (m) => (m % 1440 === 0 ? `${m / 1440} días` : `${m} minutos`);

/** Si ya pasó el plazo sin actividad, regresa al inicio de sesión. */
function revisarSesion() {
  if (!yo || Date.now() < ultimoContacto + minutosSesion * 60_000) return false;
  yo = null;
  api('DELETE', '/api/sesion').catch(() => {});
  history.replaceState(null, '', '#/');
  verAcceso(`Por seguridad, la sesión se cerró tras ${plazo(minutosSesion)} sin actividad. Inicie sesión de nuevo.`);
  return true;
}

// Tocar, escribir o desplazarse cuenta como actividad: se avisa al servicio (como mucho cada 20 segundos en
// computadora y cada 5 minutos en celular) para que no cierre la sesión mientras se llena un formulario.
let renovando = false;
async function hayActividad() {
  if (!yo || revisarSesion() || renovando) return;
  if (Date.now() - ultimoContacto < (minutosSesion > 60 ? 300_000 : 20_000)) return;
  renovando = true;
  try { await api('GET', '/api/sesion'); } catch { /* sin conexión: se intenta con el siguiente movimiento */ }
  renovando = false;
}
for (const tipo of ['pointerdown', 'keydown', 'input', 'wheel', 'touchstart']) {
  document.addEventListener(tipo, hayActividad, { capture: true, passive: true });
}
document.addEventListener('visibilitychange', revisarSesion);
window.addEventListener('focus', revisarSesion);
setInterval(revisarSesion, 10_000);

/* ---------- navegación ---------- */
function navegar() {
  if (!yo) return verAcceso();
  document.querySelectorAll('dialog').forEach((d) => d.remove());
  const ruta = location.hash.slice(1) || '/';
  const orden = /^\/orden\/(ORD-\d+)$/.exec(ruta);
  const presupuesto = /^\/orden\/(ORD-\d+)\/presupuesto(?:\/(\d+))?$/.exec(ruta);
  const taller = TALLER.includes(yo.rol);
  const pro = yo.rol === 'PRO';
  if (ruta === '/') return yo.rol === 'MEC' ? verMisOrdenes() : verOrdenes();
  if (orden) return yo.rol === 'MEC' ? verOrdenMecanico(orden[1]) : verOrden(orden[1]);
  if (ruta === '/nueva' && taller) return verNueva();
  if (presupuesto && taller) return verPresupuesto(presupuesto[1], presupuesto[2] ? Number(presupuesto[2]) : null);
  if (ruta === '/inventario' && taller) return verInventario();
  if (ruta === '/servicios' && taller) return verServicios();
  if (ruta === '/pendientes' && pro) return verPendientes();
  if (ruta === '/personal' && pro) return verPersonal();
  if (ruta === '/estadisticas' && pro) return verEstadisticas();
  if (ruta === '/usuarios' && pro) return verUsuarios();
  if (ruta === '/auditoria' && pro) return verAuditoria();
  if (ruta === '/mas' && pro) return verMas();
  return sinAcceso();
}

window.addEventListener('hashchange', navegar);

async function iniciar() {
  try {
    ({ usuario: yo } = await api('GET', '/api/sesion'));
    navegar();
  } catch (e) {
    if (e.estado === 401) return verAcceso();
    raiz.replaceChildren(h('main', { class: 'acceso' }, errorCaja(e.mensaje || 'No se pudo abrir el sistema.'),
      boton('Reintentar', { onclick: iniciar })));
  }
}
iniciar();
