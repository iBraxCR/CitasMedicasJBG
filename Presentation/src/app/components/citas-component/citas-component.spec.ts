import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { of, throwError } from 'rxjs';
import { vi } from 'vitest';
import { CitasComponent } from './citas-component';
import { CitaService } from '../../shared/services/cita-service';
import { PacienteService } from '../../shared/services/paciente-service';
import { MedicoService } from '../../shared/services/medico-service';
import { AuthService } from '../../shared/services/auth.service';
import { DialogoService } from '../../shared/services/dialogo-service';
import { CitaModel } from '../../shared/models/cita-model';
import { Roles } from '../../shared/models/roles';

const CITA: CitaModel = {
  id: 7,
  paciente_id: 1,
  medico_id: 1,
  fecha_hora: '2026-12-10 09:00:00',
  estado: 'Programada',
  motivo: 'Control',
  paciente: 'Ana Rodriguez Arias',
  medico: 'Juan Perez Rojas',
  especialidad: 'Cardiología',
};

function crearRecurso<T>(valor: T) {
  return {
    value: signal(valor),
    isLoading: signal(false),
    status: signal('idle'),
    error: signal<unknown>(undefined),
    reload: vi.fn(),
  };
}

async function montar(rol: Roles) {
  const srvCita = {
    citas: crearRecurso({ data: [CITA], pagination: { offset: 0, limit: 5, total: 1 } }),
    misCitas: crearRecurso({ data: [CITA] }),
    filtrar: vi.fn(),
    paginar: vi.fn(),
    consultarMisCitas: vi.fn(),
    recargar: vi.fn(),
    guardar: vi.fn(),
    cancelar: vi.fn(),
    cambiarEstado: vi.fn(),
    eliminar: vi.fn(),
  };
  const srvDialogo = { alertar: vi.fn(), confirmar: vi.fn(), resetearPassword: vi.fn() };
  const srvPaciente = { listarTodos: vi.fn().mockReturnValue(of({ data: [] })) };
  const srvMedico = { listarTodos: vi.fn().mockReturnValue(of({ data: [] })) };

  await TestBed.configureTestingModule({
    imports: [CitasComponent],
    providers: [
      { provide: CitaService, useValue: srvCita },
      { provide: PacienteService, useValue: srvPaciente },
      { provide: MedicoService, useValue: srvMedico },
      { provide: AuthService, useValue: { userActualS: signal({ id: 1, rol_id: rol }) } },
      { provide: DialogoService, useValue: srvDialogo },
      { provide: MatDialog, useValue: { open: vi.fn() } },
    ],
  }).compileComponents();
  const fixture: ComponentFixture<CitasComponent> = TestBed.createComponent(CitasComponent);
  await fixture.whenStable();
  return { fixture, component: fixture.componentInstance, srvCita, srvDialogo, srvPaciente };
}

function etiquetasFila(fixture: ComponentFixture<CitasComponent>): string[] {
  return Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('td button')).map(
    (boton) => boton.getAttribute('aria-label') ?? '',
  );
}

describe('CitasComponent', () => {
  it('Admin: usa el listado filtrado y carga las listas de pacientes y médicos', async () => {
    const { component, srvCita, srvPaciente, fixture } = await montar(Roles.Admin);
    expect(component.isAdmin).toBe(true);
    expect(srvCita.filtrar).toHaveBeenCalled();
    expect(srvPaciente.listarTodos).toHaveBeenCalled();
    expect(etiquetasFila(fixture)).toEqual(['Editar', 'Marcar atendida', 'Cancelar cita']);
  });

  it('Médico: solo sus citas y el botón de marcar atendida', async () => {
    const { component, srvCita, fixture } = await montar(Roles.Medico);
    expect(srvCita.consultarMisCitas).toHaveBeenCalled();
    expect(component.displayedColumns).not.toContain('medico');
    expect(etiquetasFila(fixture)).toEqual(['Marcar atendida']);
  });

  it('Paciente: solo puede cancelar, previa confirmación, y la tabla se refresca', async () => {
    const { component, srvCita, srvDialogo, fixture } = await montar(Roles.Paciente);
    expect(component.displayedColumns).not.toContain('paciente');
    expect(etiquetasFila(fixture)).toEqual(['Cancelar cita']);

    srvDialogo.confirmar.mockReturnValue(of(true));
    srvCita.cancelar.mockReturnValue(of({ data: { ...CITA, estado: 'Cancelada' } }));
    component.onCancelar(CITA);
    expect(srvCita.cancelar).toHaveBeenCalledWith(7);
    expect(srvCita.recargar).toHaveBeenCalled();
  });

  it('muestra el error del backend (cancelación tardía) sin recargar la página', async () => {
    const { component, srvCita, srvDialogo } = await montar(Roles.Paciente);
    srvDialogo.confirmar.mockReturnValue(of(true));
    srvCita.cancelar.mockReturnValue(
      throwError(() => new HttpErrorResponse({ status: 409, error: { error: 'Debe cancelar con al menos 24 horas de anticipación.' } })),
    );
    component.onCancelar(CITA);
    expect(srvDialogo.alertar).toHaveBeenCalledWith('error', 'Debe cancelar con al menos 24 horas de anticipación.');
  });

  it('no cancela si el usuario no confirma', async () => {
    const { component, srvCita, srvDialogo } = await montar(Roles.Paciente);
    srvDialogo.confirmar.mockReturnValue(of(false));
    component.onCancelar(CITA);
    expect(srvCita.cancelar).not.toHaveBeenCalled();
  });
});
