import { readFileSync } from 'node:fs';
import pg from 'pg';

pg.types.setTypeParser(20, Number); // bigint: los identificadores de este sistema caben en un número
// numeric: importes de hasta 99 999 999.99; las sumas se hacen en PostgreSQL y en el servicio se comparan en centavos.
pg.types.setTypeParser(1700, Number);

// Certificado raíz público de Supabase (no es un secreto; es el mismo para todos los proyectos).
const RAIZ_SUPABASE = new URL('../certs/supabase-ca.crt', import.meta.url);

/** Conexión a PostgreSQL. Fuera de la computadora local se exige TLS con certificado verificado. */
export function crearPool(env = process.env) {
  if (!env.DATABASE_URL) throw new Error('Falta DATABASE_URL (vea .env.example).');
  let url;
  try {
    url = new URL(env.DATABASE_URL);
  } catch {
    // El error original incluye la cadena completa, con la contraseña: no se propaga.
    throw new Error('DATABASE_URL no es una dirección válida (revise símbolos en la contraseña).');
  }
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  url.searchParams.delete('sslmode'); // la configuración de TLS se decide aquí
  let ssl = false;
  if (!local) {
    ssl = { rejectUnauthorized: true };
    if (env.DATABASE_CA_FILE) ssl.ca = readFileSync(env.DATABASE_CA_FILE, 'utf8');
    else if (/\.supabase\.(com|co)$/.test(url.hostname)) ssl.ca = readFileSync(RAIZ_SUPABASE, 'utf8');
  }
  const pool = new pg.Pool({ connectionString: url.toString(), ssl, max: 5, connectionTimeoutMillis: 10_000 });
  pool.on('error', (e) => console.error('Conexión a la base de datos perdida:', e.code || e.message));
  return pool;
}

/** Ejecuta `fn` dentro de una transacción; si algo falla no queda nada a medias. */
export async function transaccion(pool, fn) {
  const cliente = await pool.connect();
  try {
    await cliente.query('begin');
    const resultado = await fn(cliente);
    await cliente.query('commit');
    return resultado;
  } catch (e) {
    await cliente.query('rollback').catch(() => {});
    throw e;
  } finally {
    cliente.release();
  }
}
