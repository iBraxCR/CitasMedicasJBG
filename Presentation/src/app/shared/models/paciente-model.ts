export interface PacienteModel {
  id?: number;
  usuario_id?: number;
  username?: string;
  cedula: string;
  nombre_completo: string;
  fecha_nacimiento: string;
  telefono?: string | null;
  password?: string;
}
export type PacienteCreateInput = Omit<PacienteModel, 'id' | 'usuario_id'>;
export type PacienteUpdateInput = Omit<PacienteModel, 'id' | 'usuario_id' | 'username' | 'password'>;
