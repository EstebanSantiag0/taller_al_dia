// Validación en el servicio (DAT-001, DAT-002, DAT-003 y DAT-011). La interfaz no sustituye esto.
import { datosInvalidos } from './errores.js';
import { aCentavos } from './dinero.js';

export const ROLES = ['REC', 'MEC', 'PRO'];
export const CONTRASENA_MIN = 8; // Supuesto del equipo: el SRS no fija longitud
export const CONTRASENA_MAX = 200;

const largo = (s) => [...s].length; // las longitudes se cuentan en caracteres

/** Junta los errores de todos los campos para poder marcarlos a la vez (ERR-002). */
export function revisor() {
  const campos = {};
  return {
    campos,
    texto(valor, campo, etiqueta, { min = 1, max, opcional = false }) {
      const s = typeof valor === 'string' ? valor.normalize('NFC').trim() : '';
      if (!s) {
        if (!opcional) campos[campo] = `Capture ${etiqueta}.`;
        return null;
      }
      if (s.includes('\u0000')) campos[campo] = 'Contiene caracteres no permitidos.';
      else if (largo(s) < min) campos[campo] = `Use al menos ${min} caracteres.`;
      else if (largo(s) > max) campos[campo] = `Use como máximo ${max} caracteres.`;
      return s;
    },
    telefono(valor, campo = 'telefono') {
      const crudo = typeof valor === 'string' ? valor.trim() : '';
      if (!crudo) { campos[campo] = 'Capture el teléfono (10 dígitos).'; return null; }
      const digitos = crudo.replace(/[\s-]/g, '');
      if (!/^[0-9]{10}$/.test(digitos)) { campos[campo] = 'El teléfono debe tener 10 dígitos.'; return null; }
      return digitos;
    },
    usuario(valor, campo = 'usuario') {
      const s = typeof valor === 'string' ? valor.trim().toLowerCase() : '';
      if (!s) campos[campo] = 'Capture el nombre de usuario.';
      else if (!/^[a-z0-9._-]{3,30}$/.test(s)) {
        campos[campo] = 'Use de 3 a 30 letras sin acentos, números, punto, guion o guion bajo.';
      }
      return s;
    },
    contrasena(valor, campo = 'contrasena') {
      const s = typeof valor === 'string' ? valor : '';
      if (!s) campos[campo] = 'Capture la contraseña.';
      else if (largo(s) < CONTRASENA_MIN) campos[campo] = `Use al menos ${CONTRASENA_MIN} caracteres.`;
      else if (largo(s) > CONTRASENA_MAX) campos[campo] = `Use como máximo ${CONTRASENA_MAX} caracteres.`;
      return s;
    },
    rol(valor, campo = 'rol') {
      if (!ROLES.includes(valor)) campos[campo] = 'Elija un rol.';
      return valor;
    },
    /** Cantidad entera (también acepta el texto «12»). */
    entero(valor, campo, etiqueta, { min = 0, max = 100_000, opcional = false } = {}) {
      const vacio = valor === undefined || valor === null || (typeof valor === 'string' && !valor.trim());
      if (vacio) {
        if (!opcional) campos[campo] = `Capture ${etiqueta}.`;
        return null;
      }
      const n = typeof valor === 'string' && /^\s*-?\d{1,7}\s*$/.test(valor) ? Number(valor) : valor;
      if (!Number.isSafeInteger(n)) campos[campo] = 'Use un número entero.';
      else if (n < min) campos[campo] = `Use un número de al menos ${min}.`;
      else if (n > max) campos[campo] = `Use un número de como máximo ${max}.`;
      else return n;
      return null;
    },
    /** Importe en pesos con hasta dos decimales; devuelve centavos. */
    importe(valor, campo, etiqueta, { minimo = 0 } = {}) {
      const vacio = valor === undefined || valor === null || (typeof valor === 'string' && !valor.trim());
      if (vacio) { campos[campo] = `Capture ${etiqueta}.`; return null; }
      const c = aCentavos(valor);
      if (c === null) campos[campo] = 'Use un importe en pesos con hasta dos decimales, por ejemplo 150 o 150.50.';
      else if (c < minimo) campos[campo] = minimo === 1 ? 'Debe ser mayor que cero.' : `Debe ser de al menos ${minimo / 100}.`;
      else return c;
      return null;
    },
    opcion(valor, campo, opciones, mensaje) {
      if (!opciones.includes(valor)) { campos[campo] = mensaje; return null; }
      return valor;
    },
    terminar() {
      if (Object.keys(campos).length) throw datosInvalidos(campos);
    },
  };
}

/** Identificador entero positivo; cualquier otra cosa no es un identificador. */
export const esId = (v) => Number.isSafeInteger(v) && v > 0;
export const objeto = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
export const lista = (v) => (Array.isArray(v) ? v : []);
