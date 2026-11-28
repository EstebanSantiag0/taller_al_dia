// Sesiones del lado del servidor. PEN-005, cerrado con M15-4 (Óscar, 27 nov 2026): la sesión se cierra tras
// 15 minutos sin actividad en una computadora (la de recepción se usa por turnos) y tras 7 días en un celular Android.
import { createHash, randomBytes } from 'node:crypto';

export const MINUTOS_COMPUTADORA = 15;
export const MINUTOS_CELULAR = 7 * 24 * 60;
const NOMBRE = 'sesion';
const resumen = (token) => createHash('sha256').update(token).digest('hex');

/**
 * Celular Android: su navegador se anuncia con «Android» y «Mobile». Todo lo demás (la computadora de recepción,
 * una tableta, un celular en modo «sitio de escritorio») cuenta como computadora y recibe el plazo corto.
 */
export function minutosPara(peticion) {
  const agente = peticion.headers['user-agent'] || '';
  return /\bAndroid\b/.test(agente) && /\bMobile\b/.test(agente) ? MINUTOS_CELULAR : MINUTOS_COMPUTADORA;
}

export function leerToken(peticion) {
  const par = (peticion.headers.cookie || '').split(';').map((c) => c.trim())
    .find((c) => c.startsWith(NOMBRE + '='));
  return par ? par.slice(NOMBRE.length + 1) : null;
}

export function cookie(token, { segura, minutos = 0 }) {
  const vida = token ? minutos * 60 : 0;
  return `${NOMBRE}=${token || ''}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${vida}${segura ? '; Secure' : ''}`;
}

/** El plazo se fija al iniciar sesión: cambiar después el navegador no lo alarga. */
export async function abrir(bd, usuarioId, minutos) {
  const token = randomBytes(32).toString('base64url');
  await bd.query('delete from taller.sesion where ultimo_uso <= now() - make_interval(mins => minutos_sin_uso)');
  await bd.query('insert into taller.sesion (token_hash, usuario_id, minutos_sin_uso) values ($1, $2, $3)',
    [resumen(token), usuarioId, minutos]);
  return token;
}

/**
 * Devuelve la persona de la sesión y los minutos de su plazo (y lo renueva),
 * o null si venció o la cuenta está desactivada.
 */
export async function usuarioDe(bd, token) {
  if (!token) return null;
  const { rows } = await bd.query(
    `update taller.sesion s set ultimo_uso = now()
       from taller.usuario u
      where s.token_hash = $1 and u.id = s.usuario_id and u.activo
        and s.ultimo_uso > now() - make_interval(mins => s.minutos_sin_uso)
     returning u.id, u.usuario, u.nombre, u.rol, s.minutos_sin_uso`,
    [resumen(token)]);
  if (!rows[0]) return null;
  const { minutos_sin_uso: minutos, ...usuario } = rows[0];
  return { usuario, minutos };
}

export async function cerrar(bd, token) {
  if (token) await bd.query('delete from taller.sesion where token_hash = $1', [resumen(token)]);
}

export async function cerrarTodas(bd, usuarioId, excepto = null) {
  await bd.query('delete from taller.sesion where usuario_id = $1 and token_hash is distinct from $2',
    [usuarioId, excepto ? resumen(excepto) : null]);
}
