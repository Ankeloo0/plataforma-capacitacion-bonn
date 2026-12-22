import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { Alerta } from '../../../components/ui/Alerta';
import { AreaTexto } from '../../../components/ui/AreaTexto';
import { Button } from '../../../components/ui/Button';
import styles from '../../../components/ui/Formulario.module.css';
import type { ApiError } from '../../../services/api/client';
import type { ConfiguracionMarca, Marca } from '../types/marcas.types';

const esquema = z.object({
  instruccionesAsistente: z.string().trim().max(4000, 'Máximo 4000 caracteres.'),
});

type Datos = z.infer<typeof esquema>;

export function FormularioMarca({
  marca,
  alGuardar,
  alCancelar,
}: {
  marca: Marca;
  alGuardar: (datos: ConfiguracionMarca) => Promise<void>;
  alCancelar: () => void;
}) {
  const [errorServidor, setErrorServidor] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<Datos>({
    resolver: zodResolver(esquema),
    mode: 'onBlur',
    defaultValues: { instruccionesAsistente: marca.instruccionesAsistente ?? '' },
  });

  async function enviar(datos: Datos) {
    setErrorServidor(null);
    try {
      await alGuardar({ instruccionesAsistente: datos.instruccionesAsistente || null });
    } catch (error) {
      setErrorServidor((error as ApiError).message);
    }
  }

  return (
    <form className={styles.formulario} onSubmit={handleSubmit(enviar)} noValidate>
      {marca.sucursales > 0 && (
        <p className={styles.aviso} role="status">
          Los cambios afectan a {marca.sucursales} {marca.sucursales === 1 ? 'sucursal' : 'sucursales'} de {marca.empresas}{' '}
          {marca.empresas === 1 ? 'empresa' : 'empresas'}.
        </p>
      )}
      <AreaTexto
        etiqueta="Instrucciones del asistente para esta marca"
        placeholder="p. ej. Usa los nombres de los modelos y servicios de la marca."
        ayuda="Se agregan a las instrucciones generales cuando pregunta un empleado de una sucursal de esta marca."
        error={errors.instruccionesAsistente?.message}
        {...register('instruccionesAsistente')}
      />
      {errorServidor && <Alerta>{errorServidor}</Alerta>}
      <div className={styles.acciones}>
        <Button type="submit" cargando={isSubmitting} textoCargando="Guardando…">
          Guardar cambios
        </Button>
        <Button variante="secundario" onClick={alCancelar}>
          Cancelar
        </Button>
      </div>
    </form>
  );
}
