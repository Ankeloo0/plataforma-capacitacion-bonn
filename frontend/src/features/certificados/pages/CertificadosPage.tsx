import { Award, RotateCw, SearchX } from 'lucide-react';
import { useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router';
import { Alerta } from '../../../components/ui/Alerta';
import { Button } from '../../../components/ui/Button';
import { BarraFiltros } from '../../../components/ui/BarraFiltros';
import { CampoBusqueda } from '../../../components/ui/CampoBusqueda';
import { EncabezadoPagina } from '../../../components/ui/EncabezadoPagina';
import { EstadoVacio } from '../../../components/ui/EstadoVacio';
import styles from '../../../components/ui/Pagina.module.css';
import { Paginacion } from '../../../components/ui/Paginacion';
import { Skeleton } from '../../../components/ui/Skeleton';
import { Tabla } from '../../../components/ui/Tabla';
import { clasesTabla } from '../../../components/ui/tabla.clases';
import { useConsulta } from '../../../hooks/useConsulta';
import { fecha } from '../../../utils/formato';
import { useSeleccionStore } from '../../selector-sucursales/stores/seleccion.store';
import { filtroDeSeleccion } from '../../selector-sucursales/utils/seleccion';
import { DescargarCertificado } from '../components/DescargarCertificado';
import { certificadosService } from '../services/certificados.service';
import type { FiltrosCertificados } from '../types/certificados.types';

function leerFiltros(params: URLSearchParams): FiltrosCertificados {
  return {
    page: Number(params.get('page')) || 1,
    limit: Number(params.get('limit')) || 20,
    search: params.get('search') ?? '',
  };
}

// Certificados de los empleados de sus sucursales, con busqueda por folio. Los filtros viven en la URL.
export function CertificadosPage() {
  const [params, setParams] = useSearchParams();
  const filtros = useMemo(() => leerFiltros(params), [params]);
  const seleccion = useSeleccionStore((s) => s.seleccion);
  const consulta = useConsulta(useCallback(() => certificadosService.listar(filtros, filtroDeSeleccion(seleccion)), [filtros, seleccion]));
  const pagina = consulta.datos;

  const cambiarFiltros = useCallback(
    (cambios: Partial<FiltrosCertificados>) => {
      const siguientes = { ...filtros, page: 1, ...cambios };
      const nuevos = new URLSearchParams();
      if (siguientes.page > 1) nuevos.set('page', String(siguientes.page));
      if (siguientes.limit !== 20) nuevos.set('limit', String(siguientes.limit));
      if (siguientes.search) nuevos.set('search', siguientes.search);
      setParams(nuevos, { replace: true });
    },
    [filtros, setParams],
  );
  const buscar = useCallback((search: string) => cambiarFiltros({ search }), [cambiarFiltros]);

  return (
    <>
      <EncabezadoPagina
        etiqueta="Formación"
        titulo="Certificados"
        descripcion="Los que obtuvieron los empleados al aprobar la evaluación final de un curso."
      />

      <BarraFiltros total={pagina?.meta.total}>
        <CampoBusqueda etiqueta="Buscar certificados" placeholder="Buscar por folio, empleado o curso" valor={filtros.search} alBuscar={buscar} />
      </BarraFiltros>

      {consulta.estado === 'error' && (
        <div className={styles.errorCarga}>
          <Alerta>{consulta.error.message}</Alerta>
          <Button variante="secundario" icono={RotateCw} onClick={consulta.recargar}>
            Reintentar
          </Button>
        </div>
      )}

      {!pagina && consulta.estado === 'cargando' && <TablaCargando />}

      {pagina && pagina.meta.total === 0 && !filtros.search && (
        <EstadoVacio icono={Award} titulo="Todavía no hay certificados">
          <p>Se emiten solos cuando un empleado aprueba la evaluación final de un curso.</p>
        </EstadoVacio>
      )}

      {pagina && pagina.meta.total === 0 && filtros.search && (
        <EstadoVacio
          icono={SearchX}
          titulo="Ningún certificado coincide con la búsqueda"
          accion={
            <Button variante="secundario" onClick={() => setParams({}, { replace: true })}>
              Limpiar búsqueda
            </Button>
          }
        >
          <p>Revisa el folio, por ejemplo GB-2026-000123.</p>
        </EstadoVacio>
      )}

      {pagina && pagina.meta.total > 0 && (
        <div aria-busy={consulta.estado === 'cargando'}>
          <Tabla titulo="Certificados de mis sucursales">
            <thead>
              <tr>
                <th scope="col">Folio</th>
                <th scope="col">Empleado</th>
                <th scope="col">Curso</th>
                <th scope="col">Emitido</th>
                <th scope="col" className={clasesTabla.acciones}>
                  <span className="solo-lector">Acciones</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {pagina.data.map((c) => (
                <tr key={c.id}>
                  <td className="cifras-tabulares">
                    <strong>{c.folio}</strong>
                  </td>
                  <td data-etiqueta="Empleado">
                    {c.empleado}
                    <span className={clasesTabla.secundario}>
                      {c.sucursal} · {c.empresa}
                    </span>
                  </td>
                  <td data-etiqueta="Curso">{c.curso}</td>
                  <td data-etiqueta="Emitido" className="cifras-tabulares">
                    {fecha(c.emitidoEn)}
                  </td>
                  <td className={clasesTabla.acciones}>
                    <DescargarCertificado id={c.id} variante="secundario" etiquetaAccesible={`Descargar certificado ${c.folio}`}>
                      Descargar
                    </DescargarCertificado>
                  </td>
                </tr>
              ))}
            </tbody>
          </Tabla>
          <Paginacion meta={pagina.meta} nombre="certificados" alCambiarPagina={(page) => cambiarFiltros({ page })} alCambiarLimite={(limit) => cambiarFiltros({ limit })} />
        </div>
      )}
    </>
  );
}

function TablaCargando() {
  return (
    <div className={styles.cargando} aria-busy="true" aria-label="Cargando certificados">
      {Array.from({ length: 5 }, (_, i) => (
        <div key={i} className={styles.filaCargando}>
          <Skeleton ancho="40%" alto={14} />
          <Skeleton ancho="60%" alto={14} />
          <Skeleton ancho="50%" alto={14} />
          <Skeleton ancho={88} alto={14} />
        </div>
      ))}
    </div>
  );
}
