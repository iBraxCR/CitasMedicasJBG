<?php
declare(strict_types=1);

namespace App\Tests\Validators;

use App\Validators\PasswordValidator;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

final class PasswordValidatorTest extends TestCase
{
    private PasswordValidator $validator;

    protected function setUp(): void
    {
        $this->validator = new PasswordValidator();
    }

    public function testAcceptsAValidPasswordChange(): void
    {
        self::assertSame([], $this->validator->validateChange($this->validChange()));
    }

    #[DataProvider('invalidChangeProvider')]
    public function testRejectsInvalidChangeFields(string $field, mixed $value): void
    {
        $change = $this->validChange();
        $change[$field] = $value;

        self::assertArrayHasKey($field, $this->validator->validateChange($change));
    }

    public static function invalidChangeProvider(): array
    {
        return [
            'missing current password' => ['actual', ''],
            'non-text current password' => ['actual', null],
            'new password shorter than 8' => ['nueva', 'Corta1#'],
            'new password longer than 64' => ['nueva', str_repeat('a', 65)],
            'missing new password' => ['nueva', null],
            'confirmation does not match' => ['confirmacion', 'OtraClave123#'],
            'missing confirmation' => ['confirmacion', null],
        ];
    }

    public function testNewPasswordMustDifferFromCurrent(): void
    {
        $errors = $this->validator->validateChange([
            'actual' => 'Clave123#',
            'nueva' => 'Clave123#',
            'confirmacion' => 'Clave123#',
        ]);

        self::assertArrayHasKey('nueva', $errors);
        self::assertArrayNotHasKey('confirmacion', $errors);
    }

    public function testReportsEveryInvalidFieldAtOnce(): void
    {
        $errors = $this->validator->validateChange([]);

        self::assertArrayHasKey('actual', $errors);
        self::assertArrayHasKey('nueva', $errors);
        self::assertArrayHasKey('confirmacion', $errors);
    }

    public function testAcceptsAValidTemporaryPassword(): void
    {
        self::assertSame([], $this->validator->validateReset(['password' => 'Temporal1']));
    }

    #[DataProvider('invalidResetProvider')]
    public function testRejectsInvalidTemporaryPasswords(mixed $value): void
    {
        self::assertArrayHasKey('password', $this->validator->validateReset(['password' => $value]));
    }

    public static function invalidResetProvider(): array
    {
        return [
            'too short' => ['Temp1'],
            'too long' => [str_repeat('x', 65)],
            'blank' => ['        '],
            'missing' => [null],
            'non-text' => [12345678],
        ];
    }

    private function validChange(): array
    {
        return [
            'actual' => 'Clave123#',
            'nueva' => 'NuevaClave456#',
            'confirmacion' => 'NuevaClave456#',
        ];
    }
}
