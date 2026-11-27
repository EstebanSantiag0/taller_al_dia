/** Anota quién, cuándo y qué. Nunca se guardan contraseñas ni identificadores de sesión. */
export async function registrar(bd, usuarioId, accion, detalle = '') {
  await bd.query('insert into taller.auditoria (usuario_id, accion, detalle) values ($1, $2, $3)',
    [usuarioId ?? null, accion, String(detalle).slice(0, 200)]);
}
