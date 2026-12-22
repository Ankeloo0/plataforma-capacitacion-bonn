import { CircleAlert, RotateCw, SearchX, Users } from 'lucide-react';
import { useCallback, useState } from 'react';
import { Alerta } from '../../../components/ui/Alerta';
import { Button } from '../../../components/ui/Button';
import { BarraFiltros } from '../../../components/ui/BarraFiltros';
import { CampoBusqueda } from '../../../components/ui/CampoBusqueda';
import { Chip } from '../../../components/ui/Chip';
import { EstadoVacio } from '../../../components/ui/EstadoVacio';
import { Paginacion } from '../../../components/ui/Paginacion';
import { Skeleton } from '../../../components/ui/Skeleton';
import { Tabla } from '../../../components/ui/Tabla';
import { clasesTabla } from '../../../components/ui/tabla.clases';
import { useConsulta } from '../../../hooks/useConsulta';
import { fecha, fechaDia } from '../../../utils/formato';
import { destinosService } from '../services/destinos.service';
import type { Curso } from '../types/cursos.types';
import type { Asignado, Destino, FiltrosAsignados } from '../types/destinos.types';
import { destinoEnLinea, hoy } from '../utils/destino';
import styles from './DestinosCurso.module.css';

const nombre = (a: Asignado) => [a.nombres, a.apellidoPaterno, a.apellidoMaterno].filter(Boolean).join(' ');

// A quien llega el curso publicado: desde cuando lo tiene cada empleado, su fecha limite
// y por que destinos le llega. El administrador solo ve los de sus sucursales.
export function AsignadosCurso({ curso, destinos, esSuperusuario }: { curso: Curso; destinos: Destino[]; esSuperusuario: boolean }) {
  const [filtros, setFiltros] = useState<FiltrosAsignados>({ page: 1, limit: 20, search: '' });
  const publicado = curso.estado === 'PUBLICADO';
  const consulta = useConsulta(
    useCallback(() => (publicado ? destinosService.listarAsignados(curso.id, filtros) : Promise.resolve(null)), [curso.id, filtros, publicado]),
  );
  const buscar = useCallback((search: string) => setFiltros((f) => ({ ...f, page: 1, search })), []);

  if (!publicado) {
    return (
      <EstadoVacio icono={Users} titulo="Todavía no llega a nadie">
        <p>
          {curso.estado === 'BORRADOR'
            ? 'Al publicarlo, llegará a los empleados de sus destinos y cada uno tendrá su fecha de asignación y su plazo.'
            : 'Un curso archivado no está pendiente para nadie. Al reactivarlo, quienes ya lo tenían conservan su fecha.'}
        </p>
      </EstadoVacio>
    );
  }

  const datos = consulta.datos;
  const vigente = hoy();
  const porDestino = (ids: string[]) =>
    ids
      .map((id) => destinos.find((d) => d.id === id))
      .filter((d): d is Destino => d !== undefined)
      .map(destinoEnLinea);

  return (
    <section className={styles.seccion} aria-label="A quién llega el curso">
      <BarraFiltros total={datos?.meta.total}>
        <CampoBusqueda etiqueta="Buscar empleados" placeholder="Buscar por nombre o número" valor={filtros.search} alBuscar={buscar} />
      </BarraFiltros>

      {consulta.estado === 'error' && (
        <div className={styles.error}>
          <Alerta>{consulta.error.message}</Alerta>
          <Button variante="secundario" icono={RotateCw} onClick={consulta.recargar}>
            Reintentar
          </Button>
        </div>
      )}

      {!datos && consulta.estado === 'cargando' && <Skeleton alto={160} />}

      {datos && datos.meta.total === 0 && (
        <EstadoVacio icono={filtros.search ? SearchX : Users} titulo={filtros.search ? 'Ningún empleado coincide con la búsqueda' : 'Todavía no llega a nadie'}>
          <p>{filtros.search ? 'Revisa el nombre o el número.' : 'Agrega un destino para que el curso llegue a los empleados.'}</p>
        </EstadoVacio>
      )}

      {datos && datos.meta.total > 0 && (
        <div aria-busy={consulta.estado === 'cargando'}>
          <Tabla titulo="Empleados que reciben el curso">
            <thead>
              <tr>
                <th scope="col">Empleado</th>
                <th scope="col">Puesto</th>
                <th scope="col">Sucursal</th>
                <th scope="col">Lo recibió</th>
                <th scope="col">Fecha límite</th>
                <th scope="col">Le llega por</th>
              </tr>
            </thead>
            <tbody>
              {datos.data.map((a) => (
                <tr key={a.sabUsuarioId}>
                  <td>
                    <strong>{nombre(a)}</strong>
                    <span className={`${clasesTabla.secundario} cifras-tabulares`}>No. {a.numeroEmpleado}</span>
                  </td>
                  <td data-etiqueta="Puesto">
                    {a.puesto ?? <span className={clasesTabla.secundario}>Sin puesto en SAB</span>}
                    {a.area && <span className={clasesTabla.secundario}>{a.area}</span>}
                  </td>
                  <td data-etiqueta="Sucursal">
                    {a.sucursal}
                    <span className={clasesTabla.secundario}>{a.empresa}</span>
                  </td>
                  <td data-etiqueta="Lo recibió" className="cifras-tabulares">
                    {a.asignadoEn ? fecha(a.asignadoEn) : 'Pendiente'}
                  </td>
                  <td data-etiqueta="Fecha límite" className="cifras-tabulares">
                    {!a.fechaLimite ? (
                      'Sin plazo'
                    ) : a.fechaLimite < vigente ? (
                      <Chip tono="critico" icono={CircleAlert}>
                        Venció el {fechaDia(a.fechaLimite)}
                      </Chip>
                    ) : (
                      fechaDia(a.fechaLimite)
                    )}
                  </td>
                  <td data-etiqueta="Le llega por">
                    {porDestino(a.destinoIds).map((texto) => (
                      <span key={texto} className={styles.via}>
                        {texto}
                      </span>
                    ))}
                  </td>
                </tr>
              ))}
            </tbody>
          </Tabla>
          <Paginacion
            meta={datos.meta}
            nombre="empleados"
            alCambiarPagina={(page) => setFiltros((f) => ({ ...f, page }))}
            alCambiarLimite={(limit) => setFiltros((f) => ({ ...f, page: 1, limit }))}
          />
        </div>
      )}
      {!esSuperusuario && <p className={styles.nota}>Solo ves a los empleados de tus sucursales.</p>}
    </section>
  );
}
