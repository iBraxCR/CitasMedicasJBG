-- =====================================================================
-- CitasMedicas - Script completo de base de datos
-- Se ejecuta sobre una base vacía (docker-entrypoint-initdb.d).
-- =====================================================================
SET NAMES utf8mb4;

CREATE DATABASE IF NOT EXISTS citas_medicas CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE citas_medicas;

-- ---------------------------------------------------------------------
-- Tablas del sistema
-- ---------------------------------------------------------------------
CREATE TABLE roles (
    id INT AUTO_INCREMENT PRIMARY KEY,
    nombre VARCHAR(50) NOT NULL UNIQUE
);

CREATE TABLE usuarios (
    id INT AUTO_INCREMENT PRIMARY KEY,
    username VARCHAR(50) NOT NULL UNIQUE,
    password VARCHAR(255) NOT NULL,
    rol_id INT NOT NULL,
    activo BOOLEAN DEFAULT 1,
    tkRef VARCHAR(255),
    FOREIGN KEY (rol_id) REFERENCES roles(id)
);

CREATE TABLE pacientes (
    id INT AUTO_INCREMENT PRIMARY KEY,
    usuario_id INT, -- Vinculado para login
    cedula VARCHAR(20) NOT NULL UNIQUE,
    nombre_completo VARCHAR(150) NOT NULL,
    fecha_nacimiento DATE NOT NULL,
    telefono VARCHAR(20),
    FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE
);

CREATE TABLE especialidades (
    id INT AUTO_INCREMENT PRIMARY KEY,
    nombre VARCHAR(100) NOT NULL
);

CREATE TABLE medicos (
    id INT AUTO_INCREMENT PRIMARY KEY,
    usuario_id INT NOT NULL, -- Vinculado para login
    especialidad_id INT NOT NULL,
    nombre_completo VARCHAR(150) NOT NULL,
    licencia VARCHAR(50) NOT NULL UNIQUE,
    telefono VARCHAR(20),
    FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE,
    FOREIGN KEY (especialidad_id) REFERENCES especialidades(id)
);

CREATE TABLE administradores (
    id INT AUTO_INCREMENT PRIMARY KEY,
    usuario_id INT NOT NULL UNIQUE, -- Vinculado para login (un administrativo por usuario)
    nombre_completo VARCHAR(150) NOT NULL,
    FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE
);

CREATE TABLE citas (
    id INT AUTO_INCREMENT PRIMARY KEY,
    paciente_id INT NOT NULL,
    medico_id INT NOT NULL,
    fecha_hora DATETIME NOT NULL,
    estado ENUM('Programada', 'Completada', 'Cancelada') NOT NULL DEFAULT 'Programada',
    motivo VARCHAR(500),                        -- RN-06: opcional, máximo 500 caracteres
    -- 1 solo cuando la cita está Programada; NULL en otro caso (UNIQUE admite varios NULL),
    -- así un horario cancelado o completado puede volver a agendarse
    slot_activo TINYINT GENERATED ALWAYS AS (IF(estado = 'Programada', 1, NULL)) STORED,
    FOREIGN KEY (paciente_id) REFERENCES pacientes(id),
    FOREIGN KEY (medico_id) REFERENCES medicos(id),
    -- RN-02: un médico no tiene dos citas Programada a la misma fecha y hora
    UNIQUE KEY uq_cita_medico_horario (medico_id, fecha_hora, slot_activo),
    -- RN-03: un paciente no tiene dos citas Programada a la misma fecha y hora
    UNIQUE KEY uq_cita_paciente_horario (paciente_id, fecha_hora, slot_activo),
    KEY idx_citas_estado_fecha (estado, fecha_hora)
);

-- ---------------------------------------------------------------------
-- Procedimientos almacenados
-- ---------------------------------------------------------------------
DELIMITER //

-- Agendar cita validando la agenda del médico (RN-02) y la del paciente (RN-03)
CREATE PROCEDURE sp_crear_cita(
    IN p_paciente_id INT,
    IN p_medico_id INT,
    IN p_fecha_hora DATETIME,
    IN p_motivo VARCHAR(500),
    OUT p_resultado VARCHAR(100)
)
BEGIN
    DECLARE v_medico_ocupado INT;
    DECLARE v_paciente_ocupado INT;

    SELECT COUNT(*) INTO v_medico_ocupado
    FROM citas
    WHERE medico_id = p_medico_id
      AND fecha_hora = p_fecha_hora
      AND estado = 'Programada';

    SELECT COUNT(*) INTO v_paciente_ocupado
    FROM citas
    WHERE paciente_id = p_paciente_id
      AND fecha_hora = p_fecha_hora
      AND estado = 'Programada';

    IF v_medico_ocupado > 0 THEN
        SET p_resultado = 'Error: El médico ya tiene una cita en ese horario.';
    ELSEIF v_paciente_ocupado > 0 THEN
        SET p_resultado = 'Error: El paciente ya tiene una cita en ese horario.';
    ELSE
        INSERT INTO citas (paciente_id, medico_id, fecha_hora, motivo)
        VALUES (p_paciente_id, p_medico_id, p_fecha_hora, p_motivo);
        SET p_resultado = 'Cita agendada exitosamente.';
    END IF;
END //

-- Citas de un paciente
CREATE PROCEDURE sp_obtener_citas_paciente(
    IN p_paciente_id INT
)
BEGIN
    SELECT c.id, c.paciente_id, c.medico_id, c.fecha_hora, c.estado, c.motivo,
           p.nombre_completo AS paciente, m.nombre_completo AS medico, e.nombre AS especialidad
    FROM citas c
    INNER JOIN pacientes p ON c.paciente_id = p.id
    INNER JOIN medicos m ON c.medico_id = m.id
    INNER JOIN especialidades e ON m.especialidad_id = e.id
    WHERE c.paciente_id = p_paciente_id
    ORDER BY c.fecha_hora DESC;
END //

-- Citas de un médico
CREATE PROCEDURE sp_obtener_citas_medico(
    IN m_medico_id INT
)
BEGIN
    SELECT c.id, c.paciente_id, c.medico_id, c.fecha_hora, c.estado, c.motivo,
           p.nombre_completo AS paciente, m.nombre_completo AS medico, e.nombre AS especialidad
    FROM citas c
    INNER JOIN pacientes p ON c.paciente_id = p.id
    INNER JOIN medicos m ON c.medico_id = m.id
    INNER JOIN especialidades e ON m.especialidad_id = e.id
    WHERE c.medico_id = m_medico_id
    ORDER BY c.fecha_hora DESC;
END //

DELIMITER ;

-- ---------------------------------------------------------------------
-- Datos base
-- ---------------------------------------------------------------------
INSERT INTO roles (id, nombre) VALUES
    (1, 'Administrador'),
    (2, 'Médico'),
    (3, 'Paciente');

INSERT INTO especialidades (nombre) VALUES
    ('Cardiología'),
    ('Dermatología'),
    ('Pediatría');

-- ---------------------------------------------------------------------
-- Datos de prueba (contraseñas en SUPUESTOS.md; aquí solo se guarda el hash bcrypt)
--   admin001   / 1234           (Admin)
--   admin002   / 1234           (Admin)
--   medico01   / 1234           (Médico)
--   medico02   / 1234           (Médico)
--   paciente01 / 1234           (Paciente)
--   paciente02 / 1234           (Paciente)
-- ---------------------------------------------------------------------
INSERT INTO usuarios (id, username, password, rol_id, activo) VALUES
    (1, 'admin001',   '$2y$10$kDMeGW0HEd9aUQ3KGepdi.PfOZpTlLZU9/9KVfoYu7tEc3Rbgj0Vm', 1, 1),
    (2, 'admin002',   '$2y$10$kDMeGW0HEd9aUQ3KGepdi.PfOZpTlLZU9/9KVfoYu7tEc3Rbgj0Vm', 1, 1),
    (3, 'medico01',   '$2y$10$kDMeGW0HEd9aUQ3KGepdi.PfOZpTlLZU9/9KVfoYu7tEc3Rbgj0Vm', 2, 1),
    (4, 'medico02',   '$2y$10$kDMeGW0HEd9aUQ3KGepdi.PfOZpTlLZU9/9KVfoYu7tEc3Rbgj0Vm', 2, 1),
    (5, 'paciente01', '$2y$10$kDMeGW0HEd9aUQ3KGepdi.PfOZpTlLZU9/9KVfoYu7tEc3Rbgj0Vm', 3, 1),
    (6, 'paciente02', '$2y$10$kDMeGW0HEd9aUQ3KGepdi.PfOZpTlLZU9/9KVfoYu7tEc3Rbgj0Vm', 3, 1);

INSERT INTO administradores (id, usuario_id, nombre_completo) VALUES
    (1, 1, 'Laura Jimenez Mora'),
    (2, 2, 'Carlos Vargas Solano');

INSERT INTO medicos (id, usuario_id, especialidad_id, nombre_completo, licencia, telefono) VALUES
    (1, 3, 1, 'Juan Perez Rojas',   'MED-10001', '2222-1111'),
    (2, 4, 3, 'Maria Lopez Castro', 'MED-10002', '2222-2222');

INSERT INTO pacientes (id, usuario_id, cedula, nombre_completo, fecha_nacimiento, telefono) VALUES
    (1, 5, '112345678', 'Ana Rodriguez Arias', '1990-05-17', '8888-1111'),
    (2, 6, '209870654', 'Pedro Mora Quesada',  '1985-11-02', '8888-2222');

-- Citas en distintos estados. Las fechas son relativas al momento de cargar el script,
-- así las Programada quedan en el futuro (más de 24 h, para poder cancelarlas).
INSERT INTO citas (paciente_id, medico_id, fecha_hora, estado, motivo) VALUES
    (1, 1, DATE_FORMAT(NOW() + INTERVAL 3 DAY, '%Y-%m-%d 09:00:00'),  'Programada', 'Control de presión arterial'),
    (1, 2, DATE_FORMAT(NOW() + INTERVAL 5 DAY, '%Y-%m-%d 10:30:00'),  'Programada', 'Consulta general'),
    (2, 1, DATE_FORMAT(NOW() + INTERVAL 4 DAY, '%Y-%m-%d 14:00:00'),  'Programada', 'Dolor en el pecho'),
    (2, 2, DATE_FORMAT(NOW() + INTERVAL 7 DAY, '%Y-%m-%d 08:00:00'),  'Programada', NULL),
    (1, 1, DATE_FORMAT(NOW() - INTERVAL 10 DAY, '%Y-%m-%d 09:00:00'), 'Completada', 'Chequeo anual'),
    (2, 2, DATE_FORMAT(NOW() - INTERVAL 6 DAY, '%Y-%m-%d 11:00:00'),  'Completada', 'Vacunación'),
    (1, 2, DATE_FORMAT(NOW() + INTERVAL 2 DAY, '%Y-%m-%d 15:00:00'),  'Cancelada',  'Revisión de exámenes'),
    (2, 1, DATE_FORMAT(NOW() - INTERVAL 2 DAY, '%Y-%m-%d 16:00:00'),  'Cancelada',  'Seguimiento'),
    -- Programada en el pasado: permite probar que el médico la marca como atendida (RN-05)
    (1, 1, DATE_FORMAT(NOW() - INTERVAL 1 DAY, '%Y-%m-%d 08:00:00'),  'Programada', 'Consulta de seguimiento');
