<?php
declare(strict_types=1);

namespace App\Tests\Validators;

use App\Validators\CitasValidator;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

final class CitasValidatorTest extends TestCase
{
    // "Ahora" fijo para que las reglas de tiempo (RN-01, RN-05, RF-02) no dependan del reloj
    private const NOW = '2026-11-28 10:00:00';

    private CitasValidator $validator;

    protected function setUp(): void
    {
        $this->validator = new CitasValidator(new \DateTimeImmutable(self::NOW));
    }

    // ----- Crear -----

    public function testAcceptsAValidAppointment(): void
    {
        self::assertSame([], $this->validator->validateCreate($this->validAppointment()));
    }

    public function testAcceptsAnAppointmentWithoutOptionalReason(): void
    {
        $appointment = $this->validAppointment();
        unset($appointment['motivo']);

        self::assertSame([], $this->validator->validateCreate($appointment));
    }

    public function testAcceptsANullReason(): void
    {
        $appointment = $this->validAppointment();
        $appointment['motivo'] = null;

        self::assertSame([], $this->validator->validateCreate($appointment));
    }

    public function testAcceptsAReasonOfExactly500Characters(): void
    {
        $appointment = $this->validAppointment();
        $appointment['motivo'] = str_repeat('a', 500);

        self::assertSame([], $this->validator->validateCreate($appointment));
    }

    #[DataProvider('invalidCreateFieldProvider')]
    public function testRejectsInvalidAppointmentFields(string $field, mixed $value): void
    {
        $appointment = $this->validAppointment();
        $appointment[$field] = $value;

        self::assertArrayHasKey($field, $this->validator->validateCreate($appointment));
    }

    public static function invalidCreateFieldProvider(): array
    {
        return [
            'non-positive patient ID' => ['paciente_id', 0],
            'missing patient ID' => ['paciente_id', null],
            'non-numeric doctor ID' => ['medico_id', 'abc'],
            'negative doctor ID' => ['medico_id', -3],
            'impossible date' => ['fecha_hora', '2026-02-30 10:00:00'],
            'date without seconds' => ['fecha_hora', '2026-12-15 10:00'],
            'date in another format' => ['fecha_hora', '15/12/2026 10:00:00'],
            'date in the past (RN-01)' => ['fecha_hora', '2026-11-27 10:00:00'],
            'date equal to now (RN-01)' => ['fecha_hora', self::NOW],
            'non-text reason' => ['motivo', 123],
            'reason longer than 500 chars (RN-06)' => ['motivo', str_repeat('a', 501)],
            'unsupported field' => ['id', 1],
            'state cannot be sent' => ['estado', 'Completada'],
        ];
    }

    public function testRejectsAnAppointmentWithoutDate(): void
    {
        $appointment = $this->validAppointment();
        unset($appointment['fecha_hora']);

        self::assertArrayHasKey('fecha_hora', $this->validator->validateCreate($appointment));
    }

    // ----- Modificar -----

    public function testAcceptsAValidPartialUpdate(): void
    {
        self::assertSame([], $this->validator->validateUpdate(['motivo' => 'Consulta']));
    }

    public function testAcceptsAFutureRescheduling(): void
    {
        self::assertSame([], $this->validator->validateUpdate(['fecha_hora' => '2026-12-01 08:30:00']));
    }

    public function testRejectsAnUpdateWithoutAllowedFields(): void
    {
        self::assertArrayHasKey('body', $this->validator->validateUpdate([]));
    }

    public function testRejectsAnUpdateWithOnlyUnsupportedFields(): void
    {
        $errors = $this->validator->validateUpdate(['id' => 5]);

        self::assertArrayHasKey('id', $errors);
        self::assertArrayHasKey('body', $errors);
    }

    #[DataProvider('invalidUpdateFieldProvider')]
    public function testRejectsInvalidUpdateFields(string $field, mixed $value): void
    {
        self::assertArrayHasKey($field, $this->validator->validateUpdate([$field => $value]));
    }

    public static function invalidUpdateFieldProvider(): array
    {
        return [
            'rescheduling to the past (RN-01)' => ['fecha_hora', '2026-11-01 09:00:00'],
            'invalid date format' => ['fecha_hora', '2026-13-01 09:00:00'],
            'invalid doctor ID' => ['medico_id', 0],
            'invalid patient ID' => ['paciente_id', 'x'],
            'reason too long (RN-06)' => ['motivo', str_repeat('b', 501)],
            'state cannot be updated here' => ['estado', 'Cancelada'],
        ];
    }

    // ----- Ids -----

    public function testAcceptsAValidPositiveId(): void
    {
        self::assertSame([], $this->validator->validateId('42', 'paciente_id'));
    }

    #[DataProvider('invalidIdProvider')]
    public function testRejectsInvalidIds(mixed $id): void
    {
        self::assertArrayHasKey('id', $this->validator->validateId($id));
    }

    public static function invalidIdProvider(): array
    {
        return [
            'zero' => [0],
            'negative' => [-1],
            'non-numeric' => ['abc'],
            'fractional' => [1.5],
            'missing' => [null],
        ];
    }

    // ----- Cambio de estado -----

    #[DataProvider('validStateProvider')]
    public function testAcceptsAValidTargetState(string $estado): void
    {
        self::assertSame([], $this->validator->validateEstado(['estado' => $estado]));
    }

    public static function validStateProvider(): array
    {
        return [
            'completed' => ['Completada'],
            'cancelled' => ['Cancelada'],
        ];
    }

    #[DataProvider('invalidStateProvider')]
    public function testRejectsAnInvalidTargetState(mixed $estado): void
    {
        self::assertArrayHasKey('estado', $this->validator->validateEstado(['estado' => $estado]));
    }

    public static function invalidStateProvider(): array
    {
        return [
            'back to scheduled' => ['Programada'],
            'unknown state' => ['Atendida'],
            'lowercase' => ['completada'],
            'missing' => [null],
        ];
    }

    public function testCompletingAPastScheduledAppointmentIsAllowed(): void
    {
        self::assertNull($this->validator->checkCompletar($this->cita('Programada', '2026-11-28 09:00:00')));
    }

    public function testCannotCompleteBeforeItsDateAndTime(): void
    {
        // RN-05
        self::assertNotNull($this->validator->checkCompletar($this->cita('Programada', '2026-11-28 11:00:00')));
    }

    #[DataProvider('finalStateProvider')]
    public function testFinalStatesDoNotChange(string $estado): void
    {
        // RN-04
        $cita = $this->cita($estado, '2026-11-20 09:00:00');

        self::assertNotNull($this->validator->checkCompletar($cita));
        self::assertNotNull($this->validator->checkCancelacion($cita));
        self::assertNotNull($this->validator->checkModificable($cita));
    }

    public static function finalStateProvider(): array
    {
        return [
            'completed' => ['Completada'],
            'cancelled' => ['Cancelada'],
        ];
    }

    public function testScheduledAppointmentCanBeModified(): void
    {
        self::assertNull($this->validator->checkModificable($this->cita('Programada', '2026-12-10 09:00:00')));
    }

    // ----- Cancelación (RF-02) -----

    public function testAdminCancelsWithoutNoticeRestriction(): void
    {
        self::assertNull($this->validator->checkCancelacion($this->cita('Programada', '2026-11-28 12:00:00')));
    }

    public function testPatientCancelsWithEnoughNotice(): void
    {
        self::assertNull($this->validator->checkCancelacion($this->cita('Programada', '2026-11-29 10:00:00'), 24));
    }

    public function testPatientCannotCancelWithLessNoticeThanConfigured(): void
    {
        self::assertNotNull($this->validator->checkCancelacion($this->cita('Programada', '2026-11-29 09:59:59'), 24));
    }

    public function testConfiguredNoticeIsRespected(): void
    {
        $cita = $this->cita('Programada', '2026-11-28 15:00:00');

        self::assertNull($this->validator->checkCancelacion($cita, 2));
        self::assertNotNull($this->validator->checkCancelacion($cita, 6));
    }

    // ----- Eliminación (RN-07) -----

    public function testOnlyCancelledAppointmentsCanBeDeleted(): void
    {
        self::assertNull($this->validator->checkEliminable($this->cita('Cancelada', '2026-11-20 09:00:00')));
        self::assertNotNull($this->validator->checkEliminable($this->cita('Programada', '2026-12-20 09:00:00')));
        self::assertNotNull($this->validator->checkEliminable($this->cita('Completada', '2026-11-20 09:00:00')));
    }

    // ----- Filtro -----

    public function testAcceptsAValidFilter(): void
    {
        self::assertSame([], $this->validator->validateFilter([
            'estado' => 'Programada',
            'medico_id' => '1',
            'paciente_id' => '2',
            'desde' => '2026-11-01',
            'hasta' => '2026-11-30',
        ]));
    }

    public function testAcceptsAnEmptyFilter(): void
    {
        self::assertSame([], $this->validator->validateFilter(['estado' => '', 'desde' => '']));
    }

    #[DataProvider('invalidFilterProvider')]
    public function testRejectsInvalidFilterValues(string $field, string $value): void
    {
        self::assertArrayHasKey($field, $this->validator->validateFilter([$field => $value]));
    }

    public static function invalidFilterProvider(): array
    {
        return [
            'unknown state' => ['estado', 'Pendiente'],
            'invalid doctor' => ['medico_id', 'abc'],
            'invalid patient' => ['paciente_id', '0'],
            'invalid start date' => ['desde', '01/11/2026'],
            'invalid end date' => ['hasta', '2026-02-30'],
        ];
    }

    public function testRejectsAnInvertedDateRange(): void
    {
        $errors = $this->validator->validateFilter(['desde' => '2026-12-01', 'hasta' => '2026-11-01']);

        self::assertArrayHasKey('hasta', $errors);
    }

    private function validAppointment(): array
    {
        return [
            'paciente_id' => 1,
            'medico_id' => 2,
            'fecha_hora' => '2026-12-15 10:00:00',
            'motivo' => 'Consulta general',
        ];
    }

    private function cita(string $estado, string $fechaHora): array
    {
        return ['id' => 1, 'paciente_id' => 1, 'medico_id' => 2, 'estado' => $estado, 'fecha_hora' => $fechaHora];
    }
}
