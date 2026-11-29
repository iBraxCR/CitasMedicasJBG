import { RootFieldContext, SchemaPath, validate } from '@angular/forms/signals';

/** Valida un campo de texto con una expresión regular (opcional: vacío es válido). */
export function matchesPattern(
  field: SchemaPath<string>,
  pattern: RegExp,
  message: string,
  optional = false,
) {
  return validate(field, (context: RootFieldContext<string>): { kind: string; message: string } | null => {
    const value = context.value();
    return (optional && !value) || pattern.test(value) ? null : { kind: 'pattern', message };
  });
}

/** Mismas reglas que los validadores de Business. */
export const PATRON_NOMBRE = /^[A-Za-zÑñÁÉÍÓÚáéíóú]{2,}(?: [A-Za-zÑñÁÉÍÓÚáéíóú]{2,}){1,3}$/;
export const PATRON_USERNAME = /^[a-z0-9]{8,16}$/;
export const PATRON_TELEFONO = /^[2-9][0-9]{3}-[0-9]{4}$/;
export const PATRON_CEDULA = /^(?:[1-9][0-9]{8}|5[0-9]{11})$/;
export const PATRON_PASSWORD_FUERTE = /^(?=.*\d)(?=.*[a-z])(?=.*[A-Z])(?=.*[#$@*])[\s\S]{8,16}$/;
