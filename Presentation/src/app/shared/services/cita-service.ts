import { Observable } from 'rxjs';
import { inject, Injectable, signal } from '@angular/core';
import { HttpClient, httpResource } from '@angular/common/http';
import { CitaInput, CitaModel, EstadoCita, FiltroCita } from '../models/cita-model';
import { RespuestaItem, RespuestaLista } from '../models/respuestas';
import { environment } from '../../../environments/environment';

const _SERVIDOR = environment.servidor;

@Injectable({ providedIn: 'root' })
export class CitaService {
  private readonly http = inject(HttpClient);
  private readonly filtro = signal<FiltroCita | null>(null);
  private readonly pagina = signal({ offset: 0, limit: 5 });
  // objeto nuevo en cada consulta: obliga a pedir de cero (no quedan citas del usuario anterior)
  private readonly cargarMisCitas = signal<object | null>(null);

  /** Admin: listado paginado y filtrado de todas las citas. */
  readonly citas = httpResource<RespuestaLista<CitaModel>>(() => {
    const filtro = this.filtro();
    const { offset, limit } = this.pagina();
    if (filtro === null) {
      return undefined;
    }
    // solo se envían los filtros con valor
    const params = Object.fromEntries(Object.entries(filtro).filter(([, valor]) => valor !== ''));
    return { url: `${_SERVIDOR}/citas/filter/${offset}/${limit}`, params };
  });

  /** Médico y Paciente: citas del usuario del token. */
  readonly misCitas = httpResource<{ data: CitaModel[] }>(() =>
    this.cargarMisCitas() ? { url: `${_SERVIDOR}/citas/mis-citas` } : undefined,
  );

  filtrar(filtro: FiltroCita): void {
    this.pagina.update((p) => ({ ...p, offset: 0 }));
    this.cargarMisCitas.set(null);
    this.filtro.set({ ...filtro });
  }

  paginar(offset: number, limit: number): void {
    this.pagina.set({ offset, limit });
  }

  consultarMisCitas(): void {
    this.filtro.set(null);
    this.cargarMisCitas.set({});
  }

  /** Vuelve a pedir el listado activo: la tabla se actualiza sin recargar la página. */
  recargar(): void {
    if (this.filtro() !== null) {
      this.citas.reload();
    }
    if (this.cargarMisCitas()) {
      this.misCitas.reload();
    }
  }

  guardar(datos: CitaInput, id?: number): Observable<unknown> {
    if (id !== undefined) {
      return this.http.put<RespuestaItem<CitaModel>>(`${_SERVIDOR}/citas/${id}`, datos);
    }
    return this.http.post<{ message: string }>(`${_SERVIDOR}/citas`, datos);
  }

  cancelar(id: number) {
    return this.http.patch<RespuestaItem<CitaModel>>(`${_SERVIDOR}/citas/cancel/${id}`, {});
  }

  cambiarEstado(id: number, estado: Exclude<EstadoCita, 'Programada'>) {
    return this.http.patch<RespuestaItem<CitaModel>>(`${_SERVIDOR}/citas/estado/${id}`, { estado });
  }

  eliminar(id: number) {
    return this.http.delete<{ message: string }>(`${_SERVIDOR}/citas/${id}`);
  }
}
