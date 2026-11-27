// Contraseñas con scrypt (CAL-004). Parámetros: configuración mínima de OWASP con 16 MiB.
import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const derivar = promisify(scrypt);
const N = 16384, r = 8, p = 5, LARGO = 32;
const opciones = { N, r, p, maxmem: 64 * 1024 * 1024 };

export async function cifrar(contrasena) {
  const sal = randomBytes(16);
  const clave = await derivar(contrasena.normalize('NFC'), sal, LARGO, opciones);
  return ['scrypt', N, r, p, sal.toString('base64'), clave.toString('base64')].join('$');
}

export async function verificar(contrasena, guardado) {
  const [tipo, n, br, bp, sal, clave] = guardado.split('$');
  if (tipo !== 'scrypt') return false;
  const esperada = Buffer.from(clave, 'base64');
  const obtenida = await derivar(contrasena.normalize('NFC'), Buffer.from(sal, 'base64'), esperada.length,
    { N: Number(n), r: Number(br), p: Number(bp), maxmem: opciones.maxmem });
  return timingSafeEqual(obtenida, esperada);
}
