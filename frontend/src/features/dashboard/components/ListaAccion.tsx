import { RotateCw } from 'lucide-react';
import { useCallback, useId } from 'react';
import { Link } from 'react-router';
import { Button } from '../../../components/ui/Button';
import { Skeleton } from '../../../components/ui/Skeleton';
import { useConsulta } from '../../../hooks/useConsulta';
import { dashboardService, type ConsultaDashboard } from '../services/dashboard.service';
import type { TipoLista } from '../types/dashboard.types';
import { LISTAS, type Enlaces, type FilaLista } from '../utils/listas';
import styles from './ListaAccion.module.css';

// Una lista para actuar: top 5 con su cifra a la derecha; cada fila lleva a su ficha si se puede
export function ListaAccion({ tipo, consulta, enlaces }: { tipo: TipoLista; consulta: ConsultaDashboard; enlaces: Enlaces }) {
  const idTitulo = useId();
  const definicion = LISTAS[tipo];
  const datos = useConsulta(useCallback(() => dashboardService.lista(tipo, consulta), [tipo, consulta]));
  //cada definicion convierte las filas de su propio tipo
  const filas = datos.datos ? (definicion.filas as (d: unknown, e: Enlaces) => FilaLista[])(datos.datos, enlaces) : null;

  return (
    <section className={styles.lista} aria-labelledby={idTitulo} aria-busy={datos.estado === 'cargando'}>
      <header className={styles.encabezado}>
        <h3 id={idTitulo} className={styles.titulo}>
          {definicion.titulo}
        </h3>
        <p className={styles.nota}>{definicion.nota}</p>
      </header>

      {datos.estado === 'error' && !filas && (
        <div className={styles.error}>
          <p>No se pudo cargar la lista.</p>
          <Button variante="texto" tamano="compacto" icono={RotateCw} onClick={datos.recargar}>
            Reintentar
          </Button>
        </div>
      )}

      {!filas && datos.estado === 'cargando' && (
        <div className={styles.cargando}>
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} alto={44} />
          ))}
        </div>
      )}

      {filas && filas.length === 0 && <p className={styles.vacio}>{definicion.vacio}</p>}

      {filas && filas.length > 0 && (
        <ol className={styles.filas}>
          {filas.map((fila, i) => (
            <li key={fila.id} className={styles.fila}>
              <span className={`${styles.posicion} cifras-tabulares`} aria-hidden="true">
                {i + 1}
              </span>
              <span className={styles.textos}>
                {fila.enlace ? (
                  <Link to={fila.enlace} className={styles.principal}>
                    {fila.principal}
                  </Link>
                ) : (
                  <span className={styles.principal}>{fila.principal}</span>
                )}
                <span className={`${styles.secundario} cifras-tabulares`}>{fila.secundario}</span>
              </span>
              <span className={styles.cifra}>
                <span className={`${styles.valor} cifras-tabulares`}>{fila.valor}</span>
                <span className={`${styles.detalle} cifras-tabulares`}>{fila.detalle}</span>
              </span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
