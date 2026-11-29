import { inject, Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { CambioPassword } from '../models/password-model';
import { environment } from '../../../environments/environment';

// Fuera de /auth: esas rutas no pasan por la validación JWT en Business
const API_URL = environment.servidor + '/usuarios';

@Injectable({ providedIn: 'root' })
export class UsuarioService {
  private readonly http = inject(HttpClient);

  /** Cambia la contraseña del usuario autenticado (Business lo toma del token). */
  cambiarPassword(datos: CambioPassword) {
    return this.http.patch<{ message: string }>(`${API_URL}/password`, datos);
  }

  /** Admin: asigna una contraseña temporal al usuario indicado. */
  resetearPassword(usuarioId: number, password: string) {
    return this.http.patch<{ message: string }>(`${API_URL}/reset-password/${usuarioId}`, { password });
  }
}
