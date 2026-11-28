// RF-019 Gestionar usuarios y cuentas. PER-013: solo la cuenta del propietario (Supuesto).
import { cifrar, verificar } from './claves.js';
import { transaccion } from './bd.js';
import { ErrorApp, sinPermiso, datosInvalidos } from './errores.js';
import { registrar } from './auditoria.js';
import * as intentos from './intentos.js';
import * as sesiones from './sesiones.js';
import { revisor, objeto } from './validacion.js';

const INCORRECTOS = 'Usuario o contraseña incorrectos.';
const BLOQUEADO = `Demasiados intentos. Espere ${intentos.MINUTOS_DE_BLOQUEO} minutos o pida al propietario del taller que cambie su contraseña.`;
// Se compara contra este resumen cuando la cuenta no existe, para que tarde lo mismo.
const resumenFalso = cifrar('cuenta que no existe');

const publico = (u) => ({ id: u.id, usuario: u.usuario, nombre: u.nombre, rol: u.rol, activo: u.activo });

export async function iniciarSesion(bd, cuerpo, minutos) {
  const datos = objeto(cuerpo);
  const usuario = typeof datos.usuario === 'string' ? datos.usuario.trim().toLowerCase() : '';
  const contrasena = typeof datos.contrasena === 'string' ? datos.contrasena : '';
  const faltan = {};
  if (!usuario) faltan.usuario = 'Capture su usuario.';
  if (!contrasena) faltan.contrasena = 'Capture su contraseña.';
  if (Object.keys(faltan).length) throw datosInvalidos(faltan);

  const clave = usuario.slice(0, 31); // ningún nombre válido pasa de 30
  const van = await intentos.contar(bd, clave);
  const { rows } = await bd.query('select * from taller.usuario where usuario = $1', [usuario]);
  const u = rows[0];
  if (van > intentos.INTENTOS_MAXIMOS) {
    await registrar(bd, u?.id, 'inicio_bloqueado', clave);
    throw new ErrorApp(429, 'ERR-001', BLOQUEADO);
  }
  const coincide = contrasena.length <= 200 && await verificar(contrasena, u ? u.hash : await resumenFalso);
  if (!u || !coincide) {
    await registrar(bd, u?.id, 'inicio_fallido', clave);
    if (van === intentos.INTENTOS_MAXIMOS) throw new ErrorApp(429, 'ERR-001', BLOQUEADO);
    throw new ErrorApp(401, 'ERR-001', INCORRECTOS);
  }
  await intentos.olvidar(bd, clave);
  // El aviso de cuenta desactivada solo se muestra a quien conoce la contraseña.
  if (!u.activo) {
    await registrar(bd, u.id, 'inicio_cuenta_desactivada');
    throw new ErrorApp(403, 'ERR-001', 'Esta cuenta no puede iniciar sesión. Consulte al propietario del taller.');
  }
  return { usuario: publico(u), token: await sesiones.abrir(bd, u.id, minutos) };
}

export async function listar(bd) {
  const { rows } = await bd.query(
    `select id, usuario, nombre, rol, activo from taller.usuario
      order by activo desc, case rol when 'PRO' then 1 when 'REC' then 2 else 3 end, nombre, id`);
  return rows;
}

export async function crear(bd, actor, cuerpo) {
  const datos = objeto(cuerpo);
  const v = revisor();
  const nombre = v.texto(datos.nombre, 'nombre', 'el nombre', { max: 100 });
  const usuario = v.usuario(datos.usuario);
  const rol = v.rol(datos.rol);
  const contrasena = v.contrasena(datos.contrasena);
  v.terminar();
  const hash = await cifrar(contrasena);
  try {
    return await transaccion(bd, async (tx) => {
      const { rows } = await tx.query(
        `insert into taller.usuario (usuario, nombre, rol, hash) values ($1, $2, $3, $4)
         returning id, usuario, nombre, rol, activo`, [usuario, nombre, rol, hash]);
      await registrar(tx, actor.id, 'usuario_creado', `${rows[0].usuario} (${rol})`);
      return rows[0];
    });
  } catch (e) {
    if (e.code === '23505') throw datosInvalidos({ usuario: 'Ese nombre de usuario ya existe.' });
    throw e;
  }
}

/** Bloquea la cuenta del actor y la afectada, y confirma que el actor siga activo. */
async function bloquear(tx, actor, id) {
  const { rows } = await tx.query(
    'select id, usuario, nombre, rol, activo from taller.usuario where id = any($1) order by id for update',
    [[actor.id, id]]);
  if (!rows.find((u) => u.id === actor.id)?.activo) throw sinPermiso();
  const destino = rows.find((u) => u.id === id);
  if (!destino) throw new ErrorApp(404, 'ERR-001', 'Acceso no autorizado');
  return destino;
}

/** Desactiva (RF-019) o vuelve a activar (cambio aprobado el 26 nov 2026) una cuenta. */
export async function cambiarActivo(bd, actor, id, activo) {
  // Supuesto: nadie desactiva su propia cuenta; así siempre queda un propietario activo.
  if (!activo && id === actor.id) {
    throw new ErrorApp(409, 'PROPIA_CUENTA', 'No puede desactivar su propia cuenta.');
  }
  return transaccion(bd, async (tx) => {
    const destino = await bloquear(tx, actor, id);
    await tx.query('update taller.usuario set activo = $2 where id = $1', [id, activo]);
    if (!activo) await sesiones.cerrarTodas(tx, id);
    else await intentos.olvidar(tx, destino.usuario);
    await registrar(tx, actor.id, activo ? 'usuario_activado' : 'usuario_desactivado', destino.usuario);
    return { ...destino, activo };
  });
}

/** El propietario restablece una contraseña olvidada (decisión del 26 nov 2026, PEN-005). */
export async function restablecer(bd, actor, id, cuerpo, tokenActual) {
  const v = revisor();
  const contrasena = v.contrasena(objeto(cuerpo).contrasena);
  v.terminar();
  const hash = await cifrar(contrasena);
  return transaccion(bd, async (tx) => {
    const destino = await bloquear(tx, actor, id);
    await tx.query('update taller.usuario set hash = $2 where id = $1', [id, hash]);
    await sesiones.cerrarTodas(tx, id, id === actor.id ? tokenActual : null);
    await intentos.olvidar(tx, destino.usuario);
    await registrar(tx, actor.id, 'contrasena_restablecida', destino.usuario);
    return destino;
  });
}
