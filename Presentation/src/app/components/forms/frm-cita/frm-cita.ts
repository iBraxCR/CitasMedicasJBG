import { Component, inject, OnInit, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatDividerModule } from '@angular/material/divider';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { form, FormField, FormRoot, maxLength, required, RootFieldContext, validate } from '@angular/forms/signals';
import { CitaInput, CitaModel } from '../../../shared/models/cita-model';
import { aFechaHora } from '../../../shared/helpers/mensaje-error';

export interface OpcionLista {
  id: number;
  nombre: string;
}

interface CitaDialogData {
  title: string;
  data?: CitaModel;
  pacientes: OpcionLista[];
  medicos: OpcionLista[];
}

// Los ids se manejan como texto porque así los entrega el <select> nativo
interface CitaForm {
  paciente_id: string;
  medico_id: string;
  fecha: string;
  hora: string;
  motivo: string;
}

const MOTIVO_MAX = 500;

@Component({
  imports: [MatDialogModule, MatDividerModule, MatButtonModule, MatFormFieldModule, MatInputModule, FormRoot, FormField],
  selector: 'app-frm-cita',
  styleUrl: './frm-cita.css',
  templateUrl: './frm-cita.html',
})
export class FrmCita implements OnInit {
  titulo = '';
  private readonly dialogRef = inject(MatDialogRef<FrmCita, CitaInput | false>);
  readonly data = inject<CitaDialogData>(MAT_DIALOG_DATA);
  readonly motivoMax = MOTIVO_MAX;
  /** Mínimo para el input de fecha: hoy (RN-01). */
  readonly hoy = new Date().toLocaleDateString('en-CA');

  objCita = signal<CitaForm>({ paciente_id: '', medico_id: '', fecha: '', hora: '', motivo: '' });

  frmCita = form(
    this.objCita,
    (s) => {
      required(s.paciente_id, { message: 'Seleccione el paciente' });
      required(s.medico_id, { message: 'Seleccione el médico' });
      required(s.fecha, { message: 'La fecha es requerida' });
      required(s.hora, { message: 'La hora es requerida' });
      // RN-01: la cita no puede quedar en el pasado
      validate(s.hora, (context: RootFieldContext<string>) => {
        const { fecha, hora } = this.objCita();
        if (!fecha || !context.value()) {
          return null;
        }
        return new Date(`${fecha}T${hora}`) > new Date()
          ? null
          : { kind: 'pasado', message: 'La fecha y hora no puede estar en el pasado' };
      });
      // RN-06: motivo opcional, máximo 500 caracteres
      maxLength(s.motivo, MOTIVO_MAX, { message: 'El motivo no puede tener más de 500 caracteres' });
    },
    {
      submission: {
        action: async () => {
          const { paciente_id, medico_id, fecha, hora, motivo } = this.objCita();
          this.dialogRef.close({
            paciente_id: Number(paciente_id),
            medico_id: Number(medico_id),
            fecha_hora: aFechaHora(fecha, hora),
            motivo: motivo.trim() === '' ? null : motivo.trim(),
          });
        },
      },
    },
  );

  ngOnInit(): void {
    this.titulo = this.data.title;
    const cita = this.data.data;
    if (cita) {
      const [fecha, hora] = cita.fecha_hora.split(' ');
      this.objCita.set({
        paciente_id: String(cita.paciente_id),
        medico_id: String(cita.medico_id),
        fecha,
        hora: hora.slice(0, 5),
        motivo: cita.motivo ?? '',
      });
    }
  }
}
