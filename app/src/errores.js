// Errores del SRS v0.3 (3.7.3).
export class ErrorApp extends Error {
  constructor(estado, codigo, mensaje, extra = {}) {
    super(mensaje);
    this.estado = estado;
    this.codigo = codigo;
    this.extra = extra;
  }
}

const pesos = (centavos) => `$${(centavos / 100).toFixed(2)}`;

export const sinSesion = () => new ErrorApp(401, 'ERR-001', 'Inicie sesión');
/** No dice si el registro existe. */
export const sinPermiso = () => new ErrorApp(403, 'ERR-001', 'Acceso no autorizado');
/** Un registro ajeno responde igual que uno inexistente (PER-006). */
export const noEncontrado = () => new ErrorApp(404, 'ERR-001', 'Acceso no autorizado');
export const datosInvalidos = (campos) => new ErrorApp(400, 'ERR-002', 'Revise los campos indicados.', { campos });
export const sinExistencia = (faltantes, extra = {}) => new ErrorApp(409, 'ERR-003',
  `No hay existencia suficiente: ${faltantes.map((f) => `${f.descripcion} (hay ${f.existencia}, se necesitan ${f.necesaria})`).join('; ')}.`,
  { faltantes, ...extra });
export const saldoPendiente = (centavos) => new ErrorApp(409, 'ERR-004',
  `Solo se entrega con saldo en cero. Saldo restante: ${pesos(centavos)}.`, { saldo: centavos / 100 });
export const noSeBorra = () => new ErrorApp(409, 'ERR-006',
  'Este registro no puede borrarse; puede cancelar la orden con un motivo.');
export const repetida = (resultado = {}) => new ErrorApp(409, 'ERR-007', 'Esta operación ya se registró.', { resultado });
export const estadoCambiado = (estado) => new ErrorApp(409, 'ERR-008',
  'La orden cambió de estado; actualice la vista.', estado ? { estado } : {});
export const porAutorizar = () => new ErrorApp(409, 'ERR-009',
  'El presupuesto tiene precios por autorizar por Óscar.');
