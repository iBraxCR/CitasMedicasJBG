<?php

declare(strict_types=1);

namespace App\controllers;

use Illuminate\Database\QueryException;
use App\Models\CitasModel;
use Psr\Container\ContainerInterface;
use Psr\Http\Message\ResponseInterface as Response;
use Psr\Http\Message\ServerRequestInterface as Request;

class Citas
{
    private const PROGRAMADA = 'Programada';
    private const COMPLETADA = 'Completada';
    private const CANCELADA = 'Cancelada';

    private const MSG_MEDICO_OCUPADO = 'El médico ya tiene una cita programada en ese horario.';
    private const MSG_PACIENTE_OCUPADO = 'El paciente ya tiene una cita programada en ese horario.';
    private const MSG_NO_ENCONTRADA = 'Cita no encontrada.';

    public function __construct(private ContainerInterface $container)   {  }

    public function read(Request $request, Response $response, array $args): Response
    {
        $this->container->get('eloquent');
        $cita = $this->baseQuery()->where('citas.id', $args['id'] ?? 0)->first();
        if ($cita === null) {
            return $this->json($response, ['error' => self::MSG_NO_ENCONTRADA], 404);
        }
        return $this->json($response, ['data' => $cita->toArray()], 200);
    }

    public function filter(Request $request, Response $response, array $args): Response
    {
        $this->container->get('eloquent');

        $offset = filter_var($args['offset'] ?? 0, FILTER_VALIDATE_INT);
        $limit = filter_var($args['limit'] ?? 20, FILTER_VALIDATE_INT);
        if ($offset === false || $offset < 0 || $limit === false || $limit < 1 || $limit > 100) {
            return $this->json($response, [
                'error' => 'El offset debe ser mayor o igual a 0 y el límite debe estar entre 1 y 100.',
            ], 422);
        }

        $params = $request->getQueryParams();
        $estado = trim((string) ($params['estado'] ?? ''));
        $medicoId = trim((string) ($params['medico_id'] ?? ''));
        $pacienteId = trim((string) ($params['paciente_id'] ?? ''));
        $desde = trim((string) ($params['desde'] ?? ''));
        $hasta = trim((string) ($params['hasta'] ?? ''));

        $query = $this->baseQuery();
        if ($estado !== '') {
            $query->where('citas.estado', $estado);
        }
        if ($medicoId !== '') {
            $query->where('citas.medico_id', (int) $medicoId);
        }
        if ($pacienteId !== '') {
            $query->where('citas.paciente_id', (int) $pacienteId);
        }
        if ($desde !== '') {
            $query->where('citas.fecha_hora', '>=', $desde . ' 00:00:00');
        }
        if ($hasta !== '') {
            $query->where('citas.fecha_hora', '<=', $hasta . ' 23:59:59');
        }

        $total = (clone $query)->count('citas.id');
        $citas = $query
            ->orderBy('citas.fecha_hora', 'desc')
            ->offset($offset)
            ->limit($limit)
            ->get()
            ->toArray();

        return $this->json($response, [
            'data' => $citas,
            'pagination' => [
                'offset' => $offset,
                'limit' => $limit,
                'total' => $total,
            ],
        ], 200);
    }

    public function create(Request $request, Response $response, array $args): Response
    {
        $eloquent = $this->container->get('eloquent');
        $data = $request->getParsedBody();
        $data = is_array($data) ? $data : [];

        $patientId = $data['paciente_id'] ?? null;
        $doctorId = $data['medico_id'] ?? null;
        $dateTime = trim((string) ($data['fecha_hora'] ?? ''));
        $reason = isset($data['motivo']) ? trim((string) $data['motivo']) : null;
        if ($reason !== null && $reason === '') {
            $reason = null;
        }

        try {
            $eloquent->connection()->statement(
                'CALL sp_crear_cita(?, ?, ?, ?, @resultado)',
                [$patientId, $doctorId, $dateTime, $reason]
            );
            $result = $eloquent->connection()->selectOne('SELECT @resultado AS resultado');
            $message = (string) ($result->resultado ?? '');
        } catch (QueryException $exception) {
            $duplicate = $this->duplicateMessage($exception);
            if ($duplicate !== null) {
                return $this->json($response, ['error' => $duplicate], 409);
            }
            return $this->json($response, [
                'error' => 'No fue posible agendar la cita. Verifique que el paciente y el médico existan.',
            ], 422);
        }

        if (str_starts_with($message, 'Error:')) {
            return $this->json($response, ['error' => trim(substr($message, strlen('Error:')))], 409);
        }

        return $this->json($response, ['message' => $message], 201);
    }

    public function readPaciente(Request $request, Response $response, array $args): Response
    {
        return $this->callProcedure($response, 'CALL sp_obtener_citas_paciente(?)', $args['id'] ?? null);
    }

    public function readMedico(Request $request, Response $response, array $args): Response
    {
        return $this->callProcedure($response, 'CALL sp_obtener_citas_medico(?)', $args['id'] ?? null);
    }

    public function update(Request $request, Response $response, array $args): Response
    {
        $this->container->get('eloquent');
        $cita = CitasModel::find($args['id'] ?? null);
        if ($cita === null) {
            return $this->json($response, ['error' => self::MSG_NO_ENCONTRADA], 404);
        }
        // RN-04: solo las citas Programada se modifican
        if ($cita->estado !== self::PROGRAMADA) {
            return $this->json($response, ['error' => "La cita está {$cita->estado} y no se puede modificar."], 409);
        }

        $data = $request->getParsedBody();
        $data = is_array($data) ? $data : [];
        $changes = array_intersect_key($data, array_flip(['paciente_id', 'medico_id', 'fecha_hora', 'motivo']));

        $updatedDoctorId = $changes['medico_id'] ?? $cita->medico_id;
        $updatedPatientId = $changes['paciente_id'] ?? $cita->paciente_id;
        $updatedDateTime = $changes['fecha_hora'] ?? $cita->fecha_hora;

        if ($this->slotTaken('medico_id', $updatedDoctorId, $updatedDateTime, $cita->id)) {
            return $this->json($response, ['error' => self::MSG_MEDICO_OCUPADO], 409);
        }
        if ($this->slotTaken('paciente_id', $updatedPatientId, $updatedDateTime, $cita->id)) {
            return $this->json($response, ['error' => self::MSG_PACIENTE_OCUPADO], 409);
        }

        try {
            $cita->fill($changes);
            $cita->save();
        } catch (QueryException $exception) {
            $duplicate = $this->duplicateMessage($exception);
            if ($duplicate !== null) {
                return $this->json($response, ['error' => $duplicate], 409);
            }
            return $this->json($response, [
                'error' => 'No fue posible actualizar la cita. Verifique que el paciente y el médico existan.',
            ], 422);
        }

        return $this->json($response, ['data' => $cita->toArray()], 200);
    }

    public function cancel(Request $request, Response $response, array $args): Response
    {
        return $this->changeState($response, $args['id'] ?? null, self::CANCELADA);
    }

    public function updateEstado(Request $request, Response $response, array $args): Response
    {
        $data = $request->getParsedBody();
        $estado = is_array($data) ? (string) ($data['estado'] ?? '') : '';
        if (!in_array($estado, [self::COMPLETADA, self::CANCELADA], true)) {
            return $this->json($response, ['errors' => ['estado' => 'El estado debe ser Completada o Cancelada.']], 422);
        }
        return $this->changeState($response, $args['id'] ?? null, $estado);
    }

    public function delete(Request $request, Response $response, array $args): Response
    {
        $this->container->get('eloquent');
        $cita = CitasModel::find($args['id'] ?? null);
        if ($cita === null) {
            return $this->json($response, ['error' => self::MSG_NO_ENCONTRADA], 404);
        }
        // RN-07: solo se eliminan citas Canceladas; las Completadas son historial
        if ($cita->estado !== self::CANCELADA) {
            return $this->json($response, [
                'error' => "Solo se pueden eliminar citas Canceladas (esta cita está {$cita->estado}).",
            ], 409);
        }
        $cita->delete();
        return $this->json($response, ['message' => 'Cita eliminada exitosamente.'], 200);
    }

    // RN-04: una cita Cancelada o Completada no cambia de estado
    private function changeState(Response $response, mixed $id, string $estado): Response
    {
        $this->container->get('eloquent');
        $cita = CitasModel::find($id);
        if ($cita === null) {
            return $this->json($response, ['error' => self::MSG_NO_ENCONTRADA], 404);
        }
        if ($cita->estado !== self::PROGRAMADA) {
            return $this->json($response, ['error' => "La cita ya está {$cita->estado} y no puede cambiar de estado."], 409);
        }
        $cita->estado = $estado;
        $cita->save();
        return $this->json($response, ['data' => $cita->toArray()], 200);
    }

    private function callProcedure(Response $response, string $sql, mixed $id): Response
    {
        $eloquent = $this->container->get('eloquent');
        $citas = $eloquent->connection()->select($sql, [$id]);
        // Una lista vacía es una respuesta válida (200), no un recurso inexistente
        return $this->json($response, ['data' => $citas], 200);
    }

    private function baseQuery()
    {
        return CitasModel::query()
            ->select([
                'citas.id',
                'citas.paciente_id',
                'citas.medico_id',
                'citas.fecha_hora',
                'citas.estado',
                'citas.motivo',
                'pacientes.nombre_completo as paciente',
                'pacientes.cedula as paciente_cedula',
                'medicos.nombre_completo as medico',
                'especialidades.nombre as especialidad',
            ])
            ->join('pacientes', 'citas.paciente_id', '=', 'pacientes.id')
            ->join('medicos', 'citas.medico_id', '=', 'medicos.id')
            ->join('especialidades', 'medicos.especialidad_id', '=', 'especialidades.id');
    }

    private function slotTaken(string $field, mixed $value, mixed $dateTime, int $excludeId): bool
    {
        return CitasModel::query()
            ->where($field, $value)
            ->where('fecha_hora', $dateTime)
            ->where('estado', self::PROGRAMADA)
            ->where('id', '<>', $excludeId)
            ->exists();
    }

    // 1062 = violación de índice único (uq_cita_medico_horario / uq_cita_paciente_horario)
    private function duplicateMessage(QueryException $exception): ?string
    {
        if ((int) ($exception->errorInfo[1] ?? 0) !== 1062) {
            return null;
        }
        $detail = (string) ($exception->errorInfo[2] ?? '');
        return str_contains($detail, 'uq_cita_paciente_horario') ? self::MSG_PACIENTE_OCUPADO : self::MSG_MEDICO_OCUPADO;
    }

    private function json(Response $response, array $payload, int $status): Response
    {
        $response->getBody()->write(json_encode(
            $payload,
            JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR
        ));

        return $response
            ->withHeader('Content-Type', 'application/json; charset=utf-8')
            ->withStatus($status);
    }
}
