import { HttpErrorResponse } from '@angular/common/http';

/**
 * Convierte la respuesta de error del backend en un texto comprensible para el usuario.
 * Business responde {error: '...'} o {errors: {campo: '...'}}.
 */
export function mensajeError(error: unknown, porDefecto = 'Ocurrió un error inesperado.'): string {
  if (!(error instanceof HttpErrorResponse)) {
    return porDefecto;
  }
  if (error.status === 0) {
    return 'No se pudo conectar con el servidor.';
  }
  const cuerpo = error.error;
  if (cuerpo && typeof cuerpo === 'object') {
    if (typeof cuerpo.error === 'string') {
      return cuerpo.error;
    }
    if (cuerpo.errors && typeof cuerpo.errors === 'object') {
      return Object.values(cuerpo.errors as Record<string, string>).join(' ');
    }
  }
  if (error.status === 403) {
    return 'No tiene permiso para realizar esta operación.';
  }
  if (error.status === 404) {
    return 'El registro no existe.';
  }
  return porDefecto;
}

/** Fecha y hora local en formato Y-m-d H:i:s (RN-08). */
export function aFechaHora(fecha: string, hora: string): string {
  return `${fecha} ${hora.length === 5 ? hora + ':00' : hora}`;
}
