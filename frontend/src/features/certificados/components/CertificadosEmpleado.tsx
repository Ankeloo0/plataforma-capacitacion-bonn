import { RotateCw } from 'lucide-react';
import { useCallback, useState } from 'react';
import { Alerta } from '../../../components/ui/Alerta';
import { Button } from '../../../components/ui/Button';
import pagina from '../../../components/ui/Pagina.module.css';
import { Paginacion } from '../../../components/ui/Paginacion';
import { Skeleton } from '../../../components/ui/Skeleton';
import { Tabla } from '../../../components/ui/Tabla';
import { clasesTabla } from '../../../components/ui/tabla.clases';
import { useConsulta } from '../../../hooks/useConsulta';
import { fecha } from '../../../utils/formato';
import { certificadosService } from '../services/certificados.service';
import { DescargarCertificado } from './DescargarCertificado';

// En la ficha del empleado; tambien los de cursos que ya no recibe
export function CertificadosEmpleado({ sabUsuarioId }: { sabUsuarioId: number }) {
  const [{ page, limit }, setPaginacion] = useState({ page: 1, limit: 10 });
  const certificados = useConsulta(
    useCallback(() => certificadosService.listar({ page, limit, search: '', sabUsuarioId }), [sabUsuarioId, page, limit]),
  );
  const datos = certificados.datos;

  return (
    <section aria-labelledby="titulo-certificados" aria-busy={certificados.estado === 'cargando'} className={pagina.bloque}>
      <h2 id="titulo-certificados" className={pagina.seccionTitulo}>
        Certificados
      </h2>

      {certificados.estado === 'error' && (
        <div className={pagina.errorCarga}>
          <Alerta>{certificados.error.message}</Alerta>
          <Button variante="secundario" icono={RotateCw} onClick={certificados.recargar}>
            Reintentar
          </Button>
        </div>
      )}
      {!datos && certificados.estado === 'cargando' && <Skeleton alto={120} />}
      {datos?.meta.total === 0 && <p className={pagina.sinDato}>Todavía no tiene certificados.</p>}

      {datos && datos.meta.total > 0 && (
        <div>
          <Tabla titulo="Certificados del empleado">
            <thead>
              <tr>
                <th scope="col">Curso</th>
                <th scope="col">Folio</th>
                <th scope="col">Emitido</th>
                <th scope="col" className={clasesTabla.acciones}>
                  <span className="solo-lector">Acciones</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {datos.data.map((c) => (
                <tr key={c.id}>
                  <td>
                    <strong>{c.curso}</strong>
                  </td>
                  <td data-etiqueta="Folio" className="cifras-tabulares">
                    {c.folio}
                  </td>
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
          <Paginacion
            meta={datos.meta}
            nombre="certificados"
            alCambiarPagina={(nueva) => setPaginacion({ page: nueva, limit })}
            alCambiarLimite={(nuevo) => setPaginacion({ page: 1, limit: nuevo })}
          />
        </div>
      )}
    </section>
  );
}
