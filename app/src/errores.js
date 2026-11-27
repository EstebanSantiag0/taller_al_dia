// Errores del SRS v0.2 (3.7.3).
export class ErrorApp extends Error {
  constructor(estado, codigo, mensaje, extra = {}) {
    super(mensaje);
    this.estado = estado;
    this.codigo = codigo;
    this.extra = extra;
  }
}

export const sinSesion = () => new ErrorApp(401, 'ERR-001', 'Inicie sesión');
/** No dice si el registro existe. */
export const sinPermiso = () => new ErrorApp(403, 'ERR-001', 'Acceso no autorizado');
export const datosInvalidos = (campos) => new ErrorApp(400, 'ERR-002', 'Revise los campos indicados.', { campos });
