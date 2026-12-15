import { RotateCw } from 'lucide-react';
import { useCallback } from 'react';
import { Alerta } from '../../../components/ui/Alerta';
import { Button } from '../../../components/ui/Button';
import { EncabezadoPagina } from '../../../components/ui/EncabezadoPagina';
import { Skeleton } from '../../../components/ui/Skeleton';
import { Tarjeta } from '../../../components/ui/Tarjeta';
import { mostrarToast } from '../../../components/ui/toast.store';
import { useConsulta } from '../../../hooks/useConsulta';
import { FormularioConfiguracion } from '../components/FormularioConfiguracion';
import { configuracionAsistenteService } from '../services/configuracion-asistente.service';
import type { DatosConfiguracion } from '../types/asistente.types';
import styles from './ConfiguracionAsistentePage.module.css';

export function ConfiguracionAsistentePage() {
  const consulta = useConsulta(useCallback(() => configuracionAsistenteService.obtener(), []));
  const { datos } = consulta;

  async function guardar(cambios: DatosConfiguracion) {
    const guardada = await configuracionAsistenteService.guardar(cambios);
    consulta.reemplazar(guardada);
    mostrarToast('Configuración guardada');
    return guardada;
  }

  return (
    <>
      <EncabezadoPagina titulo="Asistente" descripcion="El modelo de lenguaje que responde preguntas sobre los cursos en toda la plataforma." />
      <div className={styles.contenido}>
        {consulta.estado === 'error' && !datos && (
          <div className={styles.estado}>
            <Alerta>{consulta.error.message}</Alerta>
            <Button variante="secundario" icono={RotateCw} onClick={consulta.recargar}>
              Reintentar
            </Button>
          </div>
        )}
        {consulta.estado === 'cargando' && !datos && (
          <div className={styles.estado} aria-busy="true" aria-label="Cargando la configuración">
            <Skeleton ancho="60%" alto={24} />
            <Skeleton ancho="100%" alto={46} />
            <Skeleton ancho="100%" alto={46} />
          </div>
        )}
        {datos && (
          <>
            {datos.claveIlegible && (
              <Alerta>La clave guardada ya no se puede leer y el asistente no está disponible. Escribe la clave de API otra vez y guarda.</Alerta>
            )}
            <Tarjeta titulo="Configuración">
              <FormularioConfiguracion configuracion={datos} alGuardar={guardar} />
            </Tarjeta>
          </>
        )}
      </div>
    </>
  );
}
