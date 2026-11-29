<?php

declare(strict_types=1);

namespace App\Middleware;

use Psr\Http\Message\ResponseInterface as Response;
use Psr\Http\Message\ServerRequestInterface as Request;
use Psr\Http\Server\MiddlewareInterface;
use Psr\Http\Server\RequestHandlerInterface;
use Slim\Psr7\Response as SlimResponse;

/**
 * Rechaza con 403 las peticiones cuyo rol (rol_id del token) no esté entre los permitidos.
 * Se agrega por ruta o por grupo: ->add(new RoleMiddleware([Roles::ADMIN])).
 * La pertenencia de los datos (sus citas) se verifica en cada controlador.
 */
final class RoleMiddleware implements MiddlewareInterface
{
    /** @param int[] $allowedRoles */
    public function __construct(private readonly array $allowedRoles) {}

    public function process(Request $request, RequestHandlerInterface $handler): Response
    {
        $user = TokenUser::fromRequest($request);
        if ($user === null) {
            return self::error(401, 'Token inválido o ausente.');
        }
        if (!in_array($user->rolId, $this->allowedRoles, true)) {
            return self::error(403, 'No tiene permiso para realizar esta operación.');
        }

        return $handler->handle($request->withAttribute(TokenUser::class, $user));
    }

    private static function error(int $status, string $message): Response
    {
        $response = new SlimResponse($status);
        $response->getBody()->write(json_encode(['error' => $message], JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR));
        return $response->withHeader('Content-Type', 'application/json; charset=utf-8');
    }
}
