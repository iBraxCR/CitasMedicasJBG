# CitasMedicas

Examen de CitasMedicas con las tres capas: Data, Business y Presentation.

## Que se necesita

- Docker
- Node 22.22.3 o mas nuevo (yo use Node 26.13.1)
- pnpm (`npm install -g pnpm`)

## Como levantarlo

1. Copiar `Business/.env.example` a `Business/.env`
2. Copiar `Data/.env.example` a `Data/.env`
3. Crear `db_password.txt` en la raiz con la misma contraseña que `DB_PASSW` de `Data/.env`
   (si DB_PASSW="tu_password", el archivo solo dice tu_password)
4. Levantar el backend:
   ```
   docker compose up -d --build
   ```
   La base se crea sola con `db_dump/scripts.sql` la primera vez.
   Si ya existe la carpeta `mysql/` hay que borrarla para que se vuelva a crear.
5. Levantar el frontend:
   ```
   cd Presentation
   pnpm install
   pnpm start
   ```
6. Abrir http://localhost:4200

Business queda en el puerto 9090 y Data en el 8080.

## Usuarios

Todos tienen la contraseña 1234: admin001, medico01, paciente01 (hay mas en SUPUESTOS.md)

## Pruebas

```
docker exec web_negocio vendor/bin/phpunit
```
