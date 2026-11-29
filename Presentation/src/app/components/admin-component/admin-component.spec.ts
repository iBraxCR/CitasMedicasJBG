import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { vi } from 'vitest';
import { AdminComponent } from './admin-component';
import { AdministradorService } from '../../shared/services/administrador-service';
import { AuthService } from '../../shared/services/auth.service';
import { DialogoService } from '../../shared/services/dialogo-service';
import { PrintService } from '../../shared/services/print.service';
import { AdministradorModel } from '../../shared/models/administrador-model';

const PROPIO: AdministradorModel = { id: 1, usuario_id: 1, nombre_completo: 'Laura Jimenez Mora', username: 'admin001' };
const OTRO: AdministradorModel = { id: 2, usuario_id: 2, nombre_completo: 'Carlos Vargas Solano', username: 'admin002' };

function crearRecurso<T>(valor: T) {
  return {
    value: signal(valor),
    isLoading: signal(false),
    status: signal('idle'),
    error: signal<unknown>(undefined),
    reload: vi.fn(),
  };
}

describe('AdminComponent', () => {
  let component: AdminComponent;
  let fixture: ComponentFixture<AdminComponent>;
  let srvAdmin: {
    administradores: ReturnType<typeof crearRecurso>;
    administradorPorId: ReturnType<typeof crearRecurso>;
    filtrar: ReturnType<typeof vi.fn>;
    paginar: ReturnType<typeof vi.fn>;
    buscarPorId: ReturnType<typeof vi.fn>;
    guardar: ReturnType<typeof vi.fn>;
    eliminar: ReturnType<typeof vi.fn>;
  };
  let srvDialogo: { alertar: ReturnType<typeof vi.fn>; confirmar: ReturnType<typeof vi.fn>; resetearPassword: ReturnType<typeof vi.fn> };

  beforeEach(async () => {
    srvAdmin = {
      administradores: crearRecurso({ data: [PROPIO, OTRO], pagination: { offset: 0, limit: 5, total: 2 } }),
      administradorPorId: crearRecurso(undefined),
      filtrar: vi.fn(),
      paginar: vi.fn(),
      buscarPorId: vi.fn(),
      guardar: vi.fn(),
      eliminar: vi.fn(),
    };
    srvDialogo = { alertar: vi.fn(), confirmar: vi.fn(), resetearPassword: vi.fn() };
    await TestBed.configureTestingModule({
      imports: [AdminComponent],
      providers: [
        { provide: AdministradorService, useValue: srvAdmin },
        { provide: AuthService, useValue: { userActualS: signal({ id: 1, rol_id: 1 }) } },
        { provide: DialogoService, useValue: srvDialogo },
        { provide: PrintService, useValue: { print: vi.fn() } },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(AdminComponent);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('se crea y conoce el usuario de la sesión', () => {
    expect(component).toBeTruthy();
    expect(component.usuarioActualId()).toBe(1);
    expect(srvAdmin.filtrar).toHaveBeenCalledWith({ nombre: '' });
  });

  it('no ofrece eliminar en la fila del propio administrativo', () => {
    const botones = (fixture.nativeElement as HTMLElement).querySelectorAll('button[aria-label="Eliminar"]');
    expect(botones.length).toBe(1);
  });

  it('elimina otro administrativo al confirmar', () => {
    srvDialogo.confirmar.mockReturnValue(of(true));
    srvAdmin.eliminar.mockReturnValue(of({ message: 'ok' }));
    component.onDelete(OTRO);
    expect(srvAdmin.eliminar).toHaveBeenCalledWith(2);
    expect(srvAdmin.administradores.reload).toHaveBeenCalled();
  });
});
