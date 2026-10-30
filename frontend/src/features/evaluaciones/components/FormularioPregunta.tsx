import { zodResolver } from '@hookform/resolvers/zod';
import { Plus, X } from 'lucide-react';
import { useState } from 'react';
import { useFieldArray, useForm, useWatch } from 'react-hook-form';
import { z } from 'zod';
import { Alerta } from '../../../components/ui/Alerta';
import { AreaTexto } from '../../../components/ui/AreaTexto';
import { Button } from '../../../components/ui/Button';
import formulario from '../../../components/ui/Formulario.module.css';
import campos from '../../../components/ui/Input.module.css';
import type { ApiError } from '../../../services/api/client';
import type { DatosPregunta, Pregunta, TipoPregunta } from '../types/evaluaciones.types';
import { TIPOS_PREGUNTA } from '../utils/evaluacion';
import styles from './FormularioPregunta.module.css';

const OPCIONES_MINIMO = 2;
const OPCIONES_MAXIMO = 10;

// Las mismas reglas que revisa la API al guardar
const esquema = z
  .object({
    tipo: z.enum(['UNICA', 'MULTIPLE']),
    enunciado: z.string().trim().min(1, 'Escribe la pregunta.').max(2000, 'Máximo 2000 caracteres.'),
    opciones: z.array(
      z.object({
        texto: z.string().trim().min(1, 'Escribe el texto de la opción.').max(500, 'Máximo 500 caracteres.'),
        esCorrecta: z.boolean(),
      }),
    ),
  })
  .superRefine((d, ctx) => {
    const correctas = d.opciones.filter((o) => o.esCorrecta).length;
    if (d.tipo === 'UNICA' && correctas !== 1) {
      ctx.addIssue({ code: 'custom', path: ['opciones'], message: 'Marca la opción correcta.' });
    }
    if (d.tipo === 'MULTIPLE' && correctas === 0) {
      ctx.addIssue({ code: 'custom', path: ['opciones'], message: 'Marca al menos una opción correcta.' });
    }
    const textos = d.opciones.map((o) => o.texto.trim().toLocaleLowerCase('es'));
    textos.forEach((texto, i) => {
      if (texto && textos.indexOf(texto) !== i) {
        ctx.addIssue({ code: 'custom', path: ['opciones', i, 'texto'], message: 'Otra opción ya tiene este texto.' });
      }
    });
  });

type Valores = z.infer<typeof esquema>;

const opcionVacia = { texto: '', esCorrecta: false };

// Agregar o editar una pregunta: su tipo, el enunciado y de 2 a 10 opciones
// con la correcta (respuesta unica) o las correctas (respuesta multiple) marcadas.
export function FormularioPregunta({
  pregunta,
  alGuardar,
  alCancelar,
}: {
  pregunta?: Pregunta;
  alGuardar: (datos: DatosPregunta) => Promise<void>;
  alCancelar: () => void;
}) {
  const [errorServidor, setErrorServidor] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    control,
    setValue,
    getValues,
    formState: { errors, isSubmitting },
  } = useForm<Valores>({
    resolver: zodResolver(esquema),
    defaultValues: {
      tipo: pregunta?.tipo ?? 'UNICA',
      enunciado: pregunta?.enunciado ?? '',
      opciones: pregunta?.opciones.map((o) => ({ texto: o.texto, esCorrecta: o.esCorrecta })) ?? [opcionVacia, opcionVacia],
    },
  });
  const { fields, append, remove } = useFieldArray({ control, name: 'opciones' });
  const [tipo, opciones] = useWatch({ control, name: ['tipo', 'opciones'] });

  // Con respuesta unica, marcar una opcion desmarca las demas
  function marcar(indice: number, marcada: boolean) {
    if (tipo === 'MULTIPLE') {
      setValue(`opciones.${indice}.esCorrecta`, marcada, { shouldValidate: true });
      return;
    }
    getValues('opciones').forEach((_, i) => setValue(`opciones.${i}.esCorrecta`, i === indice, { shouldValidate: true }));
  }

  //al pasar a respuesta unica con varias marcadas, se queda solo la primera
  function cambiarTipo(nuevo: TipoPregunta) {
    setValue('tipo', nuevo);
    if (nuevo !== 'UNICA') return;
    const primera = getValues('opciones').findIndex((o) => o.esCorrecta);
    getValues('opciones').forEach((_, i) => setValue(`opciones.${i}.esCorrecta`, i === primera));
  }

  async function enviar(valores: Valores) {
    setErrorServidor(null);
    try {
      await alGuardar({ tipo: valores.tipo, enunciado: valores.enunciado, opciones: valores.opciones });
    } catch (error) {
      // Incluye CURSO_MODIFICADO: el mensaje ya pide recargar
      setErrorServidor((error as ApiError).message);
    }
  }

  const errorCorrectas = errors.opciones?.message ?? errors.opciones?.root?.message;

  return (
    <form className={formulario.formulario} onSubmit={handleSubmit(enviar)} noValidate>
      <fieldset className={styles.grupo}>
        <legend className={styles.leyenda}>Tipo de pregunta</legend>
        <div className={styles.tipos}>
          {(Object.keys(TIPOS_PREGUNTA) as TipoPregunta[]).map((opcion) => (
            <label key={opcion} className={styles.tipo}>
              <input type="radio" name="tipo" value={opcion} checked={tipo === opcion} onChange={() => cambiarTipo(opcion)} />
              <span className={styles.nombreTipo}>{TIPOS_PREGUNTA[opcion].etiqueta}</span>
              <span className={styles.descripcionTipo}>{TIPOS_PREGUNTA[opcion].descripcion}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <AreaTexto etiqueta="Pregunta" required rows={3} error={errors.enunciado?.message} {...register('enunciado')} />

      <fieldset className={styles.grupo} aria-describedby={errorCorrectas ? 'error-correctas' : undefined}>
        <legend className={styles.leyenda}>
          Opciones <span className={styles.indicacion}>· {tipo === 'UNICA' ? 'marca la correcta' : 'marca todas las correctas'}</span>
        </legend>
        <ol className={styles.opciones}>
          {fields.map((campo, i) => {
            const correcta = opciones[i]?.esCorrecta ?? false;
            const errorTexto = errors.opciones?.[i]?.texto?.message;
            return (
              <li key={campo.id} className={`${styles.opcion} ${correcta ? styles.correcta : ''}`}>
                <label className={styles.marca}>
                  <input
                    type={tipo === 'UNICA' ? 'radio' : 'checkbox'}
                    name={tipo === 'UNICA' ? 'correcta' : undefined}
                    checked={correcta}
                    onChange={(e) => marcar(i, e.target.checked)}
                    aria-label={`La opción ${i + 1} es correcta`}
                  />
                </label>
                <div className={styles.texto}>
                  <input
                    className={campos.control}
                    autoComplete="off"
                    placeholder={`Opción ${i + 1}`}
                    aria-label={`Texto de la opción ${i + 1}`}
                    aria-invalid={errorTexto ? true : undefined}
                    {...register(`opciones.${i}.texto`)}
                  />
                  {errorTexto && <p className={campos.error}>{errorTexto}</p>}
                </div>
                <Button
                  variante="texto"
                  tamano="compacto"
                  icono={X}
                  aria-label={`Quitar la opción ${i + 1}`}
                  onClick={() => remove(i)}
                  disabled={fields.length <= OPCIONES_MINIMO}
                  motivoDeshabilitado="Una pregunta necesita al menos 2 opciones."
                />
              </li>
            );
          })}
        </ol>
        <div aria-live="polite">
          {errorCorrectas && (
            <p id="error-correctas" className={campos.error}>
              {errorCorrectas}
            </p>
          )}
        </div>
        <div>
          <Button
            variante="texto"
            icono={Plus}
            onClick={() => append(opcionVacia)}
            disabled={fields.length >= OPCIONES_MAXIMO}
            motivoDeshabilitado="Una pregunta puede tener hasta 10 opciones."
          >
            Agregar opción
          </Button>
        </div>
      </fieldset>

      {errorServidor && <Alerta>{errorServidor}</Alerta>}
      <div className={formulario.acciones}>
        <Button type="submit" cargando={isSubmitting} textoCargando="Guardando…">
          {pregunta ? 'Guardar cambios' : 'Agregar pregunta'}
        </Button>
        <Button variante="secundario" onClick={alCancelar}>
          Cancelar
        </Button>
      </div>
    </form>
  );
}
