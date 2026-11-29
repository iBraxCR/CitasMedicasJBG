Los pasos para levantar el proyecto estan en el README.md

Usuarios para probar (todos con contraseña 1234)

admin001
admin002
medico01
medico02
paciente01
paciente02

Node

El frontend necesita Node 22.22.3 o mas nuevo (Angular 22 no corre con versiones viejas).
Yo lo probe con Node 26.13.1.
Node 26 ya no trae corepack, entonces hay que instalar pnpm antes:
npm install -g pnpm

Supuestos

- El estado de la cita se guarda como ENUM con Programada, Completada y Cancelada. "Atendida" en la pantalla es lo mismo que Completada.
- Para que no se repitan citas Programada a la misma hora del mismo medico o paciente, ademas de validarlo en Business deje un indice unico en la tabla citas que solo cuenta las Programada.
- El paciente cancela sus citas sin pedirle permiso al admin, pero solo si faltan 24 horas o mas. Las horas se cambian con CITAS_HORAS_MIN_CANCELACION en Business/.env.
- El admin puede cancelar cualquier cita Programada sin importar cuanto falte.
- El medico solo puede pasar sus citas a Completada, no las puede cancelar.
- El admin puede cambiar el estado a Completada o Cancelada.
- Para saber si una cita es del medico o del paciente que esta logueado, Business consulta en Data /api/usuarios/{id}/perfil, que devuelve el medico_id o paciente_id de ese usuario.
- Un admin no se puede eliminar a si mismo y tampoco se puede resetear su propia contraseña (para eso esta Cambiar contraseña).
- Al modificar un administrativo o paciente no se cambia la contraseña ahi, se hace con el reseteo.
- Las contraseñas de prueba son 1234 pero las nuevas tienen que tener minimo 8 caracteres.
- Las fechas de las citas de prueba se calculan desde el dia que se carga el script, asi siempre hay citas a futuro para probar cancelar.

Ajustes en pacientes (endpoints que ya existian)

- No se puede eliminar un paciente con citas Programada, devuelve 409. Tampoco si tiene citas Completada porque son parte del historial.
- Al modificar se valida con PacienteValidator y no deja cambiar username ni contraseña.
- Si la cedula ya existe devuelve 409.
- El listado devuelve tambien el usuario_id y username para poder resetear la contraseña.
- Se quito un var_dump que habia quedado de pruebas.
