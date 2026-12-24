SET NAMES utf8mb4;
SET SESSION cte_max_recursion_depth = 5000;

INSERT INTO tbl_empresas (idEmpresa, nombre, alias, estatus) VALUES
  (1, 'Automotriz Bonn', 'Bonn', 'A'),
  (2, 'Bonn Dorada', 'Dorada', 'A'),
  (3, 'Empresa Kia de Prueba', 'Kia', 'A'),
  (4, 'Sumafin', 'Sumafin', 'A'),
  (5, 'Empresa Cerrada de Prueba', 'Cerrada', 'I');

INSERT INTO tbl_marca (idMarca, nombreMarca) VALUES
  (1, 'Volkswagen'),
  (2, 'Kia'),
  (3, 'BYD'),
  (4, 'Multimarca');

INSERT INTO cat_sucursal (ID_sucSIIB, Sucursal, idEmpresa, idMarca, Direccion, estatus) VALUES
  (1, 'Volkswagen Bonn Oaxaca', 1, 1, 'Calle Inventada 101, Oaxaca', 'A'),
  (2, 'Volkswagen Plaza Bonn', 1, 1, 'Calle Inventada 102, Oaxaca', 'A'),
  (3, 'BYD Oaxaca', 1, 3, 'Calle Inventada 103, Oaxaca', 'A'),
  (4, 'Volkswagen Dorada', 2, 1, 'Calle Inventada 201, Puebla', 'A'),
  (5, 'BYD Dorada', 2, 3, 'Calle Inventada 202, Puebla', 'A'),
  (6, 'Kia Oaxaca', 3, 2, 'Calle Inventada 301, Oaxaca', 'A'),
  (7, 'Kia Huatulco', 3, 2, NULL, 'A'),
  (8, 'Sumafin Centro', 4, 4, NULL, 'P'),
  (9, 'Kia Cerrada', 3, 2, NULL, 'I'),
  (10, 'Sucursal de empresa cerrada', 5, 4, NULL, 'A');

INSERT INTO cat_departamentos (idDepartamentos, departamento) VALUES
  (1, 'Servicio'),
  (2, 'Ventas'),
  (3, 'Refacciones'),
  (4, 'Administración'),
  (5, 'Recursos Humanos'),
  (6, 'Sistemas'),
  (7, 'Hojalatería y Pintura');

INSERT INTO cat_subdepartamentos (idSubdepartamentos, subdepartamento, clave) VALUES
  (1, 'Taller', 'TALL'),
  (2, 'Recepción de servicio', 'RSER'),
  (3, 'Autos nuevos', 'NUEV'),
  (4, 'Seminuevos', 'SEMI'),
  (5, 'Almacén', 'ALMA'),
  (6, 'Contabilidad', 'CONT'),
  (7, 'Cuentas por pagar', 'CXP'),
  (8, 'Nóminas', 'NOMI'),
  (9, 'Soporte técnico', 'SOPO'),
  (10, 'Pintura', 'PINT'),
  (11, 'Lavado', 'LAVA');

-- lavado cuelga de servicio y de ventas
INSERT INTO tbl_departamento_subdepartamento (idDepartamento, idSubDepartamento) VALUES
  (1, 1), (1, 2), (2, 3), (2, 4), (3, 5), (4, 6), (4, 7), (5, 8), (6, 9), (7, 10), (1, 11), (2, 11);

INSERT INTO cat_puesto (idPuesto, puesto, idSubdepartamento) VALUES
  (1, 'Técnico mecánico', 1),
  (2, 'Jefe de taller', 1),
  (3, 'Asesor de servicio', 2),
  (4, 'Gerente de servicio', 2),
  (5, 'Asesor de ventas', 3),
  (6, 'Gerente de ventas', 3),
  (7, 'Asesor de seminuevos', 4),
  (8, 'Almacenista', 5),
  (9, 'Gerente de refacciones', 5),
  (10, 'Contador', 6),
  (11, 'Auxiliar contable', 6),
  (12, 'Auxiliar de cuentas por pagar', 7),
  (13, 'Analista de nómina', 8),
  (14, 'Técnico de soporte', 9),
  (15, 'Pintor', 10),
  (16, 'Lavador', 11),
  (17, 'Puesto sin subdepartamento', NULL);

INSERT INTO tb_rol (idRol, rol, descripcion) VALUES
  (1, 'Administrador del Sistema', NULL),
  (3, 'Cartas Boni', NULL),
  (5, 'Lavado Asesor Servicio', NULL),
  (7, 'Encargado Lavado', NULL),
  (8, 'Lavador', NULL),
  (9, 'Gerencia Lavado', NULL),
  (10, 'Lavado Asesor Nuevos', NULL),
  (11, 'Papeleta', 'Consulta de papeleta'),
  (12, 'Inventario Activos', NULL),
  (13, 'Recursos Humanos', NULL),
  (14, 'Cheques', NULL),
  (15, 'Nomina', NULL),
  (18, 'Recursos Humanos Puebla', NULL),
  (19, 'BIO', 'Administrador de objetivos'),
  (20, 'Cuenta por pagar', NULL),
  (21, 'Cartas boni y cheques', NULL),
  (22, 'Polizas de seguro', NULL),
  (23, 'Compras Nadcon', NULL),
  (24, 'Cartas boni, cheques e Inventario', NULL),
  (25, 'Tarjetas de descuento', NULL),
  (26, 'Reporte descuentos en nomina', NULL),
  (27, 'Comisiones', NULL),
  (28, 'Proveedor Sumafin', NULL),
  (29, 'Administrador', 'Acceso total'),
  (30, 'Contador', NULL);

-- 2000 personas; crc32 da siempre los mismos datos. 8% de bajas y 95% con el rol 11
CREATE TEMPORARY TABLE generadas AS
WITH RECURSIVE numeros AS (
  SELECT 1 AS n UNION ALL SELECT n + 1 FROM numeros WHERE n < 2000
)
SELECT
  n,
  1 + CRC32(CONCAT('puesto', n)) % 16 AS idPuesto,
  1 + CRC32(CONCAT('sucursal', n)) % 8 AS idSucursal,
  DATE_ADD('2010-01-01', INTERVAL CRC32(CONCAT('ingreso', n)) % 5400 DAY) AS ingreso,
  IF(CRC32(CONCAT('baja', n)) % 100 < 8,
     DATE_ADD('2025-01-01', INTERVAL CRC32(CONCAT('fecha', n)) % 690 DAY), NULL) AS baja
FROM numeros;

INSERT INTO tbl_usuario_puesto (idUsuarioPuesto, idPuesto, idSucursal, fechaInicio, fechaFin, estatus)
SELECT n, idPuesto, idSucursal, ingreso, baja, IF(baja IS NULL, 'A', 'I') FROM generadas;

INSERT INTO tb_user (idUsuario, noEmpleado, nombres, apellidoPaterno, apellidoMaterno,
                     fechaIngresoLaboral, idUsuarioPuesto, idRol, fechaBaja, estatus, passUsuario)
SELECT
  n,
  1000 + n,
  ELT(1 + CRC32(CONCAT('nombre', n)) % 20, 'Ana', 'Luis', 'María José', 'Carlos', 'Lucía', 'Jorge', 'Sofía',
      'Miguel', 'Elena', 'Raúl', 'Patricia', 'Iván', 'Gabriela', 'Óscar', 'Daniela', 'Hugo', 'Verónica',
      'Andrés', 'Rosa', 'Tomás'),
  ELT(1 + CRC32(CONCAT('paterno', n)) % 20, 'García', 'Hernández', 'López', 'Martínez', 'Cruz', 'Ramírez',
      'Vásquez', 'Núñez', 'Morales', 'Ortiz', 'Reyes', 'Santiago', 'Mendoza', 'Jiménez', 'Ruiz', 'Aguilar',
      'Castillo', 'Peña', 'Flores', 'Luna'),
  IF(n % 25 = 0, NULL,
     ELT(1 + CRC32(CONCAT('materno', n)) % 12, 'Pérez', 'Sánchez', 'Gómez', 'Díaz', 'Torres', 'Rojas', 'Silva',
         'Ibáñez', 'Vargas', 'Muñoz', 'Salinas', 'Bautista')),
  ingreso,
  n,
  IF(CRC32(CONCAT('rol', n)) % 100 < 95, 11,
     ELT(1 + CRC32(CONCAT('otro', n)) % 10, 3, 5, 12, 13, 14, 15, 20, 27, 29, 30)),
  baja,
  IF(baja IS NULL, 'A', 'I'),
  MD5('Prueba2026')
FROM generadas;

DROP TEMPORARY TABLE generadas;

-- casos dificiles, numeros 9001 en adelante
INSERT INTO tbl_usuario_puesto (idUsuarioPuesto, idPuesto, idSucursal, fechaInicio, fechaFin, estatus) VALUES
  (9001, 4, 1, '2020-03-01', NULL, 'A'),
  (9002, 4, 2, '2021-06-01', NULL, 'A'),
  (9003, 5, 1, '2022-01-10', '2026-12-01', 'I'),
  (9004, 5, 1, '2022-01-10', '2026-10-01', 'I'),
  (9005, 3, 2, '2026-10-01', NULL, 'A'),
  (9006, 8, 1, '2023-02-01', NULL, 'A'),
  (9007, 8, 4, '2023-02-01', NULL, 'A'),
  (9008, 1, 1, '2023-05-01', NULL, 'A'),
  (9009, 2, 2, '2023-05-01', NULL, 'A'),
  (9010, NULL, 6, '2024-01-15', NULL, 'A'),
  (9011, 17, 6, '2024-01-15', NULL, 'A'),
  (9012, 16, 6, '2024-01-15', NULL, 'A'),
  (9013, 5, 9, '2024-01-15', NULL, 'A'),
  (9014, 5, 7, '2024-01-15', '2026-11-30', 'I'),
  (9015, 5, 10, '2024-01-15', NULL, 'A');

INSERT INTO tb_user (idUsuario, noEmpleado, nombres, apellidoPaterno, fechaIngresoLaboral,
                     idUsuarioPuesto, idRol, fechaBaja, estatus, passUsuario) VALUES
  (9001, 9001, 'Gerente', 'Con rol Papeleta', '2020-03-01', 9001, 11, NULL, 'A', MD5('Prueba2026')),
  (9002, 9002, 'Gerente', 'Con rol Administrador', '2021-06-01', 9002, 29, NULL, 'A', MD5('Prueba2026')),
  (9003, 9003, 'Persona', 'De baja', '2022-01-10', 9003, 11, '2026-12-01', 'I', MD5('Prueba2026')),
  (9004, 9004, 'Persona', 'Trasladada', '2022-01-10', 9005, 11, NULL, 'A', MD5('Prueba2026')),
  (9005, 9005, 'Número repetido', 'Automotriz', '2023-02-01', 9006, 11, NULL, 'A', MD5('Prueba2026')),
  (9006, 9005, 'Número repetido', 'Dorada', '2023-02-01', 9007, 11, NULL, 'A', MD5('Otra2026')),
  (9007, 9007, 'Número repetido', 'Misma empresa uno', '2023-05-01', 9008, 11, NULL, 'A', MD5('Prueba2026')),
  (9008, 9007, 'Número repetido', 'Misma empresa dos', '2023-05-01', 9009, 11, NULL, 'A', MD5('Prueba2026')),
  (9009, 9009, 'Persona', 'Sin asignación', '2024-01-15', NULL, 11, NULL, 'A', MD5('Prueba2026')),
  (9010, 9010, 'Persona', 'Sin puesto', '2024-01-15', 9010, 11, NULL, 'A', MD5('Prueba2026')),
  (9011, 9011, 'Persona', 'Sin subdepartamento', '2024-01-15', 9011, 11, NULL, 'A', MD5('Prueba2026')),
  (9012, 9012, 'Persona', 'En dos departamentos', '2024-01-15', 9012, 8, NULL, 'A', MD5('Prueba2026')),
  (9013, 9013, 'Persona', 'Sucursal inactiva', '2024-01-15', 9013, 11, NULL, 'A', MD5('Prueba2026')),
  (9014, 9014, 'Persona', 'Asignación vencida', '2024-01-15', 9014, 11, NULL, 'A', MD5('Prueba2026')),
  (9015, 9015, 'Persona', 'Empresa inactiva', '2024-01-15', 9015, 11, NULL, 'A', MD5('Prueba2026'));

-- roles en capacitacion, numeros 9016 a 9023
INSERT INTO tbl_usuario_puesto (idUsuarioPuesto, idPuesto, idSucursal, fechaInicio, fechaFin, estatus) VALUES
  (9016, 13, 1, '2021-01-15', NULL, 'A'),
  (9017, 13, 1, '2021-01-15', NULL, 'A'),
  (9018, 13, 4, '2021-01-15', NULL, 'A'),
  (9019, 13, 6, '2021-01-15', NULL, 'A'),
  (9020, 13, 2, '2021-01-15', NULL, 'A'),
  (9021, 13, 2, '2021-01-15', NULL, 'A'),
  (9022, 13, 2, '2021-01-15', NULL, 'A'),
  (9023, 13, 1, '2021-01-15', '2026-12-01', 'I');

INSERT INTO tb_user (idUsuario, noEmpleado, nombres, apellidoPaterno, fechaIngresoLaboral,
                     idUsuarioPuesto, idRol, fechaBaja, estatus, passUsuario) VALUES
  (9016, 9016, 'Capacitación', 'Administrador', '2021-01-15', 9016, 13, NULL, 'A', MD5('Prueba2026')),
  (9017, 9017, 'Capacitación', 'Instructor', '2021-01-15', 9017, 13, NULL, 'A', MD5('Prueba2026')),
  (9018, 9018, 'Capacitación', 'Con los dos roles', '2021-01-15', 9018, 13, NULL, 'A', MD5('Prueba2026')),
  (9019, 9019, 'Capacitación', 'Sin sucursales', '2021-01-15', 9019, 13, NULL, 'A', MD5('Prueba2026')),
  (9020, 9020, 'Capacitación', 'Rol retirado', '2021-01-15', 9020, 13, NULL, 'A', MD5('Prueba2026')),
  (9021, 9021, 'Capacitación', 'Rol vacío', '2021-01-15', 9021, 13, NULL, 'A', MD5('Prueba2026')),
  (9022, 9022, 'Capacitación', 'Rol de otra aplicación', '2021-01-15', 9022, 13, NULL, 'A', MD5('Prueba2026')),
  (9023, 9023, 'Capacitación', 'Administrador de baja', '2021-01-15', 9023, 13, '2026-12-01', 'I', MD5('Prueba2026'));

-- casos que aparecieron con la copia real de SAB, numeros 9024 a 9027
INSERT INTO tbl_usuario_puesto (idUsuarioPuesto, idPuesto, idSucursal, fechaInicio, fechaFin, estatus) VALUES
  (9024, 5, 8, '2024-01-15', NULL, 'A'),
  (9025, 5, 1, '2024-01-15', NULL, 'A'),
  (9026, 5, 1, '2024-01-15', NULL, 'A'),
  (9027, 5, 1, '2024-01-15', NULL, 'A');

INSERT INTO tb_user (idUsuario, noEmpleado, nombres, apellidoPaterno, fechaIngresoLaboral,
                     idUsuarioPuesto, idRol, fechaBaja, fechaBloqueo, estatus, passUsuario) VALUES
  (9024, 9024, 'Persona', 'Sucursal en P', '2024-01-15', 9024, 11, NULL, NULL, 'A', MD5('Prueba2026')),
  (9025, 9025, 'Persona', 'Bloqueada en SAB', '2024-01-15', 9025, 11, NULL, '2026-12-01', 'A', MD5('Prueba2026')),
  (9026, 9026, 'Persona', 'Contraseña genérica', '2024-01-15', 9026, 11, NULL, NULL, 'A', MD5('1234')),
  (9027, 9027, 'Persona', 'Sin fecha de ingreso', NULL, 9027, 11, NULL, NULL, 'A', MD5('Prueba2026'));

-- bloqueo programado y fecha en ceros: los dos entran. SAB guarda 0000-00-00, que el modo estricto no acepta
INSERT INTO tbl_usuario_puesto (idUsuarioPuesto, idPuesto, idSucursal, fechaInicio, fechaFin, estatus) VALUES
  (9028, 5, 1, '2024-01-15', NULL, 'A'),
  (9029, 5, 1, '2024-01-15', NULL, 'A');
SET @modo = @@SESSION.sql_mode;
SET SESSION sql_mode = REPLACE(REPLACE(@modo, 'NO_ZERO_DATE', ''), 'NO_ZERO_IN_DATE', '');
INSERT INTO tb_user (idUsuario, noEmpleado, nombres, apellidoPaterno, fechaIngresoLaboral,
                     idUsuarioPuesto, idRol, fechaBaja, fechaBloqueo, estatus, passUsuario) VALUES
  (9028, 9028, 'Persona', 'Bloqueo programado', '2024-01-15', 9028, 11, NULL, '2099-12-31', 'A', MD5('Prueba2026')),
  (9029, 9029, 'Persona', 'Bloqueo en ceros', '2024-01-15', 9029, 11, NULL, '0000-00-00', 'A', MD5('Prueba2026'));
SET SESSION sql_mode = @modo;

-- superusuarios: puede haber varios. 9031 tambien tiene el rol de administrador, y manda el de superusuario
INSERT INTO tbl_usuario_puesto (idUsuarioPuesto, idPuesto, idSucursal, fechaInicio, fechaFin, estatus) VALUES
  (9030, 4, 1, '2020-01-15', NULL, 'A'),
  (9031, 4, 3, '2020-01-15', NULL, 'A');
INSERT INTO tb_user (idUsuario, noEmpleado, nombres, apellidoPaterno, fechaIngresoLaboral,
                     idUsuarioPuesto, idRol, fechaBaja, fechaBloqueo, estatus, superusuario, passUsuario) VALUES
  (9030, 9030, 'Sistemas', 'Superusuario', '2020-01-15', 9030, 11, NULL, NULL, 'A', 1, MD5('Prueba2026')),
  (9031, 9031, 'Sistemas', 'Superusuario con rol', '2020-01-15', 9031, 11, NULL, NULL, 'A', 1, MD5('Prueba2026'));
UPDATE tb_user SET superusuario = 1 WHERE idUsuario = 9002;

-- capacitacion ya existe en el SAB real con otro uso, y MySQL no distingue mayusculas
INSERT INTO cat_aplicaciones (idAplicacion, aplicacion, nombreMostrarAplicacion) VALUES
  (1, 'Nomina', 'Nómina'),
  (2, 'PlataformaCapacitacion', 'Plataforma de capacitación');

INSERT INTO cat_roles_aplicaciones (idRol, idAplicacion, rol) VALUES
  (1, 1, 'ADMINISTRADOR'),
  (2, 2, 'ADMINISTRADOR'),
  (3, 2, 'INSTRUCTOR');

INSERT INTO tbl_permisos_especiales (idUsuario, idAplicacion, idRol, estatus) VALUES
  (9016, 2, 2, 'A'),
  (9017, 2, 3, 'A'),
  (9018, 2, 2, 'A'),
  (9018, 2, 3, 'A'),
  (9019, 2, 2, 'A'),
  (9020, 2, 3, 'I'),
  (9021, 2, NULL, 'A'),
  (9022, 1, 1, 'A'),
  (9023, 2, 2, 'A'),
  (9031, 2, 2, 'A');

INSERT INTO tbl_permisos_sucursal (idUsuario, ID_sucSIIB, idAplicacion, estatus) VALUES
  (9016, 1, 2, 'A'),
  (9016, 2, 2, 'A'),
  (9016, 3, 2, 'I'),
  (9017, 1, 2, 'A'),
  (9018, 4, 2, 'A'),
  (9018, 5, 2, 'A'),
  (9020, 2, 2, 'I'),
  (9022, 2, 1, 'A'),
  (9023, 1, 2, 'A');

-- 9010 queda sin area; 9011 tiene area aunque su puesto no la da
UPDATE tbl_usuario_puesto up
JOIN cat_puesto p ON p.idPuesto = up.idPuesto
JOIN (SELECT idSubDepartamento, MIN(idDepartamento) AS idDepartamento
      FROM tbl_departamento_subdepartamento GROUP BY idSubDepartamento) ds
  ON ds.idSubDepartamento = p.idSubdepartamento
SET up.idDepartamentoNomina = ds.idDepartamento;
UPDATE tbl_usuario_puesto SET idDepartamentoNomina = 4 WHERE idUsuarioPuesto = 9011;
