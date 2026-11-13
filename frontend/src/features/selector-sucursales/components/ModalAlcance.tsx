import { Fragment, useId, useMemo, useState } from 'react';
import { Button } from '../../../components/ui/Button';
import { CampoBusqueda } from '../../../components/ui/CampoBusqueda';
import { Pestanas, type OpcionPestana } from '../../../components/ui/Pestanas';
import { useDialogoModal } from '../../../hooks/useDialogoModal';
import type { SucursalResumen } from '../../auth/types/auth.types';
import { TODAS, type Seleccion } from '../stores/seleccion.store';
import { filtrarOpciones, nombreDeSeleccion, opcionesDe, pestanaDe, type OpcionAlcance, type PestanaAlcance } from '../utils/alcance';
import { valorDeSeleccion } from '../utils/seleccion';
import styles from './ModalAlcance.module.css';

const PESTANAS: OpcionPestana<PestanaAlcance>[] = [
  { valor: 'EMPRESA', etiqueta: 'Empresa' },
  { valor: 'MARCA', etiqueta: 'Marca' },
  { valor: 'SUCURSAL', etiqueta: 'Sucursal' },
];

const BUSCAR: Record<PestanaAlcance, string> = {
  EMPRESA: 'Buscar empresa…',
  MARCA: 'Buscar marca…',
  SUCURSAL: 'Buscar sucursal, empresa o marca…',
};

interface Props {
  abierto: boolean;
  sucursales: SucursalResumen[];
  //el superusuario filtra por empresa, marca o sucursal; el administrador, solo por sus sucursales
  conEmpresasYMarcas: boolean;
  seleccion: Seleccion;
  alAplicar: (seleccion: Seleccion) => void;
  alCerrar: () => void;
}

//lo que se marca es un borrador: solo cambia el alcance al aplicar
export function ModalAlcance({ abierto, alCerrar, ...resto }: Props) {
  const dialogo = useDialogoModal(abierto);
  const idTitulo = useId();

  return (
    <dialog ref={dialogo} className={styles.dialogo} aria-labelledby={idTitulo} onClose={alCerrar}>
      {abierto && <Contenido idTitulo={idTitulo} alCerrar={alCerrar} {...resto} />}
    </dialog>
  );
}

function Contenido({
  idTitulo,
  sucursales,
  conEmpresasYMarcas,
  seleccion,
  alAplicar,
  alCerrar,
}: Omit<Props, 'abierto'> & { idTitulo: string }) {
  const [pestana, setPestana] = useState<PestanaAlcance>(conEmpresasYMarcas ? pestanaDe(seleccion) : 'SUCURSAL');
  const [elegida, setElegida] = useState<Seleccion>(seleccion);
  const [busqueda, setBusqueda] = useState('');
  const idPanel = useId();
  const nombre = useId();

  const opciones = useMemo(() => filtrarOpciones(opcionesDe(sucursales, pestana), busqueda), [sucursales, pestana, busqueda]);
  const variasEmpresas = useMemo(() => new Set(sucursales.map((s) => s.empresa.id)).size > 1, [sucursales]);
  const valorElegido = valorDeSeleccion(elegida);

  return (
    <>
      <h2 id={idTitulo} className={styles.titulo}>
        Elegir alcance
      </h2>

      {conEmpresasYMarcas && (
        <div className={styles.filtrarPor}>
          <span aria-hidden="true">Filtrar por</span>
          <Pestanas etiqueta="Filtrar por" opciones={PESTANAS} valor={pestana} alCambiar={setPestana} idPanel={idPanel} />
        </div>
      )}

      <div id={idPanel} role={conEmpresasYMarcas ? 'tabpanel' : undefined} className={styles.panel}>
        <CampoBusqueda etiqueta={BUSCAR[pestana]} placeholder={BUSCAR[pestana]} valor={busqueda} alBuscar={setBusqueda} />

        <div role="radiogroup" aria-labelledby={idTitulo} className={styles.lista}>
          {!busqueda && (
            <Opcion nombreGrupo={nombre} valor="" marcada={valorElegido === ''} alElegir={() => setElegida(TODAS)}>
              {nombreDeSeleccion(TODAS, conEmpresasYMarcas)}
            </Opcion>
          )}
          {opciones.map((o, i) => (
            <Fragment key={o.valor}>
              {pestana === 'SUCURSAL' && variasEmpresas && o.grupo !== opciones[i - 1]?.grupo && (
                <p className={styles.grupo}>{o.grupo}</p>
              )}
              <Opcion nombreGrupo={nombre} valor={o.valor} marcada={valorElegido === o.valor} alElegir={() => setElegida(o.seleccion)} detalle={o.detalle}>
                {o.nombre}
              </Opcion>
            </Fragment>
          ))}
          {busqueda && opciones.length === 0 && <p className={styles.vacio}>No hay resultados para «{busqueda}».</p>}
        </div>
      </div>

      <div className={styles.acciones}>
        <Button variante="secundario" onClick={alCerrar}>
          Cancelar
        </Button>
        <Button onClick={() => alAplicar(elegida)} disabled={valorElegido === valorDeSeleccion(seleccion)}>
          Aplicar
        </Button>
      </div>
    </>
  );
}

function Opcion({
  nombreGrupo,
  valor,
  marcada,
  alElegir,
  detalle,
  children,
}: {
  nombreGrupo: string;
  valor: string;
  marcada: boolean;
  alElegir: () => void;
  detalle?: OpcionAlcance['detalle'];
  children: string;
}) {
  return (
    <label className={styles.opcion}>
      <input type="radio" name={nombreGrupo} value={valor} checked={marcada} onChange={alElegir} />
      <span className={styles.nombre}>{children}</span>
      {detalle && <span className={styles.detalle}>{detalle}</span>}
    </label>
  );
}
