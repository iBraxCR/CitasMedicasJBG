import { Component, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatDividerModule } from '@angular/material/divider';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { form, FormField, FormRoot, maxLength, minLength, required } from '@angular/forms/signals';
import { UsuarioService } from '../../../shared/services/usuario-service';
import { mensajeError } from '../../../shared/helpers/mensaje-error';

interface ResetPasswordData {
  usuarioId: number;
  nombre: string;
}

/** Admin: asigna una contraseña temporal a otro usuario. Se cierra con true si se guardó. */
@Component({
  imports: [MatDialogModule, MatDividerModule, MatButtonModule, MatFormFieldModule, MatInputModule, FormRoot, FormField],
  selector: 'app-frm-reset-password',
  styleUrl: './frm-reset-password.css',
  templateUrl: './frm-reset-password.html',
})
export class FrmResetPassword {
  private readonly dialogRef = inject(MatDialogRef<FrmResetPassword, boolean>);
  private readonly srvUsuario = inject(UsuarioService);
  readonly data = inject<ResetPasswordData>(MAT_DIALOG_DATA);

  errorServidor = signal('');
  guardando = signal(false);
  objReset = signal({ password: '' });

  frmReset = form(
    this.objReset,
    (s) => {
      required(s.password, { message: 'La contraseña temporal es requerida' });
      minLength(s.password, 8, { message: 'Debe tener al menos 8 caracteres' });
      maxLength(s.password, 64, { message: 'No puede tener más de 64 caracteres' });
    },
    {
      submission: {
        action: async () => {
          this.guardando.set(true);
          this.errorServidor.set('');
          this.srvUsuario.resetearPassword(this.data.usuarioId, this.objReset().password).subscribe({
            next: () => this.dialogRef.close(true),
            error: (error) => {
              this.guardando.set(false);
              this.errorServidor.set(mensajeError(error, 'No se pudo restablecer la contraseña.'));
            },
          });
        },
      },
    },
  );
}
