// Interfaz de la Entrega 1. Solo muestra: quien decide permisos y valida datos es el servicio.
// Todo el texto se inserta como texto (nunca como HTML).
const raiz = document.getElementById('app');
const aviso = document.getElementById('aviso');
const NOMBRE_ROL = { REC: 'Recepción', MEC: 'Mecánico', PRO: 'Propietario' };
const TALLER = ['REC', 'PRO'];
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
const telefono = (t) => t.replace(/^(\d{2})(\d{4})(\d{4})$/, '$1 $2 $3');
const fecha = (iso) => new Intl.DateTimeFormat('es-MX',
  { dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/Mexico_City' }).format(new Date(iso));
const bici = (b) => [b.marca, b.tipo, b.color, `rodada ${b.rodada}`].join(' · ');
const errorCaja = (texto) => h('div', { class: 'alerta-caja', role: 'alert' }, icono('error'), h('span', {}, texto));
const logo = () => h('div', { class: 'logo', 'aria-hidden': 'true' }, h('img', { src: '/logo.png', alt: '' })); // RF-021

let reloj;
function avisar(texto) {
  clearTimeout(reloj);
  aviso.replaceChildren(h('p', {}, texto));
  reloj = setTimeout(() => aviso.replaceChildren(), 5000);
}

async function api(metodo, ruta, cuerpo) {
  let respuesta;
  const enviada = Date.now();
  try {
    respuesta = await fetch(ruta, {
      method: metodo,
      headers: metodo === 'POST' ? { 'Content-Type': 'application/json' } : {},
      body: metodo === 'POST' ? JSON.stringify(cuerpo ?? {}) : undefined,
    });
  } catch {
    const detalle = metodo === 'GET' ? 'Revise su conexión e intente de nuevo.'
      : 'No se pudo confirmar si se guardó: revise la lista antes de repetir.';
    throw { estado: 0, mensaje: `No hay conexión con el sistema. ${detalle}` };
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

/** Campo con etiqueta y lugar para su error (ERR-002). */
function campo(nombre, etiqueta, atributos = {}, ayuda) {
  const entrada = h(atributos.rows ? 'textarea' : 'input', { id: `c-${nombre}`, name: nombre, autocomplete: 'off', ...atributos });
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
  entrada.addEventListener('input', () => poner(''));
  const control = atributos.type === 'password' ? conOjo(entrada) : entrada;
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
function pantalla(seccion, ...hijos) {
  const enlaces = [
    TALLER.includes(yo.rol) && ['#/', 'Reparaciones', 'build', 'ordenes'],
    yo.rol === 'PRO' && ['#/usuarios', 'Usuarios', 'group', 'usuarios'],
  ].filter(Boolean);
  const principal = h('main', { class: 'contenido', tabindex: '-1' }, ...hijos);
  raiz.replaceChildren(h('div', { class: 'marco' },
    h('header', { class: 'menu' },
      h('div', { class: 'marca' }, logo(),
        h('div', {}, h('strong', {}, 'Taller al Día'), h('small', { class: 'solo-pc' }, 'Taller de bicicletas'),
          h('small', { class: 'solo-celular' }, `Cuenta: ${yo.nombre}`))),
      enlaces.length > 0 && h('nav', { 'aria-label': 'Menú principal' }, enlaces.map(([href, texto, i, clave]) =>
        h('a', { href, 'aria-current': clave === seccion && 'page' }, icono(i), h('span', {}, texto)))),
      h('div', { class: 'cuenta' },
        h('div', {}, h('strong', {}, yo.nombre), h('span', { class: 'tenue' }, `@${yo.usuario} · ${NOMBRE_ROL[yo.rol]}`)),
        h('button', { type: 'button', onclick: salir }, icono('logout'),
          h('span', { class: 'solo-pc' }, 'Cerrar sesión'), h('span', { class: 'solo-celular' }, 'Salir')))),
    principal));
  principal.focus({ preventScroll: true });
  window.scrollTo(0, 0);
  return principal;
}

const titulo = (texto, explicacion, ...acciones) => h('div', { class: 'encabezado' },
  h('div', {}, h('h1', {}, texto), explicacion && h('p', { class: 'tenue' }, explicacion)), ...acciones);

/** Estados cargando y error de una pantalla que pide datos. */
async function cargar(zona, pedir, pintar) {
  const intento = location.hash;
  zona.replaceChildren(h('p', { class: 'cargando', role: 'status' }, 'Cargando…'));
  try {
    const datos = await pedir();
    if (location.hash === intento && zona.isConnected) zona.replaceChildren(...[pintar(datos)].flat());
  } catch (e) {
    if (!zona.isConnected) return;
    zona.replaceChildren(errorCaja(e.mensaje || 'No se pudo cargar.'),
      boton('Reintentar', { onclick: () => cargar(zona, pedir, pintar) }));
  }
}

function sinAcceso() {
  pantalla('', h('div', { class: 'tarjeta vacio' }, icono('lock'), h('h1', {}, 'Acceso no autorizado'),
    h('p', { class: 'tenue' }, 'Su cuenta no tiene permiso para abrir esta pantalla. No se hizo ningún cambio.'),
    h('a', { class: 'boton principal', href: '#/' }, 'Volver al inicio')));
}

function verMecanico() {
  pantalla('', h('div', { class: 'tarjeta vacio' }, icono('build'), h('h1', {}, `Hola, ${yo.nombre}`),
    h('p', {}, 'Su cuenta de mecánico está activa.'),
    h('p', { class: 'tenue' }, 'Las pantallas del mecánico (sus órdenes y avances) llegan en una entrega posterior.')));
}

/* ---------- órdenes (RF-001) ---------- */
function verOrdenes() {
  const zona = h('div', { class: 'contenedor' });
  pantalla('ordenes',
    titulo('Reparaciones', 'Bicicletas recibidas en el taller.',
      h('a', { class: 'boton principal', href: '#/nueva' }, icono('add_circle'), h('span', {}, 'Recibir una bicicleta'))),
    zona, h('div', {}, ficticio()));
  cargar(zona, () => api('GET', '/api/ordenes'), ({ ordenes }) => {
    if (!ordenes.length) {
      return h('div', { class: 'tarjeta vacio' }, icono('pedal_bike'), h('h2', {}, 'Todavía no hay órdenes'),
        h('p', { class: 'tenue' }, 'Registre la primera bicicleta con el botón «Recibir una bicicleta».'));
    }
    return h('ul', { class: 'lista' }, ordenes.map((o) => h('li', {},
      h('a', { class: 'orden', href: `#/orden/${o.folio}` },
        h('div', { class: 'fila' }, chip(o.folio, 'folio'), chip(o.estado, 'info')),
        h('strong', {}, o.cliente), h('span', { class: 'tenue' }, telefono(o.telefono)),
        h('span', {}, bici(o)), h('span', { class: 'tenue' }, o.trabajo)))));
  });
}

const TIPOS = ['Montaña', 'Ruta', 'Urbana', 'Híbrida', 'Infantil', 'BMX'];
const RODADAS = ['12', '16', '20', '24', '26', '27.5', '29', '700c'];
const COMO_LLEGA = ['Llanta ponchada', 'Rayones en cuadro', 'Sin accesorios', 'Deja luces', 'Deja candado', 'Muy sucia'];

function radio(nombre, valor, texto, marcado, alCambiar) {
  return h('label', {}, h('input', { type: 'radio', name: nombre, value: valor, checked: marcado, onchange: alCambiar }),
    h('span', {}, texto));
}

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
  pantalla('ordenes', h('div', { class: 'con-atras' },
    h('a', { class: 'boton atras', href: '#/', 'aria-label': 'Cancelar y volver a Reparaciones' }, icono('arrow_back')),
    titulo('Recibir una bicicleta', 'El sistema asigna el folio al guardar.')), form);
}

function verOrden(folio) {
  const zona = h('div', { class: 'contenido-interno' });
  pantalla('ordenes', h('div', {}, h('a', { class: 'boton', href: '#/' }, icono('arrow_back'), h('span', {}, 'Reparaciones'))), zona);
  cargar(zona, () => api('GET', `/api/ordenes/${folio}`), ({ orden: o }) => {
    const dato = (nombre, valor) => [h('dt', {}, nombre), h('dd', {}, valor)];
    return h('div', { class: 'tarjeta' },
      h('div', { class: 'fila' }, h('h1', {}, `Orden ${o.folio}`), chip(o.estado, 'info')),
      h('dl', {}, dato('Cliente', o.cliente), dato('Teléfono', telefono(o.telefono)), dato('Bicicleta', bici(o)),
        dato('Número de serie', o.numeroSerie || 'Sin número de serie'), dato('Cómo llega', o.comoLlega),
        dato('Trabajo solicitado', o.trabajo), dato('Registrada', fecha(o.creada))),
      h('h2', {}, 'Bitácora'),
      h('dl', {}, o.bitacora.map((e) => dato(fecha(e.instante), `${e.autor}: ${e.texto}`))),
      h('div', { class: 'acciones' }, h('a', { class: 'boton principal', href: '#/nueva' }, 'Recibir otra bicicleta')));
  });
}

/* ---------- usuarios (RF-019) ---------- */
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
    h('div', { class: 'fila' }, ficticio()));
  refrescar();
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
  if (ruta === '/') return yo.rol === 'MEC' ? verMecanico() : verOrdenes();
  if (ruta === '/nueva' && TALLER.includes(yo.rol)) return verNueva();
  if (orden && TALLER.includes(yo.rol)) return verOrden(orden[1]);
  if (ruta === '/usuarios' && yo.rol === 'PRO') return verUsuarios();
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
