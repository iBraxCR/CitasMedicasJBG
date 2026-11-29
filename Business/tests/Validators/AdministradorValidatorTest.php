<?php
declare(strict_types=1);

namespace App\Tests\Validators;

use App\Validators\AdministradorValidator;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

final class AdministradorValidatorTest extends TestCase
{
    private AdministradorValidator $validator;

    protected function setUp(): void
    {
        $this->validator = new AdministradorValidator();
    }

    public function testAcceptsAValidAdministrator(): void
    {
        self::assertSame([], $this->validator->validate($this->validAdmin()));
    }

    public function testAcceptsAPasswordOfExactly8Characters(): void
    {
        $admin = $this->validAdmin();
        $admin['password'] = 'abcd1234';

        self::assertSame([], $this->validator->validate($admin));
    }

    #[DataProvider('invalidFieldProvider')]
    public function testRejectsInvalidFields(string $field, mixed $value): void
    {
        $admin = $this->validAdmin();
        $admin[$field] = $value;

        self::assertArrayHasKey($field, $this->validator->validate($admin));
    }

    public static function invalidFieldProvider(): array
    {
        return [
            'missing full name' => ['nombre_completo', ''],
            'single-word full name' => ['nombre_completo', 'Laura'],
            'full name with digits' => ['nombre_completo', 'Laura Jimenez 2'],
            'missing username' => ['username', ''],
            'short username' => ['username', 'admin'],
            'username with symbols' => ['username', 'admin_001'],
            'uppercase username' => ['username', 'Admin001'],
            'password shorter than 8' => ['password', 'Abc123#'],
            'missing password' => ['password', null],
            'non-text password' => ['password', 12345678],
        ];
    }

    #[DataProvider('requiredFieldProvider')]
    public function testRequiresEveryFieldOnCreate(string $field): void
    {
        $admin = $this->validAdmin();
        unset($admin[$field]);

        self::assertArrayHasKey($field, $this->validator->validate($admin));
    }

    public static function requiredFieldProvider(): array
    {
        return [
            'full name' => ['nombre_completo'],
            'username' => ['username'],
            'password' => ['password'],
        ];
    }

    public function testAcceptsAValidUpdateWithoutPassword(): void
    {
        $admin = $this->validAdmin();
        unset($admin['password']);

        self::assertSame([], $this->validator->validateUpdate($admin));
    }

    public function testRejectsChangingThePasswordOnUpdate(): void
    {
        self::assertArrayHasKey('password', $this->validator->validateUpdate($this->validAdmin()));
    }

    #[DataProvider('invalidUpdateProvider')]
    public function testRejectsInvalidUpdateFields(string $field, mixed $value): void
    {
        $admin = ['nombre_completo' => 'Laura Jimenez Mora', 'username' => 'admin001'];
        $admin[$field] = $value;

        self::assertArrayHasKey($field, $this->validator->validateUpdate($admin));
    }

    public static function invalidUpdateProvider(): array
    {
        return [
            'blank full name' => ['nombre_completo', '   '],
            'invalid username' => ['username', 'ad min'],
        ];
    }

    private function validAdmin(): array
    {
        return [
            'nombre_completo' => 'Laura Jimenez Mora',
            'username' => 'admin001',
            'password' => 'Clave123#',
        ];
    }
}
