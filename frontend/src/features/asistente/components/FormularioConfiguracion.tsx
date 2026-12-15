import { zodResolver } from '@hookform/resolvers/zod';
import { PlugZap } from 'lucide-react';
import { useId, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { z } from 'zod';
import { Alerta } from '../../../components/ui/Alerta';
import { AreaTexto } from '../../../components/ui/AreaTexto';
import { Button } from '../../../components/ui/Button';
import formulario from '../../../components/ui/Formulario.module.css';
import { Input } from '../../../components/ui/Input';
import { Select } from '../../../components/ui/Select';
import type { ApiError } from '../../../services/api/client';
import { configuracionAsistenteService } from '../services/configuracion-asistente.service';
import type { ConfiguracionAsistente, DatosConexion, DatosConfiguracion, ResultadoPrueba } from '../types/asistente.types';
import styles from './FormularioConfiguracion.module.css';

const PROVEEDORES = [
  { valor: 'GROQ', etiqueta: 'Groq' },
  { valor: 'OPENAI', etiqueta: 'OpenAI' },
  { valor: 'OLLAMA', etiqueta: 'Modelo local (Ollama)' },
];

const MODELO_INICIAL = 'openai/gpt-oss-120b';

const esquema = z.object({
  activo: z.boolean(),
  proveedor: z.enum(['GROQ', 'OPENAI', 'OLLAMA']),
  urlBase: z
    .string()
    .trim()
    .max(300, 'Máximo 300 caracteres.')
    .refine((v) => v === '' || /^https?:\/\/\S+$/.test(v), 'Escribe una dirección completa, con http:// o https://.'),
  modelo: z.string().trim().min(1, 'Escribe el nombre del modelo.').max(100, 'Máximo 100 caracteres.'),
  apiKey: z.string().trim().max(500, 'Máximo 500 caracteres.'),
  temperatura: z.number(),
  maxTokensRespuesta: z
    .string()
    .trim()
    .refine((v) => /^\d+$/.test(v) && Number(v) >= 100 && Number(v) <= 8192, 'Escribe un número entero de 100 a 8192.'),
  instruccionesSistema: z.string().trim().max(8000, 'Máximo 8000 caracteres.'),
});

type Datos = z.infer<typeof esquema>;

const aFormulario = (c: ConfiguracionAsistente): Datos => ({
  activo: c.activo,
  proveedor: c.proveedor ?? 'GROQ',
  urlBase: c.urlBase ?? '',
  modelo: c.modelo ?? MODELO_INICIAL,
  apiKey: '',
  temperatura: c.temperatura,
  maxTokensRespuesta: String(c.maxTokensRespuesta),
  instruccionesSistema: c.instruccionesSistema ?? '',
});

const aConexion = (v: Datos): DatosConexion => ({
  proveedor: v.proveedor,
  urlBase: v.urlBase || null,
  modelo: v.modelo,
  apiKey: v.proveedor === 'OLLAMA' ? null : v.apiKey || null,
});

// el modelo, la clave y las instrucciones del asistente
export function FormularioConfiguracion({
  configuracion,
  alGuardar,
}: {
  configuracion: ConfiguracionAsistente;
  alGuardar: (datos: DatosConfiguracion) => Promise<ConfiguracionAsistente>;
}) {
  const idTemperatura = useId();
  const [errorServidor, setErrorServidor] = useState<string | null>(null);
  const [resultado, setResultado] = useState<ResultadoPrueba | null>(null);
  const [probando, setProbando] = useState(false);
  const {
    register,
    handleSubmit,
    setError,
    setValue,
    clearErrors,
    reset,
    control,
    formState: { errors, isSubmitting },
  } = useForm<Datos>({ resolver: zodResolver(esquema), mode: 'onBlur', defaultValues: aFormulario(configuracion) });
  const [proveedor, urlBase, temperatura] = useWatch({ control, name: ['proveedor', 'urlBase', 'temperatura'] });

  const local = proveedor === 'OLLAMA';
  //la clave guardada solo sirve para el proveedor y la direccion con que se capturo
  const claveGuardadaSirve =
    configuracion.claveUltimos4 !== null &&
    !configuracion.claveIlegible &&
    proveedor === configuracion.proveedor &&
    urlBase.trim().replace(/\/+$/, '') === (configuracion.urlBase ?? '');

  function alCambiarProveedor() {
    setValue('apiKey', '');
    setValue('urlBase', '');
    setValue('modelo', '');
    clearErrors();
  }

  function mostrarError(error: unknown) {
    const { code, message } = error as ApiError;
    if (code === 'ASISTENTE_CLAVE_REQUERIDA') setError('apiKey', { message }, { shouldFocus: true });
    else setErrorServidor(message);
  }

  async function guardar(valores: Datos) {
    setErrorServidor(null);
    try {
      const guardada = await alGuardar({
        ...aConexion(valores),
        activo: valores.activo,
        temperatura: valores.temperatura,
        maxTokensRespuesta: Number(valores.maxTokensRespuesta),
        instruccionesSistema: valores.instruccionesSistema || null,
      });
      reset(aFormulario(guardada));
    } catch (error) {
      mostrarError(error);
    }
  }

  async function probar(valores: Datos) {
    setErrorServidor(null);
    setResultado(null);
    setProbando(true);
    try {
      setResultado(await configuracionAsistenteService.probar(aConexion(valores)));
    } catch (error) {
      mostrarError(error);
    } finally {
      setProbando(false);
    }
  }

  return (
    //un resultado anterior ya no vale si cambian los datos
    <form className={formulario.formulario} onSubmit={handleSubmit(guardar)} onChange={() => setResultado(null)} noValidate>
      <p className={formulario.nota}>Los campos con * son obligatorios.</p>
      <label className={styles.interruptor}>
        <span>
          <span className={styles.interruptorNombre}>Asistente encendido</span>
          <span className={styles.interruptorDescripcion}>
            Apagado, nadie puede usarlo y no genera costos. La configuración y las conversaciones se conservan.
          </span>
        </span>
        <input type="checkbox" role="switch" {...register('activo')} />
      </label>
      <Select etiqueta="Proveedor" required opciones={PROVEEDORES} {...register('proveedor', { onChange: alCambiarProveedor })} />
      <Input
        etiqueta="Modelo"
        required
        autoComplete="off"
        placeholder={local ? 'p. ej. llama3.1' : undefined}
        ayuda="El nombre exacto, como aparece en la página del proveedor."
        error={errors.modelo?.message}
        {...register('modelo')}
      />
      <Input
        etiqueta="Dirección del servidor"
        type="url"
        autoComplete="off"
        placeholder={local ? 'http://servidor:11434/v1' : undefined}
        ayuda={local ? 'La dirección del modelo, vista desde el servidor de la plataforma.' : 'Opcional. Vacía, se usa la oficial del proveedor.'}
        error={errors.urlBase?.message}
        {...register('urlBase')}
      />
      {!local && (
        <Input
          etiqueta="Clave de API"
          type="password"
          required={!claveGuardadaSirve}
          autoComplete="new-password"
          ayuda={
            claveGuardadaSirve
              ? `Clave actual: ••••••••${configuracion.claveUltimos4}. Déjalo vacío para conservarla.`
              : 'Se guarda cifrada y no se vuelve a mostrar.'
          }
          error={errors.apiKey?.message}
          {...register('apiKey')}
        />
      )}
      <div className={styles.temperatura}>
        <div className={styles.temperaturaFila}>
          <label htmlFor={idTemperatura}>Temperatura</label>
          <output htmlFor={idTemperatura} className="cifras-tabulares">
            {temperatura.toFixed(1)}
          </output>
        </div>
        <input
          id={idTemperatura}
          type="range"
          min={0}
          max={2}
          step={0.1}
          aria-describedby={`${idTemperatura}-ayuda`}
          {...register('temperatura', { valueAsNumber: true })}
        />
        <p id={`${idTemperatura}-ayuda`}>Más baja, respuestas más precisas y consistentes.</p>
      </div>
      <Input
        etiqueta="Límite de la respuesta"
        required
        inputMode="numeric"
        autoComplete="off"
        ayuda="En tokens, de 100 a 8192. Mil tokens son unas 700 palabras."
        error={errors.maxTokensRespuesta?.message}
        {...register('maxTokensRespuesta')}
      />
      <AreaTexto
        etiqueta="Instrucciones del sistema"
        rows={8}
        ayuda="Para los empleados se agregan las instrucciones de la marca de su sucursal (se editan en Marcas)."
        error={errors.instruccionesSistema?.message}
        {...register('instruccionesSistema')}
      />
      {resultado && <Alerta tono={resultado.exito ? 'exito' : 'critico'}>{resultado.mensaje}</Alerta>}
      {errorServidor && <Alerta>{errorServidor}</Alerta>}
      <div className={formulario.acciones}>
        <Button type="submit" cargando={isSubmitting && !probando} disabled={probando} textoCargando="Guardando…">
          Guardar
        </Button>
        <Button variante="secundario" icono={PlugZap} cargando={probando} textoCargando="Probando…" onClick={handleSubmit(probar)}>
          Probar conexión
        </Button>
      </div>
    </form>
  );
}
