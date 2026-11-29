<?php

declare(strict_types=1);

namespace App\controllers;

use App\Middleware\TokenUser;
use App\Services\DataService;
use App\Validators\PasswordValidator;
use Psr\Container\ContainerInterface;
use Psr\Http\Message\ResponseInterface as Response;
use Psr\Http\Message\ServerRequestInterface as Request;

/**
 * Contraseñas. Las rutas están bajo /api/usuarios (no /api/auth) para que pasen por la validación JWT.
 * Las respuestas nunca incluyen la contraseña ni su hash.
 */
final class Usuario
{
    use ApiResponses;

    public function __construct(private ContainerInterface $container) {}

    /** Cambio de la contraseña propia: el usuario sale del token (sub), nunca del cliente. */
    public function changePassword(Request $request, Response $response, array $args): Response
    {
        $data = $this->readJson($request);
        if ($data === null) {
            return $this->invalidBody($response);
        }

        $errors = (new PasswordValidator())->validateChange($data);
        if ($errors !== []) {
            return $this->json($response, ['errors' => $errors], 422);
        }

        $user = $this->user($request);
        $body = json_encode(['actual' => $data['actual'], 'nueva' => $data['nueva']], JSON_THROW_ON_ERROR);
        return $this->callData(
            $response,
            fn () => $this->proxy($response, $this->data()->patch('usuarios/password/' . $user->id, $body))
        );
    }

    /** El Admin asigna una contraseña temporal a otro usuario (médico, paciente o administrativo). */
    public function resetPassword(Request $request, Response $response, array $args): Response
    {
        $id = filter_var($args['id'] ?? null, FILTER_VALIDATE_INT);
        if ($id === false || $id < 1) {
            return $this->json($response, ['errors' => ['id' => 'Debe ser un entero positivo.']], 422);
        }
        if ($id === $this->user($request)->id) {
            return $this->json($response, [
                'error' => 'No puede resetear su propia contraseña; use la opción Cambiar contraseña.',
            ], 403);
        }

        $data = $this->readJson($request);
        if ($data === null) {
            return $this->invalidBody($response);
        }

        $errors = (new PasswordValidator())->validateReset($data);
        if ($errors !== []) {
            return $this->json($response, ['errors' => $errors], 422);
        }

        $body = json_encode(['password' => $data['password']], JSON_THROW_ON_ERROR);
        return $this->callData(
            $response,
            fn () => $this->proxy($response, $this->data()->patch('usuarios/reset-password/' . $id, $body))
        );
    }

    private function user(Request $request): TokenUser
    {
        return $request->getAttribute(TokenUser::class) ?? TokenUser::fromRequest($request);
    }

    private function data(): DataService
    {
        return $this->container->get(DataService::class);
    }
}
