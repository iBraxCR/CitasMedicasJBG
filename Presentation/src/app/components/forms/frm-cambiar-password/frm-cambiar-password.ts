import { Component, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import {
  form,
  FormField,
  FormRoot,
  maxLength,
  minLength,
  required,
  RootFieldContext,
  validate,
} from '@angular/forms/signals';
import { CambioPassword } from '../../../shared/models/password-model';
import { UsuarioService } from '../../../shared/services/usuario-service';
import { DialogoService } from '../../../shared/services/dialogo-service';
import { mensajeError } from '../../../shared/helpers/mensaje-error';

const VACIO: CambioPassword = { actual: '', nueva: '', confirmacion: '' };

/** Cambio de la contraseña propia (ruta /changePassw, cualquier rol). */
@Component({
  imports: [MatCardModule, MatButtonModule, MatFormFieldModule, MatInputModule, FormRoot, FormField],
  selector: 'app-frm-cambiar-password',
  styleUrl: './frm-cambiar-password.css',
  templateUrl: './frm-cambiar-password.html',
})
export class FrmCambiarPassword {
  private readonly srvUsuario = inject(UsuarioService);
  private readonly srvDialogo = inject(DialogoService);
  private readonly router = inject(Router);

  errorServidor = signal('');
  guardando = signal(false);
  objPassword = signal<CambioPassword>({ ...VACIO });

  frmPassword = form(
    this.objPassword,
    (s) => {
      required(s.actual, { message: 'La contraseña actual es requerida' });

      required(s.nueva, { message: 'La nueva contraseña es requerida' });
      minLength(s.nueva, 8, { message: 'Debe tener al menos 8 caracteres' });
      maxLength(s.nueva, 64, { message: 'No puede tener más de 64 caracteres' });
      validate(s.nueva, (context: RootFieldContext<string>) =>
        context.value() && context.value() === this.objPassword().actual
          ? { kind: 'igual', message: 'Debe ser distinta de la contraseña actual' }
          : null,
      );

      required(s.confirmacion, { message: 'Confirme la nueva contraseña' });
      validate(s.confirmacion, (context: RootFieldContext<string>) =>
        context.value() === this.objPassword().nueva
          ? null
          : { kind: 'coincide', message: 'La confirmación no coincide con la nueva contraseña' },
      );
    },
    {
      submission: {
        action: async () => this.guardar(),
      },
    },
  );

  cancelar(): void {
    this.router.navigate(['/home']);
  }

  private guardar(): void {
    this.guardando.set(true);
    this.errorServidor.set('');
    this.srvUsuario.cambiarPassword(this.objPassword()).subscribe({
      next: () => {
        this.guardando.set(false);
        this.objPassword.set({ ...VACIO });
        this.srvDialogo.alertar('check', 'Contraseña actualizada correctamente.');
        this.router.navigate(['/home']);
      },
      error: (error) => {
        this.guardando.set(false);
        this.errorServidor.set(mensajeError(error, 'No se pudo cambiar la contraseña.'));
      },
    });
  }
}
