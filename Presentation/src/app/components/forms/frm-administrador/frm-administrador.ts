import { Component, inject, OnInit, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatDividerModule } from '@angular/material/divider';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { form, FormField, FormRoot, maxLength, minLength, required } from '@angular/forms/signals';
import {
  AdministradorCreateInput,
  AdministradorModel,
  AdministradorUpdateInput,
} from '../../../shared/models/administrador-model';
import { matchesPattern, PATRON_NOMBRE, PATRON_USERNAME } from '../../../shared/helpers/validadores';

interface AdministradorDialogData {
  title: string;
  data?: AdministradorModel;
  info?: boolean;
}

@Component({
  imports: [MatDialogModule, MatDividerModule, MatButtonModule, MatFormFieldModule, MatInputModule, FormRoot, FormField],
  selector: 'app-frm-administrador',
  styleUrl: './frm-administrador.css',
  templateUrl: './frm-administrador.html',
})
export class FrmAdministrador implements OnInit {
  titulo = '';
  private readonly dialogRef = inject(
    MatDialogRef<FrmAdministrador, AdministradorCreateInput | AdministradorUpdateInput | false>,
  );
  readonly data = inject<AdministradorDialogData>(MAT_DIALOG_DATA);
  readonly isEditing = this.data.data !== undefined;
  readonly isInfo = this.data.info === true;

  objAdmin = signal<Required<AdministradorCreateInput>>({
    nombre_completo: '',
    username: '',
    password: '',
  });

  frmAdmin = form(
    this.objAdmin,
    (s) => {
      required(s.nombre_completo, { message: 'El nombre es requerido' });
      minLength(s.nombre_completo, 11, { message: 'El nombre debe tener al menos 11 caracteres' });
      maxLength(s.nombre_completo, 150, { message: 'El nombre no puede tener más de 150 caracteres' });
      matchesPattern(s.nombre_completo, PATRON_NOMBRE, 'Solo letras y espacios (de 2 a 4 palabras)');

      required(s.username, { message: 'El nombre de usuario es requerido' });
      matchesPattern(s.username, PATRON_USERNAME, 'Entre 8 y 16 letras minúsculas o números');

      if (!this.isEditing) {
        required(s.password, { message: 'La contraseña es requerida' });
        minLength(s.password, 8, { message: 'La contraseña debe tener al menos 8 caracteres' });
        maxLength(s.password, 64, { message: 'La contraseña no puede tener más de 64 caracteres' });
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
    const admin = this.data.data;
    if (admin) {
      this.objAdmin.set({ nombre_completo: admin.nombre_completo, username: admin.username, password: '' });
    }
  }

  private datosAEnviar(): AdministradorCreateInput | AdministradorUpdateInput {
    const { password, ...datos } = this.objAdmin();
    return this.isEditing ? datos : { ...datos, password };
  }
}
