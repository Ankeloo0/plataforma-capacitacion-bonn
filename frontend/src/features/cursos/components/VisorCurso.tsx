import { ArrowLeft, ArrowRight, ChevronDown, CircleCheck, PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Button } from '../../../components/ui/Button';
import type { Tema } from '../types/contenido.types';
import { detalleMaterial, TIPOS_MATERIAL } from '../utils/material';
import { VisorMaterial } from './VisorMaterial';
import styles from './VisorCurso.module.css';

interface Posicion {
  tema: number;
  material: number;
}

//temas a la izquierda y el material elegido a la derecha; recibe solo lo visible.
//sin avance ni candados: todos los temas estan abiertos.
//cabecera: los datos del curso, arriba de la lista de temas
export function VisorCurso({ temas, cabecera }: { temas: Tema[]; cabecera?: ReactNode }) {
  const [posicion, setPosicion] = useState<Posicion>({ tema: 0, material: 0 });
  //temas desplegados en la lista; empieza con el primero
  const [desplegados, setDesplegados] = useState<number[]>([0]);
  const [listaOculta, setListaOculta] = useState(false);
  const tema = temas[posicion.tema];
  const material = tema.materiales[posicion.material];

  //anterior y siguiente recorren todos los materiales del curso en orden
  const recorrido = temas.flatMap((t, i) => t.materiales.map((_, j) => ({ tema: i, material: j })));
  const actual = recorrido.findIndex((p) => p.tema === posicion.tema && p.material === posicion.material);
  const anterior = actual > 0 ? recorrido[actual - 1] : null;
  const siguiente = actual >= 0 && actual < recorrido.length - 1 ? recorrido[actual + 1] : null;
  const materialSiguiente = siguiente ? temas[siguiente.tema].materiales[siguiente.material] : null;
  const Icono = material ? TIPOS_MATERIAL[material.tipo].icono : null;

  function alternar(i: number) {
    setDesplegados((lista) => (lista.includes(i) ? lista.filter((t) => t !== i) : [...lista, i]));
  }

  //al llegar a un tema con anterior o siguiente, su lista se despliega
  function irA(destino: Posicion) {
    setPosicion(destino);
    setDesplegados((lista) => (lista.includes(destino.tema) ? lista : [...lista, destino.tema]));
  }

  return (
    <div className={`${styles.visor} ${listaOculta ? styles.sinLista : ''}`}>
      {!listaOculta && (
        <aside className={styles.columna}>
          {cabecera && <div className={styles.cabecera}>{cabecera}</div>}

          <nav className={styles.temas} aria-label="Temas del curso">
            <div className={styles.encabezadoLista}>
              <h2 className={styles.tituloLista}>Contenido del curso</h2>
              <button type="button" className={styles.iconoBoton} aria-label="Ocultar temas" onClick={() => setListaOculta(true)}>
                <PanelLeftClose size={20} strokeWidth={1.75} aria-hidden="true" />
              </button>
            </div>

            <ol className={styles.lista}>
              {temas.map((t, i) => (
                <li key={t.id} className={styles.seccion}>
                  <button
                    type="button"
                    className={styles.tema}
                    aria-current={i === posicion.tema ? 'step' : undefined}
                    aria-expanded={desplegados.includes(i)}
                    aria-controls={`visor-materiales-${i}`}
                    onClick={() => alternar(i)}
                  >
                    <span className={`${styles.numeroTema} cifras-tabulares`} aria-hidden="true">
                      {i + 1}
                    </span>
                    <span className={styles.temaTexto}>
                      <span>
                        <span className="solo-lector">{i + 1}.</span>{' '}
                        {t.titulo}
                      </span>
                      <span className={`${styles.temaCuenta} cifras-tabulares`}>
                        {t.materiales.length === 1 ? '1 material' : `${t.materiales.length} materiales`}
                      </span>
                    </span>
                    <ChevronDown size={20} strokeWidth={1.75} aria-hidden="true" className={styles.flecha} />
                  </button>
                  {desplegados.includes(i) && t.materiales.length > 0 && (
                    <ol id={`visor-materiales-${i}`} className={styles.materiales} aria-label={`Materiales del tema ${i + 1}`}>
                      {t.materiales.map((m, j) => {
                        const elegido = i === posicion.tema && j === posicion.material;
                        return (
                          //el boton cubre la fila; el dato queda fuera para no alargar su nombre
                          <li key={m.id} className={`${styles.fila} ${elegido ? styles.filaElegida : ''}`}>
                            <button
                              type="button"
                              className={styles.material}
                              aria-current={elegido ? 'true' : undefined}
                              onClick={() => setPosicion({ tema: i, material: j })}
                            >
                              <span className={`${styles.numeroMaterial} cifras-tabulares`}>
                                {i + 1}.{j + 1}
                              </span>{' '}
                              <span>{m.titulo}</span>
                            </button>
                            <span className={`${styles.datoMaterial} cifras-tabulares`}>{detalleMaterial(m)}</span>
                          </li>
                        );
                      })}
                    </ol>
                  )}
                </li>
              ))}
            </ol>
          </nav>
        </aside>
      )}

      <section className={styles.contenido} aria-labelledby="visor-tema">
        <div className={styles.ubicacion}>
          {listaOculta && (
            <Button variante="secundario" tamano="compacto" icono={PanelLeftOpen} onClick={() => setListaOculta(false)}>
              Mostrar temas
            </Button>
          )}
          <h2 id="visor-tema" className={styles.tituloTema}>
            Tema {posicion.tema + 1} · {tema.titulo}
          </h2>
        </div>

        {!material ? (
          <p className={styles.sinMateriales}>Este tema no tiene materiales visibles.</p>
        ) : (
          <>
            <VisorMaterial material={material} />

            <div className={styles.encabezadoMaterial}>
              <h3 className={styles.tituloMaterial}>
                <span className="cifras-tabulares">
                  {posicion.tema + 1}.{posicion.material + 1}
                </span>{' '}
                {material.titulo}
              </h3>
              <p className={styles.detalle}>
                {Icono && <Icono size={16} strokeWidth={1.75} aria-hidden="true" />}
                <span className="cifras-tabulares">
                  Material {posicion.material + 1} de {tema.materiales.length} · {detalleMaterial(material)}
                </span>
              </p>
            </div>

            {material.descripcion && (
              <div className={styles.acerca}>
                <h4 className={styles.tituloAcerca}>Acerca de este material</h4>
                <p className={styles.descripcion}>{material.descripcion}</p>
              </div>
            )}
          </>
        )}

        <footer className={styles.navegacion}>
          {anterior && (
            <Button variante="texto" icono={ArrowLeft} onClick={() => irA(anterior)}>
              Material anterior
            </Button>
          )}
          {siguiente && materialSiguiente ? (
            <div className={styles.siguiente}>
              <span className={styles.avance}>
                <span className={styles.avanceEtiqueta}>A continuación</span>
                <span className={`${styles.avanceTitulo} cifras-tabulares`}>
                  {siguiente.tema + 1}.{siguiente.material + 1} {materialSiguiente.titulo}
                </span>
              </span>
              <Button onClick={() => irA(siguiente)} className={styles.botonSiguiente}>
                Siguiente material
                <ArrowRight size={20} strokeWidth={1.75} aria-hidden="true" />
              </Button>
            </div>
          ) : (
            material && (
              <p className={styles.final}>
                <CircleCheck size={20} strokeWidth={1.75} aria-hidden="true" />
                Es el último material del curso.
              </p>
            )
          )}
        </footer>
      </section>
    </div>
  );
}
