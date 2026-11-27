// Crea (o completa) las tablas. Se puede ejecutar varias veces: npm run preparar-bd
import { readFileSync, readdirSync } from 'node:fs';
import { crearPool, transaccion } from '../src/bd.js';

const carpeta = new URL('../sql/', import.meta.url);
const pool = crearPool();
try {
  for (const nombre of readdirSync(carpeta).filter((n) => n.endsWith('.sql')).sort()) {
    await transaccion(pool, (tx) => tx.query(readFileSync(new URL(nombre, carpeta), 'utf8')));
    console.log(`Aplicado: ${nombre}`);
  }
} catch (e) {
  console.error(`No se pudo preparar la base: ${e.code || ''} ${e.message}`);
  process.exitCode = 1;
} finally {
  await pool.end();
}
