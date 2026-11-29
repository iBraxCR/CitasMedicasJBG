<?php
declare (strict_types=1);

namespace App\Validators;

use Respect\Validation\ValidatorBuilder as v;

final class PasswordValidator {
    private const MSG_LONGITUD = 'Debe tener entre 8 y 64 caracteres.';

    private function reglaPassword() {
        return v::stringType()->notBlank()->length(v::between(8, 64));
    }

    /** Cambio de la contraseña propia: actual, nueva y confirmación. */
    public function validateChange(array $data): array {
        $errores = [];
        $actual = $data['actual'] ?? null;
        $nueva = $data['nueva'] ?? null;
        $confirmacion = $data['confirmacion'] ?? null;

        if (v::stringType()->notBlank()->validate($actual)->hasFailed()) {
            $errores['actual'] = 'La contraseña actual es obligatoria.';
        }
        if ($this->reglaPassword()->validate($nueva)->hasFailed()) {
            $errores['nueva'] = 'La nueva contraseña ' . lcfirst(self::MSG_LONGITUD);
        } elseif ($nueva === $actual) {
            $errores['nueva'] = 'La nueva contraseña debe ser distinta de la actual.';
        }
        if (!is_string($confirmacion) || $confirmacion !== $nueva) {
            $errores['confirmacion'] = 'La confirmación no coincide con la nueva contraseña.';
        }

        return $errores;
    }

    /** Reseteo por el Admin: contraseña temporal. */
    public function validateReset(array $data): array {
        if ($this->reglaPassword()->validate($data['password'] ?? null)->hasFailed()) {
            return ['password' => 'La contraseña temporal ' . lcfirst(self::MSG_LONGITUD)];
        }

        return [];
    }
}
