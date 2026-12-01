// Importes en MXN con dos decimales (SUP-003). Se validan y comparan en centavos enteros.
const LIMITE = 99_999_999_99; // numeric(10, 2)

/** Convierte lo capturado («150», «150.5», «1,250.00») a centavos, o null si no es un importe válido. */
export function aCentavos(valor) {
  let texto;
  if (typeof valor === 'number' && Number.isFinite(valor) && valor >= 0) texto = valor.toFixed(2);
  else if (typeof valor === 'string') texto = valor.trim().replace(/[\s,$]/g, '');
  else return null;
  const m = /^(\d{1,8})(?:\.(\d{1,2}))?$/.exec(texto);
  if (!m) return null;
  const centavos = Number(m[1]) * 100 + Number((m[2] || '0').padEnd(2, '0'));
  return centavos <= LIMITE ? centavos : null;
}

/** Centavos a texto para PostgreSQL («123.45»). */
export const aTexto = (centavos) => `${Math.trunc(centavos / 100)}.${String(centavos % 100).padStart(2, '0')}`;

/** Importe que llega de PostgreSQL (numeric, como texto) a centavos, sin errores de redondeo. */
export const deBase = (numero) => Math.round(Number(numero) * 100);
