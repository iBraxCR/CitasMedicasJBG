import { inject, Injectable, signal } from '@angular/core';
import { HttpClient, httpResource } from '@angular/common/http';
import { PacienteCreateInput, PacienteModel, PacienteUpdateInput } from '../models/paciente-model';
import { RespuestaItem, RespuestaLista } from '../models/respuestas';
import { environment } from '../../../environments/environment';

type ParametrosPaciente = Record<string, string | number | boolean>;
const _SERVIDOR = environment.servidor;

@Injectable({ providedIn: 'root' })
export class PacienteService {
  private readonly parametros = signal<ParametrosPaciente | null>(null);
  private readonly pacienteId = signal<number | null>(null);
  private readonly pagina = signal({ offset: 0, limit: 5 });
  private readonly http = inject(HttpClient);

  readonly pacientes = httpResource<RespuestaLista<PacienteModel>>(() => {
    const parametros = this.parametros();
    const { offset, limit } = this.pagina();
    if (parametros === null) {
      return undefined;
    }
    return {
      url: `${_SERVIDOR}/pacientes/filter/${offset}/${limit}`,
      params: parametros,
    };
  });

  readonly pacientePorId = httpResource<RespuestaItem<PacienteModel>>(() => {
    const id = this.pacienteId();
    return id === null ? undefined : `${_SERVIDOR}/pacientes/${id}`;
  });

  filtrar(parametros: ParametrosPaciente): void {
    // un filtro nuevo vuelve a la primera página (se conserva el tamaño de página)
    this.pagina.update((p) => ({ ...p, offset: 0 }));
    this.parametros.set({ ...parametros });
  }

  paginar(offset: number, limit: number): void {
    this.pagina.set({ offset, limit });
  }

  buscarPorId(id: number): void {
    this.pacienteId.set(id);
  }

  /** Lista completa, para elegir el paciente de una cita. */
  listarTodos() {
    return this.http.get<{ data: PacienteModel[] }>(`${_SERVIDOR}/pacientes`);
  }

  guardar(datos: PacienteCreateInput | PacienteUpdateInput, id?: number) {
    if (id !== undefined) {
      return this.http.put<RespuestaItem<PacienteModel>>(`${_SERVIDOR}/pacientes/${id}`, datos);
    }
    return this.http.post<RespuestaItem<PacienteModel>>(`${_SERVIDOR}/pacientes`, datos);
  }

  eliminar(id: number) {
    return this.http.delete<{ message: string }>(`${_SERVIDOR}/pacientes/${id}`);
  }
}
