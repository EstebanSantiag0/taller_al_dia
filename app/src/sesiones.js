// Sesiones del lado del servidor. PEN-005: se cierran tras 7 días sin uso.
import { createHash, randomBytes } from 'node:crypto';

export const DIAS_SIN_USO = 7;
const NOMBRE = 'sesion';
const resumen = (token) => createHash('sha256').update(token).digest('hex');

export function leerToken(peticion) {
  const par = (peticion.headers.cookie || '').split(';').map((c) => c.trim())
    .find((c) => c.startsWith(NOMBRE + '='));
  return par ? par.slice(NOMBRE.length + 1) : null;
}

export function cookie(token, { segura }) {
  const vida = token ? DIAS_SIN_USO * 24 * 60 * 60 : 0;
  return `${NOMBRE}=${token || ''}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${vida}${segura ? '; Secure' : ''}`;
}

export async function abrir(bd, usuarioId) {
  const token = randomBytes(32).toString('base64url');
  await bd.query('delete from taller.sesion where ultimo_uso <= now() - make_interval(days => $1)', [DIAS_SIN_USO]);
  await bd.query('insert into taller.sesion (token_hash, usuario_id) values ($1, $2)', [resumen(token), usuarioId]);
  return token;
}

/** Devuelve la persona de la sesión (y renueva el plazo), o null si venció o la cuenta está desactivada. */
export async function usuarioDe(bd, token) {
  if (!token) return null;
  const { rows } = await bd.query(
    `update taller.sesion s set ultimo_uso = now()
       from taller.usuario u
      where s.token_hash = $1 and u.id = s.usuario_id and u.activo
        and s.ultimo_uso > now() - make_interval(days => $2)
     returning u.id, u.usuario, u.nombre, u.rol`,
    [resumen(token), DIAS_SIN_USO]);
  return rows[0] || null;
}

export async function cerrar(bd, token) {
  if (token) await bd.query('delete from taller.sesion where token_hash = $1', [resumen(token)]);
}

export async function cerrarTodas(bd, usuarioId, excepto = null) {
  await bd.query('delete from taller.sesion where usuario_id = $1 and token_hash is distinct from $2',
    [usuarioId, excepto ? resumen(excepto) : null]);
}
