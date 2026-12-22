import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { Alerta } from '../../../components/ui/Alerta';
import { Button } from '../../../components/ui/Button';
import styles from '../../../components/ui/Formulario.module.css';
import { Input } from '../../../components/ui/Input';
import type { ApiError } from '../../../services/api/client';
import type { ConfiguracionEmpresa, Empresa } from '../types/empresas.types';

const esquema = z.object({
  prefijoFolio: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9]{2,6}$/, 'De 2 a 6 letras sin acentos o números, por ejemplo GB.'),
  firmanteNombre: z.string().trim().max(150, 'Máximo 150 caracteres.'),
  firmanteCargo: z.string().trim().max(150, 'Máximo 150 caracteres.'),
});

type Datos = z.infer<typeof esquema>;

export function FormularioEmpresa({
  empresa,
  alGuardar,
  alCancelar,
}: {
  empresa: Empresa;
  alGuardar: (datos: ConfiguracionEmpresa) => Promise<void>;
  alCancelar: () => void;
}) {
  const [errorServidor, setErrorServidor] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<Datos>({
    resolver: zodResolver(esquema),
    mode: 'onBlur',
    defaultValues: {
      prefijoFolio: empresa.prefijoFolio,
      firmanteNombre: empresa.firmanteNombre ?? '',
      firmanteCargo: empresa.firmanteCargo ?? '',
    },
  });

  async function enviar(datos: Datos) {
    setErrorServidor(null);
    try {
      await alGuardar({ prefijoFolio: datos.prefijoFolio, firmanteNombre: datos.firmanteNombre || null, firmanteCargo: datos.firmanteCargo || null });
    } catch (error) {
      const { code, message } = error as ApiError;
      if (code === 'EMPRESA_PREFIJO_DUPLICADO') setError('prefijoFolio', { message }, { shouldFocus: true });
      else setErrorServidor(message);
    }
  }

  return (
    <form className={styles.formulario} onSubmit={handleSubmit(enviar)} noValidate>
      <p className={styles.nota}>Los campos con * son obligatorios.</p>
      <Input
        etiqueta="Prefijo del folio"
        required
        placeholder="p. ej. GB"
        maxLength={6}
        autoCapitalize="characters"
        spellCheck={false}
        ayuda="Con él empiezan los folios de sus certificados, como GB-2026-000123. Los ya emitidos conservan su folio."
        error={errors.prefijoFolio?.message}
        {...register('prefijoFolio')}
      />
      <Input
        etiqueta="Firmante del certificado"
        placeholder="p. ej. Laura Peña Ruiz"
        ayuda="Sin firmante, el certificado se emite sin bloque de firma. Los ya emitidos no cambian."
        error={errors.firmanteNombre?.message}
        {...register('firmanteNombre')}
      />
      <Input etiqueta="Cargo del firmante" placeholder="p. ej. Dirección de Recursos Humanos" error={errors.firmanteCargo?.message} {...register('firmanteCargo')} />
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
