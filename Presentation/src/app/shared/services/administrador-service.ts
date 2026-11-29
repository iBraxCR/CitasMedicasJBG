import { inject, Injectable, signal } from '@angular/core';
import { HttpClient, httpResource } from '@angular/common/http';
import {
  AdministradorCreateInput,
  AdministradorModel,
  AdministradorUpdateInput,
} from '../models/administrador-model';
import { RespuestaItem, RespuestaLista } from '../models/respuestas';
import { environment } from '../../../environments/environment';

type ParametrosAdministrador = Record<string, string | number | boolean>;
const _SERVIDOR = environment.servidor;

@Injectable({ providedIn: 'root' })
export class AdministradorService {
  private readonly parametros = signal<ParametrosAdministrador | null>(null);
  private readonly administradorId = signal<number | null>(null);
  private readonly pagina = signal({ offset: 0, limit: 5 });
  private readonly http = inject(HttpClient);

  readonly administradores = httpResource<RespuestaLista<AdministradorModel>>(() => {
    const parametros = this.parametros();
    const { offset, limit } = this.pagina();
    if (parametros === null) {
      return undefined;
    }
    return {
      url: `${_SERVIDOR}/administradores/filter/${offset}/${limit}`,
      params: parametros,
    };
  });

  readonly administradorPorId = httpResource<RespuestaItem<AdministradorModel>>(() => {
    const id = this.administradorId();
    return id === null ? undefined : `${_SERVIDOR}/administradores/${id}`;
  });

  filtrar(parametros: ParametrosAdministrador): void {
    this.pagina.update((p) => ({ ...p, offset: 0 }));
    this.parametros.set({ ...parametros });
  }

  paginar(offset: number, limit: number): void {
    this.pagina.set({ offset, limit });
  }

  buscarPorId(id: number): void {
    this.administradorId.set(id);
  }

  guardar(datos: AdministradorCreateInput | AdministradorUpdateInput, id?: number) {
    if (id !== undefined) {
      return this.http.put<RespuestaItem<AdministradorModel>>(`${_SERVIDOR}/administradores/${id}`, datos);
    }
    return this.http.post<RespuestaItem<AdministradorModel>>(`${_SERVIDOR}/administradores`, datos);
  }

  eliminar(id: number) {
    return this.http.delete<{ message: string }>(`${_SERVIDOR}/administradores/${id}`);
  }
}
