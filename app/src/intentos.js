// Límite de intentos de inicio de sesión: 3 intentos (decisión del líder, 26 nov 2026; confirmado en M15-3).
export const INTENTOS_MAXIMOS = 3;
export const MINUTOS_DE_BLOQUEO = 15; // confirmado por Óscar (M15-3, 27 nov 2026)

/**
 * Cuenta el intento antes de revisar la contraseña, así muchas solicitudes simultáneas no obtienen
 * más de tres. Devuelve cuántos van; con más del máximo ya no se revisa la contraseña.
 */
export async function contar(bd, usuario) {
  const { rows } = await bd.query(
    `insert into taller.intento as i (usuario, fallidos) values ($1, 1)
     on conflict (usuario) do update set
       fallidos = case when i.bloqueado_hasta <= now() then 1 else least(i.fallidos + 1, $2::int + 1) end,
       bloqueado_hasta = case
         when i.bloqueado_hasta <= now() then null
         when i.bloqueado_hasta is not null then i.bloqueado_hasta
         when i.fallidos + 1 >= $2::int then now() + make_interval(mins => $3::int)
       end
     returning fallidos`,
    [usuario, INTENTOS_MAXIMOS, MINUTOS_DE_BLOQUEO]);
  return rows[0].fallidos;
}

/** Una entrada correcta, un cambio de contraseña o una reactivación empiezan la cuenta de nuevo. */
export async function olvidar(bd, usuario) {
  await bd.query('delete from taller.intento where usuario = $1 or bloqueado_hasta <= now()', [usuario]);
}
