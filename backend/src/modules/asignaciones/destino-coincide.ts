//un empleado coincide con un destino: misma condicion que el JOIN de v_cursos_asignados.
//alias: d = cursos_destinos, e = empleados, s = sucursales (la del empleado), p = puestos (el del empleado)
export const DESTINO_COINCIDE = `(
  (   d.tipo = 'TODOS'
   OR (d.tipo = 'EMPRESA'  AND d.empresa_id  = s.empresa_id)
   OR (d.tipo = 'MARCA'    AND d.marca_id    = s.marca_id)
   OR (d.tipo = 'SUCURSAL' AND d.sucursal_id = s.id)
   OR (d.tipo = 'EMPLEADO' AND d.empleado_id = e.id))
  AND (d.area_id   IS NULL OR d.area_id   = p.area_id)
  AND (d.puesto_id IS NULL OR d.puesto_id = p.id)
)`;

//un destino llega a una sucursal si alguno de sus empleados podria recibirlo, sin mirar area ni puesto.
//alias: d = cursos_destinos, s = sucursales
export const DESTINO_LLEGA_A_SUCURSAL = `(
     d.tipo = 'TODOS'
  OR (d.tipo = 'EMPRESA'  AND d.empresa_id  = s.empresa_id)
  OR (d.tipo = 'MARCA'    AND d.marca_id    = s.marca_id)
  OR (d.tipo = 'SUCURSAL' AND d.sucursal_id = s.id)
  OR (d.tipo = 'EMPLEADO' AND EXISTS (
        SELECT 1 FROM empleados de JOIN usuarios du ON du.id = de.usuario_id
        WHERE de.id = d.empleado_id AND du.sucursal_id = s.id))
)`;
