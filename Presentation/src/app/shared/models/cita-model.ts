export type EstadoCita = 'Programada' | 'Completada' | 'Cancelada';

export const ESTADOS_CITA: EstadoCita[] = ['Programada', 'Completada', 'Cancelada'];

export interface CitaModel {
  id: number;
  paciente_id: number;
  medico_id: number;
  /** Formato Y-m-d H:i:s (RN-08) */
  fecha_hora: string;
  estado: EstadoCita;
  motivo: string | null;
  paciente?: string;
  paciente_cedula?: string;
  medico?: string;
  especialidad?: string;
}

export interface CitaInput {
  paciente_id: number;
  medico_id: number;
  fecha_hora: string;
  motivo: string | null;
}

export interface FiltroCita {
  estado: string;
  medico_id: string;
  paciente_id: string;
  desde: string;
  hasta: string;
}
