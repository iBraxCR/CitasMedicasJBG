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
import { Observable } from 'rxjs';
import { CitaService } from '../../shared/services/cita-service';
import { PacienteService } from '../../shared/services/paciente-service';
import { MedicoService } from '../../shared/services/medico-service';
import { AuthService } from '../../shared/services/auth.service';
import { DialogoService } from '../../shared/services/dialogo-service';
import { CitaInput, CitaModel, ESTADOS_CITA, FiltroCita } from '../../shared/models/cita-model';
import { Roles } from '../../shared/models/roles';
import { FrmCita, OpcionLista } from '../forms/frm-cita/frm-cita';
import { mensajeError } from '../../shared/helpers/mensaje-error';
import { ultimoValor } from '../../shared/helpers/recurso';

const FILTRO_VACIO: FiltroCita = { estado: '', medico_id: '', paciente_id: '', desde: '', hasta: '' };

/** Clases del chip de estado. */
const CLASE_ESTADO: Record<string, string> = {
  Programada: 'bg-blue-100 text-blue-800',
  Completada: 'bg-green-100 text-green-800',
  Cancelada: 'bg-gray-200 text-gray-700',
};

/**
 * Citas según el rol:
 * - Admin: todas, con filtros, paginación y CRUD completo.
 * - Médico: solo las suyas; puede marcarlas como atendidas (Completada).
 * - Paciente: solo las suyas; puede cancelarlas con confirmación.
 */
@Component({
  imports: [MatCardModule, MatButtonModule, MatIconModule, MatTableModule, MatDialogModule, MatExpansionModule,
    MatFormFieldModule, MatInputModule, MatTooltipModule, FormField, MatPaginatorModule],
  selector: 'app-citas-component',
  styleUrl: './citas-component.css',
  templateUrl: './citas-component.html',
})
export class CitasComponent {
  readonly srvCita = inject(CitaService);
  private readonly srvPaciente = inject(PacienteService);
  private readonly srvMedico = inject(MedicoService);
  private readonly srvAuth = inject(AuthService);
  private readonly srvDialogo = inject(DialogoService);
  private readonly dialog = inject(MatDialog);

  readonly estados = ESTADOS_CITA;
  readonly rolId = Number(this.srvAuth.userActualS().rol_id);
  readonly isAdmin = this.rolId === Roles.Admin;
  readonly isMedico = this.rolId === Roles.Medico;
  readonly isPaciente = this.rolId === Roles.Paciente;

  readonly displayedColumns = [
    'fecha_hora',
    ...(this.isPaciente ? [] : ['paciente']),
    ...(this.isMedico ? [] : ['medico', 'especialidad']),
    'motivo',
    'estado',
    'botonera',
  ];

  /** El recurso activo depende del rol. */
  private readonly recurso = this.isAdmin ? this.srvCita.citas : this.srvCita.misCitas;
  private readonly listado = ultimoValor<{ data: CitaModel[]; pagination?: { total: number } }>(this.recurso);
  dataSource = computed<CitaModel[]>(() => this.listado()?.data ?? []);
  cargando = computed(() => this.recurso.isLoading());
  errorCarga = computed(() => {
    const error = this.recurso.error();
    return error ? mensajeError(error, 'No se pudo cargar el listado de citas.') : '';
  });

  // Paginación (solo Admin; el backend pagina)
  readonly opcionesPagina = [5, 10, 20];
  pageIndex = signal(0);
  pageSize = signal(5);
  totalCitas = computed(() => this.listado()?.pagination?.total ?? 0);

  panelFilterState = signal(false);
  objFilter = signal<FiltroCita>({ ...FILTRO_VACIO });
  frmFilter = form(this.objFilter);

  pacientes = signal<OpcionLista[]>([]);
  medicos = signal<OpcionLista[]>([]);

  constructor() {
    if (this.isAdmin) {
      this.cargarListas();
      effect(() => {
        const filtro = this.objFilter();
        untracked(() => {
          this.pageIndex.set(0);
          this.srvCita.filtrar(filtro);
        });
      });
    } else {
      this.srvCita.consultarMisCitas();
    }
  }

  claseEstado(estado: string): string {
    return CLASE_ESTADO[estado] ?? '';
  }

  esProgramada(cita: CitaModel): boolean {
    return cita.estado === 'Programada';
  }

  onPage(evento: PageEvent): void {
    this.pageIndex.set(evento.pageIndex);
    this.pageSize.set(evento.pageSize);
    this.srvCita.paginar(evento.pageIndex * evento.pageSize, evento.pageSize);
  }

  onCreate(): void {
    this.abrirFormulario('Nueva Cita');
  }

  onEdit(cita: CitaModel): void {
    this.abrirFormulario('Editar Cita', cita);
  }

  onCancelar(cita: CitaModel): void {
    this.confirmarYEjecutar(
      `¿Cancelar la cita del ${cita.fecha_hora}?`,
      ' Cancelar cita ',
      () => this.srvCita.cancelar(cita.id),
      'Cita cancelada',
      'No se pudo cancelar la cita.',
    );
  }

  onCompletar(cita: CitaModel): void {
    this.confirmarYEjecutar(
      `¿Marcar como atendida la cita del ${cita.fecha_hora}?`,
      ' Marcar atendida ',
      () => this.srvCita.cambiarEstado(cita.id, 'Completada'),
      'Cita marcada como atendida',
      'No se pudo actualizar la cita.',
    );
  }

  onDelete(cita: CitaModel): void {
    this.confirmarYEjecutar(
      `¿Eliminar definitivamente la cita del ${cita.fecha_hora}?`,
      ' Eliminar ',
      () => this.srvCita.eliminar(cita.id),
      'Cita eliminada',
      'No se pudo eliminar la cita.',
    );
  }

  onFilterClose(): void {
    this.objFilter.set({ ...FILTRO_VACIO });
    this.panelFilterState.set(false);
  }

  toggleFilterPanel(): void {
    this.panelFilterState.update((isOpen) => !isOpen);
  }

  private confirmarYEjecutar(
    pregunta: string,
    textoAceptar: string,
    accion: () => Observable<unknown>,
    exito: string,
    fallo: string,
  ): void {
    this.srvDialogo.confirmar(pregunta, textoAceptar).subscribe((confirmado) => {
      if (!confirmado) {
        return;
      }
      accion().subscribe({
        next: () => {
          this.srvCita.recargar();
          this.srvDialogo.alertar('check', exito);
        },
        error: (error) => {
          // el estado pudo cambiar en el servidor: se refresca la tabla igualmente
          this.srvCita.recargar();
          this.srvDialogo.alertar('error', mensajeError(error, fallo));
        },
      });
    });
  }

  private cargarListas(): void {
    this.srvPaciente.listarTodos().subscribe({
      next: (r) => this.pacientes.set(r.data.map((p) => ({ id: p.id ?? 0, nombre: `${p.nombre_completo} (${p.cedula})` }))),
      error: (error) => this.srvDialogo.alertar('error', mensajeError(error, 'No se pudo cargar la lista de pacientes.')),
    });
    this.srvMedico.listarTodos().subscribe({
      next: (r) => this.medicos.set(r.data.map((m) => ({
        id: m.id ?? 0,
        nombre: m.especialidad_nombre ? `${m.nombre_completo} — ${m.especialidad_nombre}` : m.nombre_completo,
      }))),
      error: (error) => this.srvDialogo.alertar('error', mensajeError(error, 'No se pudo cargar la lista de médicos.')),
    });
  }

  private abrirFormulario(titulo: string, cita?: CitaModel): void {
    const dialogRef = this.dialog.open<FrmCita, unknown, CitaInput | false>(FrmCita, {
      width: '50vw',
      minWidth: '20rem',
      maxWidth: '35rem',
      data: { title: titulo, data: cita, pacientes: this.pacientes(), medicos: this.medicos() },
      disableClose: true,
    });
    dialogRef.afterClosed().subscribe((datos) => {
      if (!datos) {
        return;
      }
      this.srvCita.guardar(datos, cita?.id).subscribe({
        next: () => {
          this.srvCita.recargar();
          this.srvDialogo.alertar('check', cita ? 'Cita actualizada' : 'Cita creada');
        },
        error: (error) => this.srvDialogo.alertar('error', mensajeError(error, 'No se pudo guardar la cita.')),
      });
    });
  }
}
