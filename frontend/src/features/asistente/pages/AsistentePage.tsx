import { useCallback, useState } from 'react';
import { Navigate, useSearchParams } from 'react-router';
import { Alerta } from '../../../components/ui/Alerta';
import { EncabezadoPagina } from '../../../components/ui/EncabezadoPagina';
import { Skeleton } from '../../../components/ui/Skeleton';
import { useConsulta } from '../../../hooks/useConsulta';
import { puede, usaPermisos } from '../../../utils/permisos';
import { rutaInicio } from '../../../utils/rutas';
import { useAuthStore } from '../../auth/stores/auth.store';
import { Chat } from '../components/Chat';
import { ListaConversaciones } from '../components/ListaConversaciones';
import { asistenteService } from '../services/asistente.service';
import type { ConversacionDetalle } from '../types/asistente.types';
import styles from './AsistentePage.module.css';

// preguntar sobre los cursos y volver a las conversaciones anteriores
export function AsistentePage() {
  const usuario = useAuthStore((s) => s.usuario);
  if (usuario && usaPermisos(usuario.rol) && !puede(usuario, 'ASISTENTE_USAR')) return <Navigate to={rutaInicio(usuario.rol)} replace />;
  return <Asistente />;
}

function Asistente() {
  const [params, setParams] = useSearchParams();
  const id = params.get('c');
  //la ultima respuesta trae la conversacion completa: no se vuelve a pedir
  const [reciente, setReciente] = useState<ConversacionDetalle | null>(null);
  const [respuestas, setRespuestas] = useState(0);
  //cada "Nueva conversacion" empieza con el campo vacio
  const [nuevas, setNuevas] = useState(0);

  //una conversacion nueva conserva su clave al recibir id: si cambiara, el campo perderia el foco
  const [claveReciente, setClaveReciente] = useState('');

  const yaCargada = reciente?.id === id;
  const clave = yaCargada ? claveReciente : (id ?? `nueva-${nuevas}`);
  const consulta = useConsulta(useCallback(async () => (id && !yaCargada ? asistenteService.obtener(id) : null), [id, yaCargada]));
  const cargada = consulta.datos?.id === id ? consulta.datos : null;
  const conversacion = yaCargada ? reciente : cargada;

  function alResponder(actualizada: ConversacionDetalle, sigueAbierta: boolean) {
    setRespuestas((n) => n + 1);
    if (!sigueAbierta) return;
    setReciente(actualizada);
    setClaveReciente(clave);
    if (actualizada.id !== id) setParams({ c: actualizada.id }, { replace: true, flushSync: true });
  }

  function empezar() {
    setNuevas((n) => n + 1);
    setParams({});
  }

  return (
    <>
      <EncabezadoPagina titulo="Asistente" descripcion="Resuelve tus dudas con el contenido de tus cursos." />
      <div className={styles.columnas}>
        {id && !conversacion ? (
          consulta.estado === 'error' ? (
            <Alerta>{consulta.error.message}</Alerta>
          ) : (
            <div aria-busy="true" aria-label="Cargando la conversación">
              <Skeleton alto={320} />
            </div>
          )
        ) : (
          <Chat key={clave} conversacion={conversacion} alResponder={alResponder} />
        )}
        <ListaConversaciones actual={id} version={respuestas} alEmpezar={empezar} />
      </div>
    </>
  );
}
