import { computed, signal } from '@angular/core';
import { ultimoValor, valorSeguro } from './recurso';

/** Igual que httpResource: value() lanza una excepción mientras el recurso está en error. */
function crearRecurso() {
  const dato = signal<string | undefined>(undefined);
  const error = signal<unknown>(undefined);
  const value = computed(() => {
    if (error()) {
      throw new Error('Resource is currently in an error state');
    }
    return dato();
  });
  return { dato, error, value };
}

describe('recurso', () => {
  it('valorSeguro no lanza cuando el recurso está en error', () => {
    const recurso = crearRecurso();
    recurso.error.set(new Error('422'));
    expect(valorSeguro(recurso)).toBeUndefined();
  });

  it('ultimoValor conserva el dato anterior mientras carga o si falla', () => {
    const recurso = crearRecurso();
    const ultimo = ultimoValor(recurso);
    recurso.dato.set('a');
    expect(ultimo()).toBe('a');

    recurso.dato.set(undefined);
    expect(ultimo()).toBe('a');

    recurso.error.set(new Error('422'));
    expect(ultimo()).toBe('a');

    recurso.error.set(undefined);
    recurso.dato.set('b');
    expect(ultimo()).toBe('b');
  });
});
