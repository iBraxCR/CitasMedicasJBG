<?php

declare(strict_types=1);

namespace App\controllers;

use App\Middleware\TokenUser;
use App\Services\DataService;
use App\Validators\AdministradorValidator;
use Psr\Container\ContainerInterface;
use Psr\Http\Message\ResponseInterface as Response;
use Psr\Http\Message\ServerRequestInterface as Request;

/** CRUD de administrativos (solo rol Admin, ver routes.php). */
final class Administrador
{
    use ApiResponses;

    public function __construct(private ContainerInterface $container) {}

    public function read(Request $request, Response $response, array $args): Response
    {
        $path = isset($args['id']) ? 'administradores/' . rawurlencode((string) $args['id']) : 'administradores';
        return $this->callData($response, fn () => $this->proxy($response, $this->data()->get($path)));
    }

    public function filter(Request $request, Response $response, array $args): Response
    {
        $path = 'administradores/filter/' . rawurlencode((string) $args['offset']) . '/' . rawurlencode((string) $args['limit']);
        return $this->callData(
            $response,
            fn () => $this->proxy($response, $this->data()->get($path, $request->getQueryParams()))
        );
    }

    public function create(Request $request, Response $response, array $args): Response
    {
        $data = $this->readJson($request);
        if ($data === null) {
            return $this->invalidBody($response);
        }

        $errors = (new AdministradorValidator())->validate($data);
        if ($errors !== []) {
            return $this->json($response, ['errors' => $errors], 422);
        }

        $body = json_encode($this->only($data, ['nombre_completo', 'username', 'password']), JSON_THROW_ON_ERROR);
        return $this->callData($response, fn () => $this->proxy($response, $this->data()->post('administradores', $body)));
    }

    public function update(Request $request, Response $response, array $args): Response
    {
        $data = $this->readJson($request);
        if ($data === null) {
            return $this->invalidBody($response);
        }

        $errors = (new AdministradorValidator())->validateUpdate($data);
        if ($errors !== []) {
            return $this->json($response, ['errors' => $errors], 422);
        }

        $body = json_encode($this->only($data, ['nombre_completo', 'username']), JSON_THROW_ON_ERROR);
        $path = 'administradores/' . rawurlencode((string) $args['id']);
        return $this->callData($response, fn () => $this->proxy($response, $this->data()->put($path, $body)));
    }

    /** Elimina el administrativo y su usuario. Un administrativo no puede eliminarse a sí mismo. */
    public function delete(Request $request, Response $response, array $args): Response
    {
        $path = 'administradores/' . rawurlencode((string) $args['id']);

        return $this->callData($response, function () use ($request, $response, $path): Response {
            $upstream = $this->data()->get($path);
            $admin = json_decode((string) $upstream->getBody(), true)['data'] ?? null;
            if ($upstream->getStatusCode() !== 200 || !is_array($admin)) {
                return $this->proxy($response, $upstream);
            }

            $user = $request->getAttribute(TokenUser::class) ?? TokenUser::fromRequest($request);
            if ((int) $admin['usuario_id'] === $user?->id) {
                return $this->json($response, ['error' => 'No puede eliminar su propio usuario administrativo.'], 403);
            }

            return $this->proxy($response, $this->data()->delete($path));
        });
    }

    private function only(array $data, array $fields): array
    {
        return array_intersect_key($data, array_flip($fields));
    }

    private function data(): DataService
    {
        return $this->container->get(DataService::class);
    }
}
