// Controles locales sin base de datos ni credenciales almacenadas.
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import test from 'node:test';
import { cifrar, verificar } from '../../../app/src/claves.js';
import { cookie } from '../../../app/src/sesiones.js';
import { revisor } from '../../../app/src/validacion.js';

test('scrypt usa sales independientes y distingue contraseñas', async () => {
  const secreto = randomBytes(24).toString('base64url');
  const primera = await cifrar(secreto);
  const segunda = await cifrar(secreto);
  assert.notEqual(primera.split('$')[4], segunda.split('$')[4]);
  assert.equal(await verificar(secreto, primera), true);
  assert.equal(await verificar(randomBytes(24).toString('base64url'), primera), false);
});

test('cookie de producción y vencimiento al cerrar sesión', () => {
  const atributos = cookie('ficticio', { segura: true, minutos: 15 }).split('; ');
  for (const esperado of ['HttpOnly', 'SameSite=Strict', 'Secure', 'Path=/', 'Max-Age=900']) {
    assert.ok(atributos.includes(esperado));
  }
  assert.ok(cookie(null, { segura: true }).split('; ').includes('Max-Age=0'));
});

test('validación rechaza un rol ajeno al catálogo y un teléfono incompleto', () => {
  const v = revisor();
  v.rol('OTRO');
  v.telefono('1234');
  assert.deepEqual(Object.keys(v.campos).sort(), ['rol', 'telefono']);
  assert.throws(() => v.terminar());
});
