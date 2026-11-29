import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { vi } from 'vitest';
import { PacienteComponent } from './paciente-component';
import { PacienteService } from '../../shared/services/paciente-service';
import { DialogoService } from '../../shared/services/dialogo-service';
import { PrintService } from '../../shared/services/print.service';
import { PacienteModel } from '../../shared/models/paciente-model';

const PACIENTE: PacienteModel = {
  id: 1,
  usuario_id: 5,
  username: 'paciente01',
  cedula: '112345678',
  nombre_completo: 'Ana Rodriguez Arias',
  fecha_nacimiento: '1990-01-01',
  telefono: '8888-8888',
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

function crearServicio() {
  return {
    pacientes: crearRecurso({ data: [PACIENTE], pagination: { offset: 0, limit: 5, total: 1 } }),
    pacientePorId: crearRecurso<{ data: PacienteModel } | undefined>(undefined),
    filtrar: vi.fn(),
    paginar: vi.fn(),
    buscarPorId: vi.fn(),
    guardar: vi.fn(),
    eliminar: vi.fn(),
  };
}

describe('PacienteComponent', () => {
  let component: PacienteComponent;
  let fixture: ComponentFixture<PacienteComponent>;
  let srvPaciente: ReturnType<typeof crearServicio>;
  let srvDialogo: {
    alertar: ReturnType<typeof vi.fn>;
    confirmar: ReturnType<typeof vi.fn>;
    resetearPassword: ReturnType<typeof vi.fn>;
  };

  beforeEach(async () => {
    srvPaciente = crearServicio();
    srvDialogo = { alertar: vi.fn(), confirmar: vi.fn(), resetearPassword: vi.fn() };
    await TestBed.configureTestingModule({
      imports: [PacienteComponent],
      providers: [
        { provide: PacienteService, useValue: srvPaciente },
        { provide: DialogoService, useValue: srvDialogo },
        { provide: PrintService, useValue: { print: vi.fn() } },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(PacienteComponent);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('se crea y aplica el filtro inicial', () => {
    expect(component).toBeTruthy();
    expect(srvPaciente.filtrar).toHaveBeenCalledWith({ nombre: '', cedula: '' });
    expect(component.dataSource()).toEqual([PACIENTE]);
    expect(component.totalPacientes()).toBe(1);
  });

  it('no elimina si el usuario no confirma', () => {
    srvDialogo.confirmar.mockReturnValue(of(false));
    component.onDelete(PACIENTE);
    expect(srvPaciente.eliminar).not.toHaveBeenCalled();
  });

  it('elimina y recarga la tabla al confirmar', () => {
    srvDialogo.confirmar.mockReturnValue(of(true));
    srvPaciente.eliminar.mockReturnValue(of({ message: 'ok' }));
    component.onDelete(PACIENTE);
    expect(srvPaciente.eliminar).toHaveBeenCalledWith(1);
    expect(srvPaciente.pacientes.reload).toHaveBeenCalled();
  });

  it('muestra el mensaje del backend si el paciente tiene citas programadas (409)', () => {
    srvDialogo.confirmar.mockReturnValue(of(true));
    srvPaciente.eliminar.mockReturnValue(
      throwError(() => new HttpErrorResponse({ status: 409, error: { error: 'El paciente tiene citas programadas.' } })),
    );
    component.onDelete(PACIENTE);
    expect(srvDialogo.alertar).toHaveBeenCalledWith('error', 'El paciente tiene citas programadas.');
  });

  it('abre el reseteo de contraseña con el usuario del paciente', () => {
    srvDialogo.resetearPassword.mockReturnValue(of(true));
    component.onResetPassw(PACIENTE);
    expect(srvDialogo.resetearPassword).toHaveBeenCalledWith(5, 'Ana Rodriguez Arias');
  });

  it('pagina con el offset calculado', () => {
    component.onPage({ pageIndex: 2, pageSize: 10, length: 30 });
    expect(srvPaciente.paginar).toHaveBeenCalledWith(20, 10);
  });
});
