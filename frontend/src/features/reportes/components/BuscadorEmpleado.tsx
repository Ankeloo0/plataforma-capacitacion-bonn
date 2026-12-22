import { UserRound } from 'lucide-react';
import { useCallback, useState } from 'react';
import { Alerta } from '../../../components/ui/Alerta';
import { Button } from '../../../components/ui/Button';
import { CampoBusqueda } from '../../../components/ui/CampoBusqueda';
import { useConsulta } from '../../../hooks/useConsulta';
import type { FiltroSucursales } from '../../selector-sucursales/utils/seleccion';
import { reportesService } from '../services/reportes.service';
import type { EmpleadoEncontrado } from '../types/reportes.types';
import styles from './BuscadorEmpleado.module.css';

const MINIMO_LETRAS = 2;

interface BuscadorEmpleadoProps {
  sucursales: FiltroSucursales;
  elegido: EmpleadoEncontrado | null;
  alElegir: (empleado: EmpleadoEncontrado | null) => void;
}

function Empleado({ empleado }: { empleado: EmpleadoEncontrado }) {
  return (
    <span className={styles.empleado}>
      <span className={styles.nombre}>{empleado.nombre}</span>
      <span className={styles.detalle}>
        {[empleado.numero && `Núm. ${empleado.numero}`, empleado.sucursal, !empleado.activo && 'Dado de baja'].filter(Boolean).join(' · ')}
      </span>
    </span>
  );
}

//el historial es de un empleado: se busca por nombre o numero, tambien entre los dados de baja
export function BuscadorEmpleado({ sucursales, elegido, alElegir }: BuscadorEmpleadoProps) {
  const [texto, setTexto] = useState('');
  const resultados = useConsulta(
    useCallback(
      () => (texto.length < MINIMO_LETRAS ? Promise.resolve<EmpleadoEncontrado[]>([]) : reportesService.buscarEmpleados(texto, sucursales)),
      [texto, sucursales],
    ),
  );

  if (elegido) {
    return (
      <div className={styles.elegido}>
        <UserRound size={20} strokeWidth={1.75} aria-hidden="true" className={styles.icono} />
        <Empleado empleado={elegido} />
        <Button variante="texto" tamano="compacto" onClick={() => alElegir(null)}>
          Cambiar
        </Button>
      </div>
    );
  }

  const lista = resultados.datos ?? [];
  return (
    <div className={styles.buscador}>
      <span className={styles.etiqueta}>Empleado</span>
      <CampoBusqueda etiqueta="Buscar empleado" placeholder="Nombre o número de empleado" valor={texto} alBuscar={setTexto} />
      {resultados.estado === 'error' && <Alerta>{resultados.error.message}</Alerta>}
      {texto.length >= MINIMO_LETRAS && resultados.estado === 'listo' && lista.length === 0 && (
        <p className={styles.aviso}>Ningún empleado de tus sucursales coincide.</p>
      )}
      {lista.length > 0 && (
        <ul className={styles.resultados} aria-label="Empleados encontrados">
          {lista.map((e) => (
            <li key={e.sabUsuarioId}>
              <button type="button" className={styles.opcion} onClick={() => alElegir(e)}>
                <Empleado empleado={e} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
