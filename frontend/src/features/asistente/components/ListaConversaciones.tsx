import { Plus } from 'lucide-react';
import { useCallback, useState } from 'react';
import { Link } from 'react-router';
import { Alerta } from '../../../components/ui/Alerta';
import { Button } from '../../../components/ui/Button';
import { Skeleton } from '../../../components/ui/Skeleton';
import { useConsulta } from '../../../hooks/useConsulta';
import { fecha } from '../../../utils/formato';
import { asistenteService } from '../services/asistente.service';
import styles from './ListaConversaciones.module.css';

//`version` cambia con cada respuesta: la conversacion sube al principio de la lista
export function ListaConversaciones({ actual, version, alEmpezar }: { actual: string | null; version: number; alEmpezar: () => void }) {
  const [pagina, setPagina] = useState(1);
  // oxlint-disable-next-line react/exhaustive-deps
  const consulta = useConsulta(useCallback(() => asistenteService.listar(pagina), [pagina, version]));
  const { datos } = consulta;

  return (
    <nav className={styles.lista} aria-label="Conversaciones">
      <Button variante="secundario" icono={Plus} onClick={alEmpezar}>
        Nueva conversación
      </Button>
      {consulta.estado === 'error' && <Alerta>{consulta.error.message}</Alerta>}
      {!datos && consulta.estado === 'cargando' && <Skeleton alto={56} />}
      {datos?.data.length === 0 && <p className={styles.vacia}>Aquí quedarán tus conversaciones. Solo tú puedes verlas.</p>}
      {datos && datos.data.length > 0 && (
        <ul>
          {datos.data.map((c) => (
            <li key={c.id}>
              <Link to={`/asistente?c=${c.id}`} className={styles.conversacion} aria-current={c.id === actual ? 'page' : undefined}>
                <span className={styles.titulo}>{c.titulo}</span>
                <span className={styles.fecha}>{fecha(c.actualizadoEn)}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {datos && datos.meta.totalPages > 1 && (
        <div className={styles.paginas}>
          <Button variante="texto" tamano="compacto" disabled={pagina === 1} onClick={() => setPagina(pagina - 1)}>
            Más recientes
          </Button>
          <Button variante="texto" tamano="compacto" disabled={pagina >= datos.meta.totalPages} onClick={() => setPagina(pagina + 1)}>
            Anteriores
          </Button>
        </div>
      )}
    </nav>
  );
}
