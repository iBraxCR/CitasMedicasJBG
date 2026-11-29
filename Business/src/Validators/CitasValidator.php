<?php

declare(strict_types=1);

namespace App\Validators;

/**
 * Validación de citas.
 *  - validate*: errores de formato de los datos recibidos (422).
 *  - check*: reglas de negocio sobre una cita existente; devuelven el mensaje
 *    del conflicto o null si la operación procede (409).
 */
final class CitasValidator
{
    public const PROGRAMADA = 'Programada';
    public const COMPLETADA = 'Completada';
    public const CANCELADA = 'Cancelada';
    public const ESTADOS = [self::PROGRAMADA, self::COMPLETADA, self::CANCELADA];

    public const MOTIVO_MAX = 500;
    private const FORMATO_FECHA_HORA = 'Y-m-d H:i:s';
    private const CAMPOS = ['paciente_id', 'medico_id', 'fecha_hora', 'motivo'];

    private readonly \DateTimeImmutable $now;

    /** $now permite fijar el "ahora" en las pruebas; por defecto es la hora actual. */
    public function __construct(?\DateTimeImmutable $now = null)
    {
        $this->now = $now ?? new \DateTimeImmutable();
    }

    public function validateId(mixed $id, string $field = 'id'): array
    {
        $validatedId = filter_var($id, FILTER_VALIDATE_INT);
        if ($validatedId === false || $validatedId < 1) {
            return [$field => 'Debe ser un entero positivo.'];
        }

        return [];
    }

    public function validateCreate(array $data): array
    {
        $errors = [];

        foreach (array_diff(array_keys($data), self::CAMPOS) as $field) {
            $errors[$field] = 'Este campo no se puede enviar al crear una cita.';
        }

        foreach (['paciente_id', 'medico_id'] as $field) {
            $errors += $this->validateId($data[$field] ?? null, $field);
        }

        $errors += $this->validateFechaHora($data['fecha_hora'] ?? null);
        $errors += $this->validateMotivo($data);

        return $errors;
    }

    public function validateUpdate(array $data): array
    {
        $errors = [];

        foreach (array_diff(array_keys($data), self::CAMPOS) as $field) {
            $errors[$field] = 'Este campo no se puede actualizar en una cita.';
        }

        if (array_intersect(array_keys($data), self::CAMPOS) === []) {
            $errors['body'] = 'Debe indicar al menos un campo válido para actualizar.';
        }

        foreach (['paciente_id', 'medico_id'] as $field) {
            if (array_key_exists($field, $data)) {
                $errors += $this->validateId($data[$field], $field);
            }
        }

        if (array_key_exists('fecha_hora', $data)) {
            $errors += $this->validateFechaHora($data['fecha_hora']);
        }
        $errors += $this->validateMotivo($data);

        return $errors;
    }

    /** Cuerpo de PATCH /citas/estado/{id}: solo se pasa de Programada a Completada o Cancelada. */
    public function validateEstado(array $data): array
    {
        $estado = $data['estado'] ?? null;
        if (!in_array($estado, [self::COMPLETADA, self::CANCELADA], true)) {
            return ['estado' => 'El estado debe ser Completada o Cancelada.'];
        }

        return [];
    }

    /** Parámetros de búsqueda de GET /citas/filter (todos opcionales). */
    public function validateFilter(array $params): array
    {
        $errors = [];

        $estado = trim((string) ($params['estado'] ?? ''));
        if ($estado !== '' && !in_array($estado, self::ESTADOS, true)) {
            $errors['estado'] = 'El estado debe ser Programada, Completada o Cancelada.';
        }

        foreach (['medico_id', 'paciente_id'] as $field) {
            if (trim((string) ($params[$field] ?? '')) !== '') {
                $errors += $this->validateId($params[$field], $field);
            }
        }

        $dates = [];
        foreach (['desde', 'hasta'] as $field) {
            $value = trim((string) ($params[$field] ?? ''));
            if ($value === '') {
                continue;
            }
            $date = $this->parse('!Y-m-d', $value);
            if ($date === null) {
                $errors[$field] = 'Debe tener el formato Y-m-d.';
            } else {
                $dates[$field] = $date;
            }
        }
        if (isset($dates['desde'], $dates['hasta']) && $dates['desde'] > $dates['hasta']) {
            $errors['hasta'] = 'La fecha final no puede ser anterior a la inicial.';
        }

        return $errors;
    }

    /** RN-04: solo las citas Programada se modifican. */
    public function checkModificable(array $cita): ?string
    {
        return $this->checkProgramada($cita, 'modificar');
    }

    /** RN-04 y RF-02: cancelar solo si está Programada y, si aplica, con la anticipación mínima. */
    public function checkCancelacion(array $cita, ?int $horasMinimas = null): ?string
    {
        $conflicto = $this->checkProgramada($cita, 'cancelar');
        if ($conflicto !== null || $horasMinimas === null) {
            return $conflicto;
        }

        $fecha = $this->parse('!' . self::FORMATO_FECHA_HORA, (string) ($cita['fecha_hora'] ?? ''));
        $limite = $this->now->modify("+{$horasMinimas} hours");
        if ($fecha === null || $fecha < $limite) {
            return "Solo puede cancelar una cita con al menos {$horasMinimas} horas de anticipación.";
        }

        return null;
    }

    /** RN-04 y RN-05: marcar como Completada solo si está Programada y ya llegó su fecha y hora. */
    public function checkCompletar(array $cita): ?string
    {
        $conflicto = $this->checkProgramada($cita, 'marcar como atendida');
        if ($conflicto !== null) {
            return $conflicto;
        }

        $fecha = $this->parse('!' . self::FORMATO_FECHA_HORA, (string) ($cita['fecha_hora'] ?? ''));
        if ($fecha === null || $fecha > $this->now) {
            return 'La cita no se puede marcar como atendida antes de su fecha y hora.';
        }

        return null;
    }

    /** RN-07: solo se eliminan citas Canceladas; las Completadas son historial. */
    public function checkEliminable(array $cita): ?string
    {
        $estado = (string) ($cita['estado'] ?? '');
        if ($estado === self::CANCELADA) {
            return null;
        }
        if ($estado === self::COMPLETADA) {
            return 'Las citas Completadas forman parte del historial y no se eliminan.';
        }

        return 'Solo se pueden eliminar citas Canceladas. Cancele la cita primero.';
    }

    private function checkProgramada(array $cita, string $accion): ?string
    {
        $estado = (string) ($cita['estado'] ?? '');
        if ($estado !== self::PROGRAMADA) {
            return "No se puede {$accion} una cita en estado {$estado}.";
        }

        return null;
    }

    /** RN-08 (formato Y-m-d H:i:s) y RN-01 (no en el pasado). */
    private function validateFechaHora(mixed $value): array
    {
        $fecha = is_string($value) ? $this->parse('!' . self::FORMATO_FECHA_HORA, $value) : null;
        if ($fecha === null) {
            return ['fecha_hora' => 'Debe tener el formato Y-m-d H:i:s.'];
        }
        if ($fecha <= $this->now) {
            return ['fecha_hora' => 'La fecha y hora de la cita no puede estar en el pasado.'];
        }

        return [];
    }

    /** RN-06: el motivo es opcional y tiene un máximo de 500 caracteres. */
    private function validateMotivo(array $data): array
    {
        if (!array_key_exists('motivo', $data) || $data['motivo'] === null) {
            return [];
        }
        if (!is_string($data['motivo'])) {
            return ['motivo' => 'El motivo debe ser texto o null.'];
        }
        if (mb_strlen(trim($data['motivo'])) > self::MOTIVO_MAX) {
            return ['motivo' => 'El motivo no puede tener más de 500 caracteres.'];
        }

        return [];
    }

    private function parse(string $format, string $value): ?\DateTimeImmutable
    {
        $value = trim($value);
        $parsed = \DateTimeImmutable::createFromFormat($format, $value, $this->now->getTimezone());
        $errors = \DateTimeImmutable::getLastErrors();
        $hasErrors = $errors !== false && ($errors['warning_count'] > 0 || $errors['error_count'] > 0);

        if ($parsed === false || $hasErrors || $parsed->format(ltrim($format, '!')) !== $value) {
            return null;
        }

        return $parsed;
    }
}
