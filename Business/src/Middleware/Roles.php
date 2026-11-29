<?php

declare(strict_types=1);

namespace App\Middleware;

/** Roles del sistema (tabla roles). Deben coincidir con rol_id del token JWT. */
final class Roles
{
    public const ADMIN = 1;
    public const MEDICO = 2;
    public const PACIENTE = 3;

    public const TODOS = [self::ADMIN, self::MEDICO, self::PACIENTE];
}
