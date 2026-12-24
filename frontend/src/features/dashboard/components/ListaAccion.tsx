import { BookOpen, ClipboardCheck, FileText, RotateCw, type LucideIcon } from 'lucide-react';
import { useCallback, useId, useState } from 'react';
import { Link } from 'react-router';
import { Avatar } from '../../../components/ui/Avatar';
import { Button } from '../../../components/ui/Button';
import { Paginacion } from '../../../components/ui/Paginacion';
import { Skeleton } from '../../../components/ui/Skeleton';
import { useConsulta } from '../../../hooks/useConsulta';
import { dashboardService, type ConsultaDashboard } from '../services/dashboard.service';
import type { TipoLista } from '../types/dashboard.types';
import { LIMITES_DASHBOARD } from '../utils/desglose';
import { LISTAS, type Enlaces, type FilaLista, type TipoFila } from '../utils/listas';
import styles from './ListaAccion.module.css';

const ICONO: Record<Exclude<TipoFila, 'persona'>, LucideIcon> = { curso: BookOpen, evaluacion: ClipboardCheck, material: FileText };

// Una lista para actuar, de 5 en 5 por paginas, a todo el ancho, con las iniciales o el icono de cada fila,
// su contexto, una barra si la cifra es un porcentaje y la cifra a la derecha; cada fila lleva a su ficha si se puede
export function ListaAccion({ tipo, consulta, enlaces }: { tipo: TipoLista; consulta: ConsultaDashboard; enlaces: Enlaces }) {
  const idTitulo = useId();
  const definicion = LISTAS[tipo];
  const [pagina, setPagina] = useState({ page: 1, limit: LIMITES_DASHBOARD[0] });
  //otros filtros: vuelve a la primera pagina
  const [consultaAnterior, setConsultaAnterior] = useState(consulta);
  if (consulta !== consultaAnterior) {
    setConsultaAnterior(consulta);
    setPagina((p) => ({ ...p, page: 1 }));
  }
  const datos = useConsulta(useCallback(() => dashboardService.lista(tipo, consulta, pagina), [tipo, consulta, pagina]));
  //cada definicion convierte las filas de su propio tipo
  const filas = datos.datos ? (definicion.filas as (d: unknown, e: Enlaces) => FilaLista[])(datos.datos.data, enlaces) : null;
  //el lugar sigue contando en las paginas siguientes
  const desde = (pagina.page - 1) * pagina.limit;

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
              {definicion.ranking && (
                <span className={`${styles.posicion} cifras-tabulares`} aria-hidden="true">
                  {desde + i + 1}
                </span>
              )}
              <Inicio fila={fila} lugar={definicion.ranking ? desde + i : null} />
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
              {fila.avance != null && (
                <span className={styles.riel} aria-hidden="true">
                  <span style={{ transform: `scaleX(${Math.min(100, Math.max(0, fila.avance)) / 100})` }} />
                </span>
              )}
              <span className={styles.cifra}>
                <span className={`${styles.valor} cifras-tabulares`}>{fila.valor}</span>
                <span className={`${styles.detalle} cifras-tabulares`}>{fila.detalle}</span>
              </span>
            </li>
          ))}
        </ol>
      )}

      {datos.datos && datos.datos.meta.total > LIMITES_DASHBOARD[0] && (
        <Paginacion
          meta={datos.datos.meta}
          nombre={definicion.plural}
          limites={LIMITES_DASHBOARD}
          alCambiarPagina={(page) => setPagina((p) => ({ ...p, page }))}
          alCambiarLimite={(limit) => setPagina({ page: 1, limit })}
        />
      )}
    </section>
  );
}

//las personas llevan sus iniciales (con anillo dorado los tres primeros de un reconocimiento); lo demas, su icono
function Inicio({ fila, lugar }: { fila: FilaLista; lugar: number | null }) {
  if (fila.tipo === 'persona') {
    const [nombres, ...resto] = fila.principal.split(' ');
    return (
      <span className={lugar !== null && lugar < 3 ? styles.podio : undefined}>
        <Avatar id={fila.id} nombres={nombres} apellidoPaterno={resto[0]} tamano={48} decorativo />
      </span>
    );
  }
  const Icono = ICONO[fila.tipo];
  return (
    <span className={styles.icono} aria-hidden="true">
      <Icono size={22} strokeWidth={1.75} />
    </span>
  );
}
