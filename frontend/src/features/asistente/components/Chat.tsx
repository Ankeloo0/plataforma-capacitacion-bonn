import { SendHorizontal } from 'lucide-react';
import { Fragment, useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { Alerta } from '../../../components/ui/Alerta';
import { AreaTexto } from '../../../components/ui/AreaTexto';
import { Button } from '../../../components/ui/Button';
import type { ApiError } from '../../../services/api/client';
import { asistenteService } from '../services/asistente.service';
import type { ConversacionDetalle, Mensaje } from '../types/asistente.types';
import styles from './Chat.module.css';

const LARGO_PREGUNTA = 1000;

export function Chat({
  conversacion,
  alResponder,
}: {
  //null = conversacion nueva
  conversacion: ConversacionDetalle | null;
  alResponder: (conversacion: ConversacionDetalle, sigueAbierta: boolean) => void;
}) {
  const [texto, setTexto] = useState('');
  //la pregunta que espera respuesta
  const [pendiente, setPendiente] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const final = useRef<HTMLDivElement>(null);
  //si la persona cambia de conversacion o de pagina, la respuesta que llega tarde no la regresa
  const montado = useRef(true);
  const mensajes = conversacion?.mensajes ?? [];

  useEffect(() => {
    montado.current = true;
    return () => {
      montado.current = false;
    };
  }, []);

  useEffect(() => {
    if (mensajes.length > 0 || pendiente) final.current?.scrollIntoView?.({ block: 'nearest' });
  }, [mensajes.length, pendiente]);

  async function enviar(evento?: FormEvent) {
    evento?.preventDefault();
    const pregunta = texto.trim();
    if (!pregunta || pendiente) return;
    setError(null);
    setTexto('');
    setPendiente(pregunta);
    try {
      const actualizada = await asistenteService.preguntar(conversacion?.id ?? null, pregunta);
      alResponder(actualizada, montado.current);
    } catch (e) {
      //no se guardo nada: la pregunta vuelve al campo para reintentar, sin pisar lo que ya escribio
      setTexto((actual) => actual || pregunta);
      setError((e as ApiError).message);
    } finally {
      setPendiente(null);
    }
  }

  function alTeclear(evento: KeyboardEvent) {
    //isComposing: el enter que confirma un acento o una sugerencia no envia
    if (evento.key === 'Enter' && !evento.shiftKey && !evento.nativeEvent.isComposing) {
      evento.preventDefault();
      void enviar();
    }
  }

  return (
    <section className={styles.chat} aria-label="Conversación">
      <div className={styles.mensajes} role="log" aria-busy={pendiente !== null}>
        {mensajes.length === 0 && !pendiente && (
          <div className={styles.bienvenida}>
            <h2>¿Qué quieres repasar?</h2>
            <p>Pregunta sobre el contenido de tus cursos. Por ejemplo: «¿Qué cursos tengo?» o «Explícame los pasos del tema 1».</p>
          </div>
        )}
        {mensajes.map((m) => (
          <Burbuja key={m.id} autor={m.autor} contenido={m.contenido} />
        ))}
        {pendiente && (
          <>
            <Burbuja autor="USUARIO" contenido={pendiente} />
            <p className={styles.pensando}>Buscando en tus cursos…</p>
          </>
        )}
        <div ref={final} />
      </div>
      <form className={styles.formulario} onSubmit={enviar}>
        {error && <Alerta>{error}</Alerta>}
        <div className={styles.fila}>
          <AreaTexto
            etiqueta="Tu pregunta"
            className={styles.campo}
            rows={2}
            maxLength={LARGO_PREGUNTA}
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            onKeyDown={alTeclear}
          />
          <Button type="submit" icono={SendHorizontal} cargando={pendiente !== null} textoCargando="Enviando…" disabled={!texto.trim()} motivoDeshabilitado="Escribe tu pregunta">
            Enviar
          </Button>
        </div>
        <p className={styles.nota}>El asistente puede equivocarse. Confirma lo importante en el material del curso.</p>
      </form>
    </section>
  );
}

function Burbuja({ autor, contenido }: Pick<Mensaje, 'autor' | 'contenido'>) {
  const propio = autor === 'USUARIO';
  return (
    <div className={`${styles.burbuja} ${propio ? styles.propia : styles.ajena}`}>
      <span className={styles.autor}>{propio ? 'Tú' : 'Asistente'}</span>
      <p>{propio ? contenido : conNegritas(contenido)}</p>
    </div>
  );
}

//los modelos suelen marcar negritas con ** aunque se pida texto sencillo; todo lo demas se muestra tal cual
function conNegritas(texto: string) {
  return texto.split(/\*\*(.+?)\*\*/g).map((parte, i) => (i % 2 === 1 ? <strong key={i}>{parte}</strong> : <Fragment key={i}>{parte}</Fragment>));
}
