import { Award, RotateCw } from 'lucide-react';
import { useCallback } from 'react';
import { Alerta } from '../../../components/ui/Alerta';
import { Button } from '../../../components/ui/Button';
import { EncabezadoPagina } from '../../../components/ui/EncabezadoPagina';
import { EstadoVacio } from '../../../components/ui/EstadoVacio';
import pagina from '../../../components/ui/Pagina.module.css';
import { Skeleton } from '../../../components/ui/Skeleton';
import { useConsulta } from '../../../hooks/useConsulta';
import { fecha } from '../../../utils/formato';
import { DescargarCertificado } from '../components/DescargarCertificado';
import { certificadosService } from '../services/certificados.service';
import styles from './MisCertificadosPage.module.css';

// Sus certificados, tambien los de cursos que ya no recibe
export function MisCertificadosPage() {
  const consulta = useConsulta(useCallback(() => certificadosService.misCertificados(), []));
  const lista = consulta.datos;

  return (
    <>
      <EncabezadoPagina
        etiqueta="Mi formación"
        titulo="Mis certificados"
        descripcion="Los certificados de los cursos que aprobaste. Puedes descargarlos cuando quieras."
      />

      {consulta.estado === 'error' && (
        <div className={pagina.errorCarga}>
          <Alerta>{consulta.error.message}</Alerta>
          <Button variante="secundario" icono={RotateCw} onClick={consulta.recargar}>
            Reintentar
          </Button>
        </div>
      )}

      {!lista && consulta.estado === 'cargando' && (
        <div className={styles.cargando} aria-busy="true" aria-label="Cargando mis certificados">
          <Skeleton alto={180} />
          <Skeleton alto={180} />
        </div>
      )}

      {lista && lista.length === 0 && (
        <EstadoVacio icono={Award} titulo="Aún no tienes certificados">
          <p>Cuando apruebes la evaluación final de un curso, tu certificado aparecerá aquí.</p>
        </EstadoVacio>
      )}

      {lista && lista.length > 0 && (
        <ul className={styles.lista} aria-label="Mis certificados">
          {lista.map((c) => (
            <li key={c.id} className={styles.fila}>
              <span className={styles.insignia} aria-hidden="true">
                <Award size={26} strokeWidth={1.6} />
              </span>
              <div className={styles.datos}>
                <h2 className={styles.curso}>{c.curso}</h2>
                <p className={`${styles.detalle} cifras-tabulares`}>
                  Folio {c.folio} · {fecha(c.emitidoEn)} · {c.empresa}
                </p>
              </div>
              <DescargarCertificado id={c.id} variante="secundario" etiquetaAccesible={`Descargar certificado de ${c.curso}`}>
                Descargar
              </DescargarCertificado>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
