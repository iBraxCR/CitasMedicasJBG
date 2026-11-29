import { inject, Injectable } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { map, Observable } from 'rxjs';
import { DialogoGeneral } from '../../components/forms/dialogo-general/dialogo-general';
import { FrmResetPassword } from '../../components/forms/frm-reset-password/frm-reset-password';

/** Avisos, confirmaciones y reseteo de contraseña reutilizados por los catálogos. */
@Injectable({ providedIn: 'root' })
export class DialogoService {
  private readonly dialog = inject(MatDialog);

  alertar(icono: string, texto: string): void {
    this.dialog.open(DialogoGeneral, {
      width: '30vw',
      minWidth: '18rem',
      maxWidth: '24rem',
      data: { icono, texto, textoAceptar: ' Aceptar ' },
    });
  }

  /** Emite true solo si el usuario confirma. */
  confirmar(texto: string, textoAceptar = ' Sí ', icono = 'help'): Observable<boolean> {
    return this.dialog
      .open(DialogoGeneral, {
        width: '30vw',
        minWidth: '18rem',
        maxWidth: '24rem',
        data: { icono, texto, textoAceptar, textoCancelar: ' No ' },
      })
      .afterClosed()
      .pipe(map((resultado) => resultado === true));
  }

  /** Abre el formulario de contraseña temporal; emite true si se restableció. */
  resetearPassword(usuarioId: number, nombre: string): Observable<boolean> {
    return this.dialog
      .open(FrmResetPassword, {
        width: '50vw',
        minWidth: '18rem',
        maxWidth: '28rem',
        data: { usuarioId, nombre },
        disableClose: true,
      })
      .afterClosed()
      .pipe(map((resultado) => resultado === true));
  }
}
