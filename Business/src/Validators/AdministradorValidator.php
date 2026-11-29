<?php
declare (strict_types=1);

namespace App\Validators;

use Respect\Validation\ValidatorBuilder as v;

final class AdministradorValidator {
    private function reglas(): array {
        return [
            'nombre_completo' => [
                'regla' => v::stringType()
                    ->notBlank()
                    ->length(v::between(11, 150))
                    ->regex('/^[A-Za-zÑñÁÉÍÓÚáéíóú]{2,}(?: [A-Za-zÑñÁÉÍÓÚáéíóú]{2,}){1,3}$/u'),
                'mensaje' => 'El nombre completo es obligatorio y debe tener entre 11 y 150 caracteres, solo letras y espacios.',
            ],
            'username' => [
                'regla' => v::stringType()
                    ->notBlank()
                    ->length(v::between(8, 16))
                    ->regex('/^[a-z0-9]{8,16}$/'),
                'mensaje' => 'El username es obligatorio, debe tener entre 8 y 16 caracteres y solo letras minúsculas y números.',
            ],
            'password' => [
                'regla' => v::stringType()
                    ->notBlank()
                    ->length(v::between(8, 64)),
                'mensaje' => 'La contraseña es obligatoria y debe tener entre 8 y 64 caracteres.',
            ],
        ];
    }

    /** Al crear se exigen nombre, username y contraseña. */
    public function validate(array $data): array {
        return $this->validarCampos($data, array_keys($this->reglas()));
    }

    /** Al modificar se exigen nombre y username; la contraseña se cambia con el reseteo. */
    public function validateUpdate(array $data): array {
        $errores = [];
        if (array_key_exists('password', $data)) {
            $errores['password'] = 'La contraseña no se modifica aquí; use la opción de resetear contraseña.';
        }
        return $errores + $this->validarCampos($data, ['nombre_completo', 'username']);
    }

    private function validarCampos(array $data, array $campos): array {
        $errores = [];
        $reglas = $this->reglas();

        foreach ($campos as $campo) {
            $valor = $data[$campo] ?? null;
            if ($reglas[$campo]['regla']->validate($valor)->hasFailed()) {
                $errores[$campo] = $reglas[$campo]['mensaje'];
            }
        }

        return $errores;
    }
}
