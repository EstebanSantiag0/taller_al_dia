// Claves de operación (SUP-010, RF-020, ERR-007). La interfaz genera la clave antes de enviar y la reutiliza al
// reintentar; el servicio aplica cada clave una sola vez y guarda su resultado para «Comprobar».
import { datosInvalidos, repetida } from './errores.js';

export function validarClave(valor) {
  if (typeof valor !== 'string' || !/^[A-Za-z0-9_-]{8,64}$/.test(valor)) {
    throw datosInvalidos({ clave: 'Falta la clave de operación; actualice la página e intente de nuevo.' });
  }
  return valor;
}

/**
 * Reserva la clave dentro de la transacción. Si ya se aplicó, responde ERR-007 con el resultado original.
 * Si la transacción se revierte (dato inválido, estado cambiado), la clave queda libre para reintentar.
 */
export async function reservar(tx, clave, tipo, actor) {
  const { rowCount } = await tx.query(
    'insert into taller.operacion (clave, tipo, usuario_id) values ($1, $2, $3) on conflict (clave) do nothing',
    [clave, tipo, actor.id]);
  if (rowCount) return;
  const { rows } = await tx.query('select usuario_id, resultado from taller.operacion where clave = $1', [clave]);
  throw repetida(rows[0]?.usuario_id === actor.id ? rows[0].resultado : {});
}

export async function guardarResultado(tx, clave, resultado) {
  await tx.query('update taller.operacion set resultado = $2 where clave = $1', [clave, JSON.stringify(resultado)]);
}

/** «Comprobar»: dice si la operación se guardó, sin repetirla. Solo la persona que la envió la consulta. */
export async function consultar(bd, actor, clave) {
  validarClave(clave);
  const { rows } = await bd.query(
    'select tipo, instante, resultado from taller.operacion where clave = $1 and usuario_id = $2', [clave, actor.id]);
  if (!rows[0]) return { estado: 'no guardado' };
  return { estado: 'guardado', ...rows[0] };
}
