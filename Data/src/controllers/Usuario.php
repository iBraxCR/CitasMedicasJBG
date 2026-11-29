<?php

namespace App\controllers;

use App\Models\User;
use Psr\Http\Message\ResponseInterface as Response;
use Psr\Http\Message\ServerRequestInterface as Request;
use Psr\Container\ContainerInterface;

class Usuario {
    private ContainerInterface $container;

    public function __construct(ContainerInterface $c) {
        $this->container = $c;
    }

    // devuelve el medico_id, paciente_id o administrador_id que tiene el usuario
    public function perfil(Request $request, Response $response, array $args): Response {
        $eloquent = $this->container->get('eloquent');
        $usuario = User::find($args['id'] ?? 0);

        if ($usuario === null) {
            return $this->json($response, ['error' => 'Usuario no encontrado.'], 404);
        }

        $perfil = [
            'usuario_id' => $usuario->id,
            'username' => $usuario->username,
            'rol_id' => $usuario->rol_id,
            'medico_id' => $eloquent->table('medicos')->where('usuario_id', $usuario->id)->value('id'),
            'paciente_id' => $eloquent->table('pacientes')->where('usuario_id', $usuario->id)->value('id'),
            'administrador_id' => $eloquent->table('administradores')->where('usuario_id', $usuario->id)->value('id'),
        ];

        return $this->json($response, ['data' => $perfil], 200);
    }

    // cambio de la contraseña propia, primero se revisa la actual
    public function changePassword(Request $request, Response $response, array $args): Response {
        $this->container->get('eloquent');
        $usuario = User::find($args['id'] ?? 0);

        if ($usuario === null) {
            return $this->json($response, ['error' => 'Usuario no encontrado.'], 404);
        }

        $data = $request->getParsedBody();
        $data = is_array($data) ? $data : [];
        $actual = (string) ($data['actual'] ?? '');
        $nueva = (string) ($data['nueva'] ?? '');

        if (mb_strlen($nueva) < 8) {
            return $this->json($response, ['errors' => ['nueva' => 'Debe tener al menos 8 caracteres.']], 422);
        }
        if (!password_verify($actual, $usuario->password)) {
            return $this->json($response, ['error' => 'La contraseña actual no es correcta.'], 422);
        }
        if (password_verify($nueva, $usuario->password)) {
            return $this->json($response, ['error' => 'La contraseña nueva debe ser distinta de la actual.'], 422);
        }

        $usuario->password = password_hash($nueva, PASSWORD_DEFAULT);
        $usuario->save();

        return $this->json($response, ['message' => 'Contraseña actualizada correctamente'], 200);
    }

    // el admin le pone una contraseña temporal a otro usuario
    public function resetPassword(Request $request, Response $response, array $args): Response {
        $this->container->get('eloquent');
        $usuario = User::find($args['id'] ?? 0);

        if ($usuario === null) {
            return $this->json($response, ['error' => 'Usuario no encontrado.'], 404);
        }

        $data = $request->getParsedBody();
        $data = is_array($data) ? $data : [];
        $password = (string) ($data['password'] ?? '');

        if (mb_strlen($password) < 8) {
            return $this->json($response, ['errors' => ['password' => 'Debe tener al menos 8 caracteres.']], 422);
        }

        $usuario->password = password_hash($password, PASSWORD_DEFAULT);
        $usuario->save();

        return $this->json($response, ['message' => 'Contraseña reseteada correctamente'], 200);
    }

    private function json(Response $response, array $payload, int $status): Response {
        $response->getBody()->write(json_encode(
            $payload,
            JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR
        ));

        return $response
            ->withHeader('Content-Type', 'application/json; charset=utf-8')
            ->withStatus($status);
    }
}
