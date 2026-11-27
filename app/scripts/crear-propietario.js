// Crea la primera cuenta del propietario, o restablece su contraseña si la olvidó.
//   npm run propietario
// Pregunta los datos en la terminal; la contraseña no se muestra ni se guarda en ningún archivo.
import { createInterface } from 'node:readline/promises';
import { Writable } from 'node:stream';
import { crearPool, transaccion } from '../src/bd.js';
import { cifrar } from '../src/claves.js';
import { registrar } from '../src/auditoria.js';
import * as intentos from '../src/intentos.js';
import { revisor } from '../src/validacion.js';

let oculto = false;
const salida = new Writable({
  write(parte, _codificacion, listo) {
    if (!oculto) process.stdout.write(parte);
    listo();
  },
});

/** Repite la pregunta hasta que la respuesta sirva. */
async function preguntar(consola, pregunta, validar, { secreto = false } = {}) {
  for (;;) {
    let respuesta;
    if (secreto) {
      process.stdout.write(pregunta);
      oculto = true;
      respuesta = await consola.question('');
      oculto = false;
      process.stdout.write('\n');
    } else {
      respuesta = await consola.question(pregunta);
    }
    const v = revisor();
    const valor = validar(v, respuesta);
    const [error] = Object.values(v.campos);
    if (!error) return valor;
    console.log(`  ${error} Intente de nuevo.`);
  }
}

async function buscar(bd, usuario) {
  const { rows } = await bd.query('select id, rol from taller.usuario where usuario = $1', [usuario]);
  return rows[0];
}

async function pedirDatos(bd) {
  const { PROPIETARIO_USUARIO, PROPIETARIO_NOMBRE, PROPIETARIO_CONTRASENA } = process.env;
  if (!process.stdin.isTTY || PROPIETARIO_CONTRASENA) {
    return { usuario: PROPIETARIO_USUARIO, nombre: PROPIETARIO_NOMBRE, contrasena: PROPIETARIO_CONTRASENA };
  }
  const consola = createInterface({ input: process.stdin, output: salida, terminal: true });
  try {
    let usuario, actual;
    for (;;) {
      usuario = await preguntar(consola,
        'Usuario del propietario (sin acentos ni espacios, ej. oscar): ', (v, r) => v.usuario(r));
      actual = await buscar(bd, usuario);
      if (!actual || actual.rol === 'PRO') break;
      console.log('  Ese usuario existe y no es propietario. Intente de nuevo.');
    }
    let nombre;
    if (actual) console.log('Esa cuenta ya existe: se cambiará su contraseña.');
    else nombre = await preguntar(consola, 'Nombre completo: ', (v, r) => v.texto(r, 'nombre', 'el nombre', { max: 100 }));
    for (;;) {
      const contrasena = await preguntar(consola, 'Contraseña (8 caracteres o más, no se muestra): ',
        (v, r) => v.contrasena(r), { secreto: true });
      const repetida = await preguntar(consola, 'Repita la contraseña: ', (_v, r) => r, { secreto: true });
      if (contrasena === repetida) return { usuario, nombre, contrasena };
      console.log('  Las contraseñas no coinciden. Intente de nuevo.');
    }
  } finally {
    consola.close();
  }
}

const pool = crearPool();
try {
  const datos = await pedirDatos(pool);
  const v = revisor();
  const usuario = v.usuario(datos.usuario);
  const nombre = (await buscar(pool, usuario))
    ? null : v.texto(datos.nombre, 'nombre', 'el nombre', { max: 100 });
  const contrasena = v.contrasena(datos.contrasena);
  if (Object.keys(v.campos).length) throw new Error(Object.values(v.campos).join(' '));
  const hash = await cifrar(contrasena);

  await transaccion(pool, async (tx) => {
    const { rows: [actual] } = await tx.query('select id, rol from taller.usuario where usuario = $1', [usuario]);
    if (actual && actual.rol !== 'PRO') throw new Error('Ese usuario existe y no es propietario.');
    if (actual) {
      await tx.query('update taller.usuario set hash = $2, activo = true where id = $1', [actual.id, hash]);
      await tx.query('delete from taller.sesion where usuario_id = $1', [actual.id]);
      await intentos.olvidar(tx, usuario);
      await registrar(tx, actual.id, 'contrasena_restablecida', 'desde la terminal');
      console.log(`Contraseña restablecida para «${usuario}».`);
    } else {
      const { rows: [nuevo] } = await tx.query(
        "insert into taller.usuario (usuario, nombre, rol, hash) values ($1, $2, 'PRO', $3) returning id",
        [usuario, nombre, hash]);
      await intentos.olvidar(tx, usuario); // intentos hechos antes de que existiera la cuenta
      await registrar(tx, nuevo.id, 'usuario_creado', `${usuario} (PRO) desde la terminal`);
      console.log(`Cuenta de propietario «${usuario}» creada. Ya puede iniciar sesión.`);
    }
  });
} catch (e) {
  console.error(`${e.message}\nNo se cambió nada. Vuelva a ejecutar: npm run propietario`);
  process.exitCode = 1;
} finally {
  await pool.end();
}
