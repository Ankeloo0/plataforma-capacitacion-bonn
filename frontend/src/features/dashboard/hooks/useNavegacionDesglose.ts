import { useCallback, useMemo } from 'react';
import { useAuthStore } from '../../auth/stores/auth.store';
import { TODAS, useSeleccionStore } from '../../selector-sucursales/stores/seleccion.store';
import type { DestinoMigas } from '../components/MigasDesglose';
import type { VistaDesglose } from '../components/PorNivel';
import type { ConsultaDashboard } from '../services/dashboard.service';
import type { FilaDesglose, FiltrosDashboard, OpcionesDashboard } from '../types/dashboard.types';
import { nivelDe } from '../utils/desglose';
import { useDesglose } from './useDesglose';

//bajar desde estos niveles elige en el selector de arriba
const SELECCION_DE = { empresa: 'EMPRESA', marca: 'MARCA', sucursal: 'SUCURSAL' } as const;

interface Entrada {
  consulta: ConsultaDashboard;
  filtros: FiltrosDashboard;
  opciones: OpcionesDashboard | null;
  alCambiar: (cambios: Partial<FiltrosDashboard>) => void;
}

// El nivel del desglose sale de lo elegido arriba y de los filtros; bajar o subir cambia esos mismos filtros
export function useNavegacionDesglose({ consulta, filtros, opciones, alCambiar }: Entrada) {
  const usuario = useAuthStore((s) => s.usuario);
  const seleccion = useSeleccionStore((s) => s.seleccion);
  const elegir = useSeleccionStore((s) => s.elegir);
  const esSuperusuario = usuario?.rol === 'SUPERUSUARIO';

  const inicial = nivelDe({
    seleccion,
    areaId: filtros.areaId,
    puestoId: filtros.puestoId,
    esSuperusuario,
    sucursalesDelAdmin: usuario?.sucursales.length ?? 0,
    por: filtros.por,
  });
  const datos = useDesglose(consulta, inicial);
  const nivel = datos.datos?.nivel ?? inicial;

  const alElegir = useCallback(
    (fila: FilaDesglose) => {
      if (nivel === 'area') alCambiar({ areaId: fila.id, puestoId: '' });
      else if (nivel === 'puesto') alCambiar({ puestoId: fila.id });
      else if (nivel) elegir({ tipo: SELECCION_DE[nivel], id: fila.id, nombre: fila.nombre });
    },
    [nivel, elegir, alCambiar],
  );

  const vista: VistaDesglose = {
    nivel: datos.datos ? datos.datos.nivel : inicial,
    filas: datos.datos?.filas ?? [],
    cargando: datos.estado === 'cargando',
    error: datos.estado === 'error' ? datos.error.message : null,
    recargar: datos.recargar,
    alElegir,
  };

  const pasos = useMemo(() => {
    const nombre = (lista: { id: string; nombre: string }[] | undefined, id: string) => lista?.find((x) => x.id === id)?.nombre ?? '…';
    const lista: { destino: DestinoMigas | null; nombre: string }[] = [{ destino: 'raiz', nombre: esSuperusuario ? 'Toda la plataforma' : 'Todas mis sucursales' }];
    if (seleccion.tipo !== 'TODAS') lista.push({ destino: 'seleccion', nombre: seleccion.nombre });
    if (filtros.areaId) lista.push({ destino: 'area', nombre: nombre(opciones?.areas, filtros.areaId) });
    if (filtros.puestoId) lista.push({ destino: null, nombre: nombre(opciones?.puestos, filtros.puestoId) });
    return lista;
  }, [esSuperusuario, seleccion, filtros.areaId, filtros.puestoId, opciones]);

  const alSubir = useCallback(
    (destino: DestinoMigas) => {
      if (destino === 'raiz') elegir(TODAS);
      alCambiar(destino === 'area' ? { puestoId: '' } : { areaId: '', puestoId: '' });
    },
    [elegir, alCambiar],
  );

  //solo en toda la plataforma y sin area: comparar por empresa o por marca
  const por = esSuperusuario && seleccion.tipo === 'TODAS' && !filtros.areaId ? { valor: filtros.por, alCambiar: (valor: 'empresa' | 'marca') => alCambiar({ por: valor }) } : undefined;

  return { vista, migas: { pasos, alSubir, por } };
}
