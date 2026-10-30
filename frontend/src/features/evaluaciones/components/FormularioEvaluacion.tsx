import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { Alerta } from '../../../components/ui/Alerta';
import { AreaTexto } from '../../../components/ui/AreaTexto';
import { Button } from '../../../components/ui/Button';
import formulario from '../../../components/ui/Formulario.module.css';
import { Input } from '../../../components/ui/Input';
import type { ApiError } from '../../../services/api/client';
import type { DatosEvaluacion, EvaluacionResumen } from '../types/evaluaciones.types';

//vacio = sin limite; si no, un entero entre 1 y el maximo
const limite = (maximo: number, mensaje: string) =>
  z
    .string()
    .trim()
    .refine((v) => v === '' || (/^\d+$/.test(v) && Number(v) >= 1 && Number(v) <= maximo), mensaje);

const esquema = z.object({
  titulo: z.string().trim().min(1, 'Escribe el título de la evaluación.').max(150, 'Máximo 150 caracteres.'),
  instrucciones: z.string().trim().max(5000, 'Máximo 5000 caracteres.'),
  tiempoLimiteMinutos: limite(600, 'Escribe de 1 a 600 minutos, o déjalo vacío.'),
  maxIntentos: limite(99, 'Escribe de 1 a 99 intentos, o déjalo vacío.'),
  preguntasPorIntento: limite(200, 'Escribe de 1 a 200 preguntas, o déjalo vacío.'),
});

type Valores = z.infer<typeof esquema>;

const aLimite = (valor: string) => (valor === '' ? null : Number(valor));
const deLimite = (valor: number | null | undefined) => (valor ? String(valor) : '');

// Crear o editar los datos de una evaluacion. Las preguntas se agregan despues.
export function FormularioEvaluacion({
  evaluacion,
  tituloSugerido,
  alGuardar,
  alCancelar,
}: {
  evaluacion?: EvaluacionResumen & { instrucciones: string | null };
  tituloSugerido: string;
  alGuardar: (datos: DatosEvaluacion) => Promise<void>;
  alCancelar: () => void;
}) {
  const [errorServidor, setErrorServidor] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<Valores>({
    resolver: zodResolver(esquema),
    mode: 'onBlur',
    defaultValues: {
      titulo: evaluacion?.titulo ?? tituloSugerido,
      instrucciones: evaluacion?.instrucciones ?? '',
      tiempoLimiteMinutos: deLimite(evaluacion?.tiempoLimiteMinutos),
      maxIntentos: deLimite(evaluacion?.maxIntentos),
      preguntasPorIntento: deLimite(evaluacion?.preguntasPorIntento),
    },
  });

  async function enviar(valores: Valores) {
    setErrorServidor(null);
    try {
      await alGuardar({
        titulo: valores.titulo,
        instrucciones: valores.instrucciones || null,
        tiempoLimiteMinutos: aLimite(valores.tiempoLimiteMinutos),
        maxIntentos: aLimite(valores.maxIntentos),
        preguntasPorIntento: aLimite(valores.preguntasPorIntento),
      });
    } catch (error) {
      const { code, message } = error as ApiError;
      if (code === 'EVALUACION_EN_USO') setError('preguntasPorIntento', { message }, { shouldFocus: true });
      // Incluye CURSO_MODIFICADO: el mensaje ya pide recargar
      else setErrorServidor(message);
    }
  }

  return (
    <form className={formulario.formulario} onSubmit={handleSubmit(enviar)} noValidate>
      <p className={formulario.nota}>Los campos con * son obligatorios.</p>
      <Input etiqueta="Título" required autoComplete="off" error={errors.titulo?.message} {...register('titulo')} />
      <AreaTexto
        etiqueta="Instrucciones"
        rows={3}
        ayuda="Opcional. Se muestran al empleado antes de empezar."
        error={errors.instrucciones?.message}
        {...register('instrucciones')}
      />
      <Input
        etiqueta="Tiempo límite (minutos)"
        inputMode="numeric"
        autoComplete="off"
        ayuda="Opcional. Vacío, sin tiempo límite."
        error={errors.tiempoLimiteMinutos?.message}
        {...register('tiempoLimiteMinutos')}
      />
      <Input
        etiqueta="Máximo de intentos"
        inputMode="numeric"
        autoComplete="off"
        ayuda="Opcional. Vacío, intentos ilimitados."
        error={errors.maxIntentos?.message}
        {...register('maxIntentos')}
      />
      <Input
        etiqueta="Preguntas por intento"
        inputMode="numeric"
        autoComplete="off"
        ayuda="Opcional. Vacío, salen todas las preguntas activas. Con un número, cada intento toma esas al azar."
        error={errors.preguntasPorIntento?.message}
        {...register('preguntasPorIntento')}
      />
      <p className={formulario.aviso}>Para aprobar se usa la calificación mínima del curso.</p>
      {errorServidor && <Alerta>{errorServidor}</Alerta>}
      <div className={formulario.acciones}>
        <Button type="submit" cargando={isSubmitting} textoCargando="Guardando…">
          {evaluacion ? 'Guardar cambios' : 'Crear evaluación'}
        </Button>
        <Button variante="secundario" onClick={alCancelar}>
          Cancelar
        </Button>
      </div>
    </form>
  );
}
