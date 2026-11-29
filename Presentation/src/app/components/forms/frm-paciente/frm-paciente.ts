import { Component, inject, OnInit, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatDividerModule } from '@angular/material/divider';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { form, FormField, FormRoot, maxLength, minLength, required } from '@angular/forms/signals';
import { PacienteCreateInput, PacienteModel, PacienteUpdateInput } from '../../../shared/models/paciente-model';
import {
  matchesPattern,
  PATRON_CEDULA,
  PATRON_NOMBRE,
  PATRON_PASSWORD_FUERTE,
  PATRON_TELEFONO,
  PATRON_USERNAME,
} from '../../../shared/helpers/validadores';

interface PacienteDialogData {
  title: string;
  data?: PacienteModel;
  info?: boolean;
}

type PacienteForm = Required<Omit<PacienteCreateInput, 'telefono'>> & { telefono: string };

@Component({
  imports: [MatDialogModule, MatDividerModule, MatButtonModule, MatFormFieldModule, MatInputModule, FormRoot, FormField],
  selector: 'app-frm-paciente',
  styleUrl: './frm-paciente.css',
  templateUrl: './frm-paciente.html',
})
export class FrmPaciente implements OnInit {
  titulo = '';
  private readonly dialogRef = inject(MatDialogRef<FrmPaciente, PacienteCreateInput | PacienteUpdateInput | false>);
  readonly data = inject<PacienteDialogData>(MAT_DIALOG_DATA);
  readonly isEditing = this.data.data !== undefined;
  readonly isInfo = this.data.info === true;

  objPaciente = signal<PacienteForm>({
    cedula: '',
    nombre_completo: '',
    fecha_nacimiento: '',
    telefono: '',
    username: '',
    password: '',
  });

  frmPaciente = form(
    this.objPaciente,
    (s) => {
      required(s.cedula, { message: 'La cédula es requerida' });
      matchesPattern(s.cedula, PATRON_CEDULA, 'Cédula de 9 dígitos o DIMEX de 12 dígitos iniciando con 5');

      required(s.nombre_completo, { message: 'El nombre es requerido' });
      minLength(s.nombre_completo, 11, { message: 'El nombre debe tener al menos 11 caracteres' });
      maxLength(s.nombre_completo, 150, { message: 'El nombre no puede tener más de 150 caracteres' });
      matchesPattern(s.nombre_completo, PATRON_NOMBRE, 'Solo letras y espacios (de 2 a 4 palabras)');

      required(s.fecha_nacimiento, { message: 'La fecha de nacimiento es requerida' });

      matchesPattern(s.telefono, PATRON_TELEFONO, 'Formato de teléfono ####-####', true);

      if (!this.isEditing) {
        required(s.username, { message: 'El nombre de usuario es requerido' });
        matchesPattern(s.username, PATRON_USERNAME, 'Entre 8 y 16 letras minúsculas o números');

        required(s.password, { message: 'La contraseña es requerida' });
        matchesPattern(
          s.password,
          PATRON_PASSWORD_FUERTE,
          'Entre 8 y 16 caracteres con mayúscula, minúscula, número y símbolo (#$@*)',
        );
      }
    },
    {
      submission: {
        action: async () => this.dialogRef.close(this.datosAEnviar()),
      },
    },
  );

  ngOnInit(): void {
    this.titulo = this.data.title;
    const paciente = this.data.data;
    if (paciente) {
      this.objPaciente.set({
        cedula: paciente.cedula,
        nombre_completo: paciente.nombre_completo,
        fecha_nacimiento: paciente.fecha_nacimiento,
        telefono: paciente.telefono ?? '',
        username: paciente.username ?? '',
        password: '',
      });
    }
  }

  private datosAEnviar(): PacienteCreateInput | PacienteUpdateInput {
    const { username, password, ...datos } = this.objPaciente();
    return this.isEditing ? datos : { ...datos, username, password };
  }
}
