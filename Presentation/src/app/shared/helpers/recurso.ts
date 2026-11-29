import { linkedSignal, Signal } from '@angular/core';

interface RecursoLegible<T> {
  value: Signal<T | undefined>;
  error: Signal<unknown>;
}

/** value() lanza una excepción si el recurso está en error: aquí se devuelve undefined. */
export function valorSeguro<T>(recurso: RecursoLegible<T>): T | undefined {
  return recurso.error() ? undefined : recurso.value();
}

/** Último valor recibido: se conserva mientras carga o si falla, para que la tabla no parpadee. */
export function ultimoValor<T>(recurso: RecursoLegible<T>): Signal<T | undefined> {
  return linkedSignal<T | undefined, T | undefined>({
    source: () => valorSeguro(recurso),
    computation: (valor, previo) => valor ?? previo?.value,
  });
}
