import { Download, ExternalLink, Maximize2, Play, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useDialogoModal } from '../../../hooks/useDialogoModal';
import type { Material } from '../types/contenido.types';
import { detalleMaterial, TIPOS_MATERIAL } from '../utils/material';
import styles from './VisorMaterial.module.css';

//cada cuantos segundos de reproduccion se guarda donde va
const GUARDAR_CADA = 15;
//tan cerca del final ya no se continua: se ve desde el principio
const MARGEN_FINAL = 5;

//el material como lo vera el empleado, segun su tipo. alTerminar marca el momento en que cuenta como
//visto: el video llega al final, la imagen se muestra, la pagina se lee hasta abajo o se abre el archivo
//o el enlace. Sin alTerminar (vista previa, ya completado) solo se muestra.
//inicio y alGuardarPosicion: el video continua donde se quedo y va guardando donde va
export function VisorMaterial({
  material,
  alTerminar,
  inicio,
  alGuardarPosicion,
}: {
  material: Material;
  alTerminar?: () => void;
  inicio?: number | null;
  alGuardarPosicion?: (segundos: number) => void;
}) {
  const url = material.archivo?.url ?? null;

  if (material.tipo === 'VIDEO' && url) {
    return (
      <Video
        key={material.id}
        url={url}
        titulo={material.titulo}
        inicio={inicio ?? null}
        alTerminar={alTerminar}
        alGuardarPosicion={alGuardarPosicion}
      />
    );
  }
  if (material.tipo === 'IMAGEN' && url) {
    return <Imagen key={material.id} url={url} titulo={material.titulo} alTerminar={alTerminar} />;
  }
  if (material.tipo === 'ARTICULO') {
    //el html ya viene limpio de la api con una lista permitida de etiquetas
    return (
      <div>
        <div className={styles.articulo} dangerouslySetInnerHTML={{ __html: material.contenido ?? '' }} />
        {alTerminar && <FinDePagina key={material.id} alLlegar={alTerminar} />}
      </div>
    );
  }

  //pdf, documento y enlace se abren en otra pestana: nginx no deja mostrarlos dentro de un iframe
  const destino = material.tipo === 'ENLACE' ? material.urlExterna : url;
  const Icono = TIPOS_MATERIAL[material.tipo].icono;
  const textoBoton = material.tipo === 'ENLACE' ? 'Abrir enlace' : material.tipo === 'PDF' ? 'Abrir PDF' : 'Descargar';

  return (
    <div className={styles.tarjeta}>
      <span className={styles.iconoTarjeta}>
        <Icono size={28} strokeWidth={1.5} aria-hidden="true" />
      </span>
      <div className={styles.datosTarjeta}>
        <p className={styles.nombre}>{material.archivo?.nombreOriginal ?? material.titulo}</p>
        <p className={styles.detalle}>{detalleMaterial(material)}</p>
      </div>
      {destino && (
        <a
          className={styles.boton}
          href={destino}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`${textoBoton} (se abre en otra pestaña)`}
          onClick={alTerminar}
        >
          {material.tipo === 'DOCUMENTO' ? <Download size={20} strokeWidth={1.75} aria-hidden="true" /> : <ExternalLink size={20} strokeWidth={1.75} aria-hidden="true" />}
          {textoBoton}
        </a>
      )}
    </div>
  );
}

//guarda donde va cada GUARDAR_CADA segundos, al pausar, al esconder o cerrar la pestana y al cambiar
//de material o salir del curso
function Video({
  url,
  titulo,
  inicio,
  alTerminar,
  alGuardarPosicion,
}: {
  url: string;
  titulo: string;
  inicio: number | null;
  alTerminar?: () => void;
  alGuardarPosicion?: (segundos: number) => void;
}) {
  const video = useRef<HTMLVideoElement>(null);
  //antes de reproducir se ve el boton dorado; despues, los controles del navegador
  const [iniciado, setIniciado] = useState(false);
  const guardado = useRef(inicio ?? 0);
  //antes de cargar y saltar a inicio, currentTime es 0: guardarlo borraria donde se quedo
  //(pasa al salir antes de que cargue y con el montaje doble de StrictMode en desarrollo)
  const listo = useRef(false);

  const guardar = useCallback(
    (elemento: HTMLVideoElement | null) => {
      if (!elemento || !alGuardarPosicion || !listo.current) return;
      const segundos = Math.floor(elemento.currentTime);
      if (segundos === guardado.current) return;
      guardado.current = segundos;
      alGuardarPosicion(segundos);
    },
    [alGuardarPosicion],
  );

  //al desmontar el ref ya es null: se usa el elemento que habia al montar
  useEffect(() => {
    const elemento = video.current;
    const alOcultar = () => document.visibilityState === 'hidden' && guardar(elemento);
    const alCerrar = () => guardar(elemento);
    document.addEventListener('visibilitychange', alOcultar);
    window.addEventListener('pagehide', alCerrar);
    return () => {
      document.removeEventListener('visibilitychange', alOcultar);
      window.removeEventListener('pagehide', alCerrar);
      guardar(elemento);
    };
  }, [guardar]);

  function reproducir() {
    setIniciado(true);
    void video.current?.play().catch(() => undefined);
  }

  return (
    <div className={styles.marcoVideo}>
      <video
        ref={video}
        className={styles.video}
        src={url}
        controls={iniciado}
        preload="metadata"
        aria-label={titulo}
        onLoadedMetadata={(e) => {
          if (inicio && inicio < e.currentTarget.duration - MARGEN_FINAL) e.currentTarget.currentTime = inicio;
          listo.current = true;
        }}
        onTimeUpdate={(e) => {
          if (Math.abs(e.currentTarget.currentTime - guardado.current) >= GUARDAR_CADA) guardar(e.currentTarget);
        }}
        onPlay={() => setIniciado(true)}
        onPause={(e) => guardar(e.currentTarget)}
        onEnded={() => {
          //visto completo: la proxima vez empieza desde el principio
          guardado.current = 0;
          alGuardarPosicion?.(0);
          alTerminar?.();
        }}
      />
      {!iniciado && (
        <button type="button" className={styles.reproducir} onClick={reproducir} aria-label={inicio ? `Continuar video: ${titulo}` : `Reproducir video: ${titulo}`}>
          <span className={styles.play}>
            <Play size={32} strokeWidth={1.75} aria-hidden="true" />
          </span>
        </button>
      )}
    </div>
  );
}

//la imagen cabe completa en el mismo marco 16:9 del video; ampliar la abre al tamano de la pantalla
function Imagen({ url, titulo, alTerminar }: { url: string; titulo: string; alTerminar?: () => void }) {
  const [ampliada, setAmpliada] = useState(false);
  const dialogo = useDialogoModal(ampliada);

  return (
    <div className={styles.marcoImagen}>
      <img className={styles.imagen} src={url} alt={titulo} onLoad={alTerminar} />
      <button type="button" className={styles.ampliar} onClick={() => setAmpliada(true)}>
        <Maximize2 size={16} strokeWidth={1.75} aria-hidden="true" />
        Ampliar
      </button>
      <dialog
        ref={dialogo}
        className={styles.ampliacion}
        aria-label={titulo}
        onClose={() => setAmpliada(false)}
        //un clic fuera de la imagen (en el fondo) tambien cierra
        onClick={(e) => e.target === e.currentTarget && setAmpliada(false)}
      >
        {ampliada && (
          <>
            <img className={styles.imagenAmpliada} src={url} alt={titulo} />
            <button type="button" className={styles.cerrar} onClick={() => setAmpliada(false)} aria-label="Cerrar imagen" autoFocus>
              <X size={22} strokeWidth={1.75} aria-hidden="true" />
            </button>
          </>
        )}
      </dialog>
    </div>
  );
}

//una marca invisible al final de la pagina: cuando entra en pantalla, ya se leyo hasta abajo.
//si la pagina es corta, entra en pantalla al abrirla
function FinDePagina({ alLlegar }: { alLlegar: () => void }) {
  const marca = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!marca.current || typeof IntersectionObserver === 'undefined') return;
    const observador = new IntersectionObserver((entradas) => {
      if (entradas.some((e) => e.isIntersecting)) {
        observador.disconnect();
        alLlegar();
      }
    });
    observador.observe(marca.current);
    return () => observador.disconnect();
  }, [alLlegar]);
  return <div ref={marca} aria-hidden="true" />;
}
