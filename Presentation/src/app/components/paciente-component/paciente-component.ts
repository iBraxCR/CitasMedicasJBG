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
import { PacienteService } from '../../shared/services/paciente-service';
import { DialogoService } from '../../shared/services/dialogo-service';
import { PrintService } from '../../shared/services/print.service';
import { PacienteCreateInput, PacienteModel, PacienteUpdateInput } from '../../shared/models/paciente-model';
import { FrmPaciente } from '../forms/frm-paciente/frm-paciente';
import { mensajeError } from '../../shared/helpers/mensaje-error';
import { ultimoValor, valorSeguro } from '../../shared/helpers/recurso';

type FilterForm = {
  nombre: string;
  cedula: string;
};
type ModoDialogo = 'editar' | 'info';

const FILTRO_VACIO: FilterForm = { nombre: '', cedula: '' };

@Component({
  imports: [MatCardModule, MatButtonModule, MatIconModule, MatTableModule, MatDialogModule, MatExpansionModule,
    MatFormFieldModule, MatInputModule, MatTooltipModule, FormField, MatPaginatorModule],
  selector: 'app-paciente-component',
  styleUrl: './paciente-component.css',
  templateUrl: './paciente-component.html',
})
export class PacienteComponent {
  displayedColumns: string[] = ['id', 'cedula', 'nombre_completo', 'fecha_nacimiento', 'telefono', 'botonera'];
  readonly srvPaciente = inject(PacienteService);
  private readonly srvDialogo = inject(DialogoService);
  private readonly srvPrint = inject(PrintService);
  readonly dialog = inject(MatDialog);

  private readonly listado = ultimoValor(this.srvPaciente.pacientes);
  dataSource = computed(() => this.listado()?.data ?? []);
  errorCarga = computed(() => {
    const error = this.srvPaciente.pacientes.error();
    return error ? mensajeError(error, 'No se pudo cargar el listado.') : '';
  });
  panelFilterState = signal(false);

  // Paginación
  readonly opcionesPagina = [5, 10, 20];
  pageIndex = signal(0);
  pageSize = signal(5);
  totalPacientes = computed(() => this.listado()?.pagination?.total ?? 0);

  objFilter = signal<FilterForm>({ ...FILTRO_VACIO });
  frmFilter = form(this.objFilter);

  /** id y modo del diálogo pendiente de abrir cuando llegue el paciente buscado */
  private readonly pendiente = signal<{ id: number; modo: ModoDialogo } | null>(null);

  constructor() {
    // El filtro se aplica cada vez que cambia el formulario (también al iniciar)
    effect(() => {
      const filtro = this.objFilter();
      untracked(() => {
        this.pageIndex.set(0);
        this.srvPaciente.filtrar(filtro);
      });
    });

    effect(() => {
      const pendiente = this.pendiente();
      const respuesta = this.srvPaciente.pacientePorId;
      if (pendiente === null) {
        return;
      }
      const paciente = valorSeguro(respuesta)?.data;
      // se espera a que llegue el paciente pedido (no el de una búsqueda anterior)
      if (respuesta.status() === 'resolved' && paciente?.id === pendiente.id) {
        this.pendiente.set(null);
        untracked(() => this.abrirFormulario(pendiente.modo === 'info' ? 'Detalle del Paciente' : 'Editar Paciente',
          paciente, pendiente.modo === 'info', pendiente.id));
      } else if (respuesta.status() === 'error') {
        this.pendiente.set(null);
        const error = respuesta.error();
        untracked(() => this.srvDialogo.alertar('error', mensajeError(error, 'No se pudo cargar el paciente.')));
      }
    });
  }

  onPage(evento: PageEvent): void {
    this.pageIndex.set(evento.pageIndex);
    this.pageSize.set(evento.pageSize);
    this.srvPaciente.paginar(evento.pageIndex * evento.pageSize, evento.pageSize);
  }

  onCreate(): void {
    this.abrirFormulario('Nuevo Paciente');
  }

  onEdit(id: number): void {
    this.buscar(id, 'editar');
  }

  onInfo(id: number): void {
    this.buscar(id, 'info');
  }

  onDelete(paciente: PacienteModel): void {
    this.srvDialogo
      .confirmar(`¿Eliminar al paciente ${paciente.nombre_completo}? También se eliminará su usuario.`, ' Eliminar ', 'delete')
      .subscribe((confirmado) => {
        if (!confirmado || paciente.id === undefined) {
          return;
        }
        this.srvPaciente.eliminar(paciente.id).subscribe({
          next: () => {
            this.srvPaciente.pacientes.reload();
            this.srvDialogo.alertar('check', 'Paciente eliminado');
          },
          error: (error) => this.srvDialogo.alertar('error', mensajeError(error, 'No se pudo eliminar el paciente.')),
        });
      });
  }

  onResetPassw(paciente: PacienteModel): void {
    if (paciente.usuario_id === undefined) {
      this.srvDialogo.alertar('error', 'El paciente no tiene un usuario asociado.');
      return;
    }
    this.srvDialogo.resetearPassword(paciente.usuario_id, paciente.nombre_completo).subscribe((ok) => {
      if (ok) {
        this.srvDialogo.alertar('check', 'Contraseña temporal asignada');
      }
    });
  }

  onPrint(): void {
    const columnas = ['Id', 'Cédula', 'Nombre', 'Nacimiento', 'Teléfono'];
    const filas = this.dataSource().map((fila) => [
      fila.id?.toString() ?? '',
      fila.cedula,
      fila.nombre_completo,
      fila.fecha_nacimiento,
      fila.telefono ?? '',
    ]);
    this.srvPrint.print(columnas, filas, 'Catálogo de pacientes');
  }

  onFilterClose(): void {
    this.objFilter.set({ ...FILTRO_VACIO });
    this.panelFilterState.set(false);
  }

  toggleFilterPanel(): void {
    this.panelFilterState.update((isOpen) => !isOpen);
  }

  private buscar(id: number, modo: ModoDialogo): void {
    // mismo id que la última vez: se fuerza la recarga para tener datos frescos
    if (valorSeguro(this.srvPaciente.pacientePorId)?.data?.id === id) {
      this.srvPaciente.pacientePorId.reload();
    }
    this.pendiente.set({ id, modo });
    this.srvPaciente.buscarPorId(id);
  }

  private abrirFormulario(titulo: string, datos?: PacienteModel, info = false, id?: number): void {
    const dialogRef = this.dialog.open<FrmPaciente, unknown, PacienteCreateInput | PacienteUpdateInput | false>(
      FrmPaciente,
      {
        width: '50vw',
        minWidth: '20rem',
        maxWidth: '35rem',
        data: { title: titulo, data: datos, info },
        disableClose: true,
      },
    );
    dialogRef.afterClosed().subscribe((paciente) => {
      if (!paciente || info) {
        return;
      }
      this.srvPaciente.guardar(paciente, id).subscribe({
        next: () => {
          this.srvPaciente.pacientes.reload();
          this.srvDialogo.alertar('check', id === undefined ? 'Datos creados' : 'Datos actualizados');
        },
        error: (error) => this.srvDialogo.alertar('error', mensajeError(error, 'No se pudo guardar el paciente.')),
      });
    });
  }
}
