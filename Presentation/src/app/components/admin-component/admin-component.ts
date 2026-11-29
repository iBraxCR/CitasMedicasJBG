import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatIconModule } from '@angular/material/icon';
import { MatTableModule } from '@angular/material/table';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { MatInputModule } from '@angular/material/input';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatExpansionModule } from '@angular/material/expansion';
import { MatTooltipModule } from '@angular/material/tooltip';
import { form, FormField } from '@angular/forms/signals';
import { AdministradorService } from '../../shared/services/administrador-service';
import { AuthService } from '../../shared/services/auth.service';
import { DialogoService } from '../../shared/services/dialogo-service';
import { PrintService } from '../../shared/services/print.service';
import {
  AdministradorCreateInput,
  AdministradorModel,
  AdministradorUpdateInput,
} from '../../shared/models/administrador-model';
import { FrmAdministrador } from '../forms/frm-administrador/frm-administrador';
import { mensajeError } from '../../shared/helpers/mensaje-error';
import { ultimoValor, valorSeguro } from '../../shared/helpers/recurso';

type FilterForm = { nombre: string };
type ModoDialogo = 'editar' | 'info';

@Component({
  imports: [MatCardModule, MatButtonModule, MatIconModule, MatTableModule, MatDialogModule, MatExpansionModule,
    MatFormFieldModule, MatInputModule, MatTooltipModule, FormField, MatPaginatorModule],
  selector: 'app-admin-component',
  styleUrl: './admin-component.css',
  templateUrl: './admin-component.html',
})
export class AdminComponent {
  displayedColumns: string[] = ['id', 'nombre_completo', 'username', 'botonera'];
  readonly srvAdmin = inject(AdministradorService);
  private readonly srvAuth = inject(AuthService);
  private readonly srvDialogo = inject(DialogoService);
  private readonly srvPrint = inject(PrintService);
  readonly dialog = inject(MatDialog);

  private readonly listado = ultimoValor(this.srvAdmin.administradores);
  dataSource = computed(() => this.listado()?.data ?? []);
  errorCarga = computed(() => {
    const error = this.srvAdmin.administradores.error();
    return error ? mensajeError(error, 'No se pudo cargar el listado.') : '';
  });
  /** usuario_id de la sesión: un administrativo no puede eliminarse a sí mismo */
  readonly usuarioActualId = computed(() => Number(this.srvAuth.userActualS().id));
  panelFilterState = signal(false);

  // Paginación
  readonly opcionesPagina = [5, 10, 20];
  pageIndex = signal(0);
  pageSize = signal(5);
  totalAdministradores = computed(() => this.listado()?.pagination?.total ?? 0);

  objFilter = signal<FilterForm>({ nombre: '' });
  frmFilter = form(this.objFilter);

  private readonly pendiente = signal<{ id: number; modo: ModoDialogo } | null>(null);

  constructor() {
    effect(() => {
      const filtro = this.objFilter();
      untracked(() => {
        this.pageIndex.set(0);
        this.srvAdmin.filtrar(filtro);
      });
    });

    effect(() => {
      const pendiente = this.pendiente();
      const respuesta = this.srvAdmin.administradorPorId;
      if (pendiente === null) {
        return;
      }
      const admin = valorSeguro(respuesta)?.data;
      if (respuesta.status() === 'resolved' && admin?.id === pendiente.id) {
        this.pendiente.set(null);
        untracked(() => this.abrirFormulario(
          pendiente.modo === 'info' ? 'Detalle del Administrativo' : 'Editar Administrativo',
          admin, pendiente.modo === 'info', pendiente.id));
      } else if (respuesta.status() === 'error') {
        this.pendiente.set(null);
        const error = respuesta.error();
        untracked(() => this.srvDialogo.alertar('error', mensajeError(error, 'No se pudo cargar el administrativo.')));
      }
    });
  }

  onPage(evento: PageEvent): void {
    this.pageIndex.set(evento.pageIndex);
    this.pageSize.set(evento.pageSize);
    this.srvAdmin.paginar(evento.pageIndex * evento.pageSize, evento.pageSize);
  }

  onCreate(): void {
    this.abrirFormulario('Nuevo Administrativo');
  }

  onEdit(id: number): void {
    this.buscar(id, 'editar');
  }

  onInfo(id: number): void {
    this.buscar(id, 'info');
  }

  onDelete(admin: AdministradorModel): void {
    this.srvDialogo
      .confirmar(`¿Eliminar al administrativo ${admin.nombre_completo}? También se eliminará su usuario.`, ' Eliminar ', 'delete')
      .subscribe((confirmado) => {
        if (!confirmado || admin.id === undefined) {
          return;
        }
        this.srvAdmin.eliminar(admin.id).subscribe({
          next: () => {
            this.srvAdmin.administradores.reload();
            this.srvDialogo.alertar('check', 'Administrativo eliminado');
          },
          error: (error) => this.srvDialogo.alertar('error', mensajeError(error, 'No se pudo eliminar el administrativo.')),
        });
      });
  }

  onResetPassw(admin: AdministradorModel): void {
    if (admin.usuario_id === undefined) {
      return;
    }
    this.srvDialogo.resetearPassword(admin.usuario_id, admin.nombre_completo).subscribe((ok) => {
      if (ok) {
        this.srvDialogo.alertar('check', 'Contraseña temporal asignada');
      }
    });
  }

  onPrint(): void {
    const filas = this.dataSource().map((fila) => [fila.id?.toString() ?? '', fila.nombre_completo, fila.username]);
    this.srvPrint.print(['Id', 'Nombre', 'Usuario'], filas, 'Catálogo de administrativos');
  }

  onFilterClose(): void {
    this.objFilter.set({ nombre: '' });
    this.panelFilterState.set(false);
  }

  toggleFilterPanel(): void {
    this.panelFilterState.update((isOpen) => !isOpen);
  }

  private buscar(id: number, modo: ModoDialogo): void {
    if (valorSeguro(this.srvAdmin.administradorPorId)?.data?.id === id) {
      this.srvAdmin.administradorPorId.reload();
    }
    this.pendiente.set({ id, modo });
    this.srvAdmin.buscarPorId(id);
  }

  private abrirFormulario(titulo: string, datos?: AdministradorModel, info = false, id?: number): void {
    const dialogRef = this.dialog.open<
      FrmAdministrador, unknown, AdministradorCreateInput | AdministradorUpdateInput | false
    >(FrmAdministrador, {
      width: '50vw',
      minWidth: '20rem',
      maxWidth: '35rem',
      data: { title: titulo, data: datos, info },
      disableClose: true,
    });
    dialogRef.afterClosed().subscribe((admin) => {
      if (!admin || info) {
        return;
      }
      this.srvAdmin.guardar(admin, id).subscribe({
        next: () => {
          this.srvAdmin.administradores.reload();
          this.srvDialogo.alertar('check', id === undefined ? 'Datos creados' : 'Datos actualizados');
        },
        error: (error) => this.srvDialogo.alertar('error', mensajeError(error, 'No se pudo guardar el administrativo.')),
      });
    });
  }
}
