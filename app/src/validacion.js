// Validación en el servicio (DAT-001, DAT-002, DAT-003 y DAT-011). La interfaz no sustituye esto.
import { datosInvalidos } from './errores.js';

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
    terminar() {
      if (Object.keys(campos).length) throw datosInvalidos(campos);
    },
  };
}

/** Identificador entero positivo; cualquier otra cosa no es un identificador. */
export const esId = (v) => Number.isSafeInteger(v) && v > 0;
export const objeto = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
