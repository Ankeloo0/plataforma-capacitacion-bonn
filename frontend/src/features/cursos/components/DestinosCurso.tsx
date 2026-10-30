import { Plus, RotateCw, Target, Trash2 } from 'lucide-react';
import { useCallback, useState } from 'react';
import { Alerta } from '../../../components/ui/Alerta';
import { Button } from '../../../components/ui/Button';
import { Dialogo } from '../../../components/ui/Dialogo';
import { EstadoVacio } from '../../../components/ui/EstadoVacio';
import { PanelLateral } from '../../../components/ui/PanelLateral';
import { Skeleton } from '../../../components/ui/Skeleton';
import { Tabla } from '../../../components/ui/Tabla';
import { clasesTabla } from '../../../components/ui/tabla.clases';
import { mostrarToast } from '../../../components/ui/toast.store';
import { type Consulta, useConsulta } from '../../../hooks/useConsulta';
import type { ApiError } from '../../../services/api/client';
import { fechaDia } from '../../../utils/formato';
import { destinosService } from '../services/destinos.service';
import type { Curso } from '../types/cursos.types';
import type { CambioDePlazos, DatosDestino, Destino, PlazoExistente } from '../types/destinos.types';
import { conEmpleadosNuevos } from '../utils/curso';
import { describirDestino, plazo } from '../utils/destino';
import { AvisoRepetidos } from './AvisoRepetidos';
import { DecidirPlazos } from './DecidirPlazos';
import { FormularioDestino } from './FormularioDestino';
import styles from './DestinosCurso.module.css';

// A quien va dirigido el curso. Cada destino muestra a cuantos empleados
// activos llega, aunque el curso siga en borrador, para revisarlo antes de publicar.
export function DestinosCurso({
  curso,
  destinos,
  esSuperusuario,
  alCambiar,
}: {
  curso: Curso;
  destinos: Consulta<Destino[]> & { recargar: () => void };
  esSuperusuario: boolean;
  alCambiar: () => void;
}) {
  const [agregando, setAgregando] = useState(false);
  const [retirar, setRetirar] = useState<Destino | null>(null);
  const [retirando, setRetirando] = useState(false);
  const [errorRetiro, setErrorRetiro] = useState<string | null>(null);
  const [pendiente, setPendiente] = useState<{ datos: DatosDestino; cambio: CambioDePlazos } | null>(null);
  const [decidiendo, setDecidiendo] = useState(false);
  const [errorDecision, setErrorDecision] = useState<string | null>(null);
  //se pide al abrir la pestana y despues de agregar o retirar un destino
  const repetidos = useConsulta(useCallback(() => destinosService.repetidos(curso.id), [curso.id]));

  async function agregar(datos: DatosDestino) {
    try {
      await guardar(datos);
    } catch (error) {
      const { code, detalle } = error as ApiError;
      //el formulario sigue abierto detras del dialogo
      if (code === 'DESTINO_CAMBIA_PLAZOS') setPendiente({ datos, cambio: detalle as CambioDePlazos });
      else throw error;
    }
  }

  async function decidirPlazos(plazoExistente: PlazoExistente) {
    if (!pendiente) return;
    setDecidiendo(true);
    setErrorDecision(null);
    try {
      await guardar({ ...pendiente.datos, plazoExistente });
      setPendiente(null);
    } catch (error) {
      setErrorDecision((error as ApiError).message);
    } finally {
      setDecidiendo(false);
    }
  }

  async function guardar(datos: DatosDestino) {
    const { empleadosNuevos } = await destinosService.agregar(curso.id, datos);
    setAgregando(false);
    alCambiar();
    repetidos.recargar();
    mostrarToast(conEmpleadosNuevos('Destino agregado', empleadosNuevos));
  }

  async function confirmarRetiro() {
    if (!retirar) return;
    setRetirando(true);
    setErrorRetiro(null);
    try {
      await destinosService.retirar(retirar.id);
      setRetirar(null);
      alCambiar();
      repetidos.recargar();
      mostrarToast('Destino retirado');
    } catch (error) {
      setErrorRetiro((error as ApiError).message);
    } finally {
      setRetirando(false);
    }
  }

  const lista = destinos.datos;
  const botonAgregar = (
    <Button icono={Plus} onClick={() => setAgregando(true)}>
      Agregar destino
    </Button>
  );

  return (
    <section className={styles.seccion} aria-label="Destinos del curso" aria-busy={destinos.estado === 'cargando'}>
      {destinos.estado === 'error' && !lista && (
        <div className={styles.error}>
          <Alerta>{destinos.error.message}</Alerta>
          <Button variante="secundario" icono={RotateCw} onClick={destinos.recargar}>
            Reintentar
          </Button>
        </div>
      )}

      {!lista && destinos.estado === 'cargando' && <Skeleton alto={160} />}

      {lista && repetidos.datos && repetidos.datos.total > 0 && <AvisoRepetidos repetidos={repetidos.datos} destinos={lista} fechaFija={Boolean(curso.fechaLimite)} />}

      {lista && lista.length === 0 && (
        <EstadoVacio icono={Target} titulo="Este curso todavía no va dirigido a nadie" accion={botonAgregar}>
          <p>
            {esSuperusuario
              ? 'Dirígelo a todos, a una empresa, a una marca, a una sucursal o a un empleado. Puedes limitarlo a un área o a un puesto.'
              : 'Dirígelo a tus sucursales o a empleados de tus sucursales. Puedes limitarlo a un área o a un puesto.'}
          </p>
        </EstadoVacio>
      )}

      {lista && lista.length > 0 && (
        <>
          <div className={styles.encabezado}>
            <p className={styles.nota}>
              {curso.estado === 'BORRADOR'
                ? 'Llegará a estos empleados al publicarlo. Los que entren después a una sucursal, marca o puesto de un destino lo reciben solos.'
                : 'Los que entren después a una sucursal, marca o puesto de un destino lo reciben solos, con su plazo completo.'}
            </p>
            {botonAgregar}
          </div>
          <Tabla titulo="Destinos del curso">
            <thead>
              <tr>
                <th scope="col">Destino</th>
                <th scope="col">Plazo</th>
                <th scope="col" className={clasesTabla.numero}>
                  Empleados
                </th>
                <th scope="col" className={clasesTabla.acciones}>
                  <span className="solo-lector">Acciones</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {lista.map((destino) => {
                const { titulo, filtro } = describirDestino(destino);
                return (
                  <tr key={destino.id}>
                    <td>
                      <strong>{titulo}</strong>
                      <span className={clasesTabla.secundario}>{filtro ?? 'Todas las áreas y puestos'}</span>
                    </td>
                    <td data-etiqueta="Plazo">
                      {curso.fechaLimite
                        ? `Fecha fija: ${fechaDia(curso.fechaLimite)}`
                        : destino.diasParaCompletar
                          ? plazo(destino.diasParaCompletar)
                          : 'Sin plazo'}
                    </td>
                    <td data-etiqueta="Empleados" className={`${clasesTabla.numero} cifras-tabulares`}>
                      {destino.empleados}
                    </td>
                    <td className={clasesTabla.acciones}>
                      {destino.puedeRetirar ? (
                        <Button variante="secundario" tamano="compacto" icono={Trash2} onClick={() => setRetirar(destino)}>
                          Retirar
                        </Button>
                      ) : (
                        <span className={clasesTabla.secundario}>Lo puso {destino.creadoPor}</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </Tabla>
          {!esSuperusuario && <p className={styles.nota}>Solo se cuentan los empleados de tus sucursales.</p>}
        </>
      )}

      <PanelLateral
        abierto={agregando}
        titulo="Agregar destino"
        descripcion="A quién va dirigido el curso y en cuántos días debe completarlo."
        alCerrar={() => setAgregando(false)}
      >
        {agregando && (
          <FormularioDestino curso={curso} esSuperusuario={esSuperusuario} alGuardar={agregar} alCancelar={() => setAgregando(false)} />
        )}
      </PanelLateral>

      <DecidirPlazos
        cambio={pendiente?.cambio ?? null}
        dias={pendiente?.datos.diasParaCompletar ?? 0}
        destinos={lista ?? []}
        cargando={decidiendo}
        error={errorDecision}
        alConfirmar={decidirPlazos}
        alCancelar={() => {
          setPendiente(null);
          setErrorDecision(null);
        }}
      />

      <Dialogo
        abierto={retirar !== null}
        titulo="¿Retirar este destino?"
        textoConfirmar="Retirar destino"
        textoCargando="Retirando…"
        peligro
        cargando={retirando}
        error={errorRetiro}
        alConfirmar={confirmarRetiro}
        alCancelar={() => {
          setRetirar(null);
          setErrorRetiro(null);
        }}
      >
        <p>
          {retirar && `"${describirDestino(retirar).titulo}" deja de recibir el curso. `}
          Quien lo recibe por otro destino lo conserva; el avance y los certificados no se borran.
        </p>
      </Dialogo>
    </section>
  );
}
