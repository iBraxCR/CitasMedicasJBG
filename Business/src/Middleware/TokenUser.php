<?php

declare(strict_types=1);

namespace App\Middleware;

use Psr\Http\Message\ServerRequestInterface as Request;

/** Usuario autenticado, tomado de los claims del token JWT (sub y rol_id). */
final class TokenUser
{
    public function __construct(
        public readonly int $id,
        public readonly int $rolId,
    ) {}

    public static function fromRequest(Request $request): ?self
    {
        $claims = $request->getAttribute('token');
        if (is_object($claims)) {
            $claims = (array) $claims;
        }
        if (!is_array($claims) || !isset($claims['sub'], $claims['rol_id'])) {
            return null;
        }

        return new self((int) $claims['sub'], (int) $claims['rol_id']);
    }

    public function isAdmin(): bool
    {
        return $this->rolId === Roles::ADMIN;
    }

    public function isMedico(): bool
    {
        return $this->rolId === Roles::MEDICO;
    }

    public function isPaciente(): bool
    {
        return $this->rolId === Roles::PACIENTE;
    }
}
