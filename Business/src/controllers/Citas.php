<?php

declare(strict_types=1);

namespace App\controllers;

use App\Middleware\TokenUser;
use App\Services\DataService;
use App\Validators\CitasValidator;
use Psr\Container\ContainerInterface;
use Psr\Http\Message\ResponseInterface as Response;
use Psr\Http\Message\ServerRequestInterface as Request;

/**
 * Gestión de citas. Los roles permitidos por endpoint se aplican con RoleMiddleware (routes.php);
 * aquí se verifican la pertenencia de las citas y las reglas de negocio RN-01 a RN-08.
 */
final class Citas
{
    use ApiResponses;

    private const MSG_SIN_PERMISO = 'No tiene permiso para acceder a esta cita.';

    public function __construct(private ContainerInterface $container)
    {
    }

    public function filter(Request $request, Response $response, array $args): Response
    {
        $validator = new CitasValidator();
        $params = $request->getQueryParams();
        $errors = $this->paginationErrors($args) + $validator->validateFilter($params);
        if ($errors !== []) {
            return $this->json($response, ['errors' => $errors], 422);
        }

        $path = 'citas/filter/' . rawurlencode((string) $args['offset']) . '/' . rawurlencode((string) $args['limit']);
        return $this->callData($response, fn () => $this->proxy($response, $this->data()->get($path, $params)));
    }

    /** Citas del usuario del token: el médico ve las suyas y el paciente las suyas. */
    public function misCitas(Request $request, Response $response, array $args): Response
    {
        return $this->callData($response, function () use ($request, $response): Response {
            $user = $this->user($request);
            $perfil = $this->perfil($user);
            $path = $user->isMedico()
                ? 'citas/medico/' . (int) ($perfil['medico_id'] ?? 0)
                : 'citas/paciente/' . (int) ($perfil['paciente_id'] ?? 0);

            if (($user->isMedico() && empty($perfil['medico_id'])) || ($user->isPaciente() && empty($perfil['paciente_id']))) {
                return $this->json($response, ['data' => []], 200);
            }
            return $this->proxy($response, $this->data()->get($path));
        });
    }

    public function readPaciente(Request $request, Response $response, array $args): Response
    {
        return $this->readByOwner($request, $response, $args['id'] ?? null, 'paciente_id', 'citas/paciente/');
    }

    public function readMedico(Request $request, Response $response, array $args): Response
    {
        return $this->readByOwner($request, $response, $args['id'] ?? null, 'medico_id', 'citas/medico/');
    }

    public function create(Request $request, Response $response, array $args): Response
    {
        $data = $this->readJson($request);
        if ($data === null) {
            return $this->invalidBody($response);
        }

        $errors = (new CitasValidator())->validateCreate($data);
        if ($errors !== []) {
            return $this->json($response, ['errors' => $errors], 422);
        }

        $body = json_encode($this->normalize($data), JSON_THROW_ON_ERROR);
        return $this->callData($response, fn () => $this->proxy($response, $this->data()->post('citas', $body)));
    }

    public function update(Request $request, Response $response, array $args): Response
    {
        $validator = new CitasValidator();
        $id = $args['id'] ?? null;
        $data = $this->readJson($request);
        if ($data === null) {
            return $this->invalidBody($response);
        }

        $errors = $validator->validateId($id) + $validator->validateUpdate($data);
        if ($errors !== []) {
            return $this->json($response, ['errors' => $errors], 422);
        }

        return $this->callData($response, function () use ($response, $validator, $id, $data): Response {
            [$cita, $error] = $this->fetchCita($response, $id);
            if ($error !== null) {
                return $error;
            }
            $conflicto = $validator->checkModificable($cita);
            if ($conflicto !== null) {
                return $this->json($response, ['error' => $conflicto], 409);
            }

            $body = json_encode($this->normalize($data), JSON_THROW_ON_ERROR);
            return $this->proxy($response, $this->data()->put('citas/' . (int) $id, $body));
        });
    }

    /** RF-02: el Admin cancela cualquier cita Programada; el Paciente solo las suyas y con anticipación. */
    public function cancel(Request $request, Response $response, array $args): Response
    {
        $validator = new CitasValidator();
        $id = $args['id'] ?? null;
        $errors = $validator->validateId($id);
        if ($errors !== []) {
            return $this->json($response, ['errors' => $errors], 422);
        }

        return $this->callData($response, function () use ($request, $response, $validator, $id): Response {
            $user = $this->user($request);
            [$cita, $error] = $this->fetchCita($response, $id);
            if ($error !== null) {
                return $error;
            }

            $horasMinimas = null;
            if ($user->isPaciente()) {
                if (!$this->isOwner($user, $cita)) {
                    return $this->json($response, ['error' => 'Solo puede cancelar sus propias citas.'], 403);
                }
                $horasMinimas = $this->container->get('config')->horas_min_cancelacion;
            }

            $conflicto = $validator->checkCancelacion($cita, $horasMinimas);
            if ($conflicto !== null) {
                return $this->json($response, ['error' => $conflicto], 409);
            }
            return $this->proxy($response, $this->data()->patch('citas/cancel/' . (int) $id));
        });
    }

    /** El Admin cambia a Completada o Cancelada; el Médico solo marca como Completada sus citas. */
    public function updateEstado(Request $request, Response $response, array $args): Response
    {
        $validator = new CitasValidator();
        $id = $args['id'] ?? null;
        $data = $this->readJson($request);
        if ($data === null) {
            return $this->invalidBody($response);
        }

        $errors = $validator->validateId($id) + $validator->validateEstado($data);
        if ($errors !== []) {
            return $this->json($response, ['errors' => $errors], 422);
        }

        return $this->callData($response, function () use ($request, $response, $validator, $id, $data): Response {
            $user = $this->user($request);
            $estado = (string) $data['estado'];
            if ($user->isMedico() && $estado !== CitasValidator::COMPLETADA) {
                return $this->json($response, ['error' => 'El médico solo puede marcar la cita como atendida (Completada).'], 403);
            }

            [$cita, $error] = $this->fetchCita($response, $id);
            if ($error !== null) {
                return $error;
            }
            if ($user->isMedico() && !$this->isOwner($user, $cita)) {
                return $this->json($response, ['error' => self::MSG_SIN_PERMISO], 403);
            }

            $conflicto = $estado === CitasValidator::COMPLETADA
                ? $validator->checkCompletar($cita)
                : $validator->checkCancelacion($cita);
            if ($conflicto !== null) {
                return $this->json($response, ['error' => $conflicto], 409);
            }

            $body = json_encode(['estado' => $estado], JSON_THROW_ON_ERROR);
            return $this->proxy($response, $this->data()->patch('citas/estado/' . (int) $id, $body));
        });
    }

    /** RN-07: solo se eliminan citas Canceladas. */
    public function delete(Request $request, Response $response, array $args): Response
    {
        $validator = new CitasValidator();
        $id = $args['id'] ?? null;
        $errors = $validator->validateId($id);
        if ($errors !== []) {
            return $this->json($response, ['errors' => $errors], 422);
        }

        return $this->callData($response, function () use ($response, $validator, $id): Response {
            [$cita, $error] = $this->fetchCita($response, $id);
            if ($error !== null) {
                return $error;
            }
            $conflicto = $validator->checkEliminable($cita);
            if ($conflicto !== null) {
                return $this->json($response, ['error' => $conflicto], 409);
            }
            return $this->proxy($response, $this->data()->delete('citas/' . (int) $id));
        });
    }

    /** Admin consulta cualquier agenda; Médico y Paciente solo la propia (aunque cambien el id de la URL). */
    private function readByOwner(Request $request, Response $response, mixed $id, string $field, string $path): Response
    {
        $errors = (new CitasValidator())->validateId($id, $field);
        if ($errors !== []) {
            return $this->json($response, ['errors' => $errors], 422);
        }

        return $this->callData($response, function () use ($request, $response, $id, $field, $path): Response {
            $user = $this->user($request);
            if (!$user->isAdmin()) {
                $perfil = $this->perfil($user);
                if ((int) ($perfil[$field] ?? 0) !== (int) $id) {
                    return $this->json($response, ['error' => 'Solo puede consultar sus propias citas.'], 403);
                }
            }
            return $this->proxy($response, $this->data()->get($path . (int) $id));
        });
    }

    /** @return array{0: array|null, 1: Response|null} la cita o la respuesta de error (404/502...) */
    private function fetchCita(Response $response, mixed $id): array
    {
        $upstream = $this->data()->get('citas/' . (int) $id);
        $payload = json_decode((string) $upstream->getBody(), true);
        if ($upstream->getStatusCode() !== 200 || !is_array($payload['data'] ?? null)) {
            return [null, $this->proxy($response, $upstream)];
        }
        return [$payload['data'], null];
    }

    /** Médico dueño: la cita es de su medico_id. Paciente dueño: la cita es de su paciente_id. */
    private function isOwner(TokenUser $user, array $cita): bool
    {
        $perfil = $this->perfil($user);
        if ($user->isMedico()) {
            return !empty($perfil['medico_id']) && (int) $perfil['medico_id'] === (int) ($cita['medico_id'] ?? 0);
        }
        if ($user->isPaciente()) {
            return !empty($perfil['paciente_id']) && (int) $perfil['paciente_id'] === (int) ($cita['paciente_id'] ?? 0);
        }
        return $user->isAdmin();
    }

    /** Resuelve medico_id / paciente_id del usuario del token (tablas vinculadas por usuario_id). */
    private function perfil(TokenUser $user): array
    {
        $upstream = $this->data()->get('usuarios/' . $user->id . '/perfil');
        $payload = json_decode((string) $upstream->getBody(), true);
        return is_array($payload['data'] ?? null) ? $payload['data'] : [];
    }

    private function paginationErrors(array $args): array
    {
        $offset = filter_var($args['offset'] ?? null, FILTER_VALIDATE_INT);
        $limit = filter_var($args['limit'] ?? null, FILTER_VALIDATE_INT);
        if ($offset === false || $offset < 0 || $limit === false || $limit < 1 || $limit > 100) {
            return ['paginacion' => 'El offset debe ser mayor o igual a 0 y el límite debe estar entre 1 y 100.'];
        }
        return [];
    }

    private function normalize(array $data): array
    {
        foreach (['paciente_id', 'medico_id'] as $field) {
            if (array_key_exists($field, $data)) {
                $data[$field] = (int) $data[$field];
            }
        }

        if (array_key_exists('fecha_hora', $data)) {
            $data['fecha_hora'] = trim($data['fecha_hora']);
        }
        if (isset($data['motivo'])) {
            $data['motivo'] = trim($data['motivo']);
            if ($data['motivo'] === '') {
                $data['motivo'] = null;
            }
        }

        return $data;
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
