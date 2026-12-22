import { useCallback, useMemo } from 'react';
import { useAuthStore } from '../../auth/stores/auth.store';
import { TODAS, useSeleccionStore } from '../../selector-sucursales/stores/seleccion.store';
import type { DestinoMigas } from '../components/MigasDesglose';
import type { VistaDesglose } from '../components/PorNivel';
import type { ConsultaDashboard } from '../services/dashboard.service';
import type { FilaDesglose, FiltrosDashboard, OpcionesDashboard } from '../types/dashboard.types';
import { cambiosAlBajar, nivelDe } from '../utils/desglose';
import { useDesglose } from './useDesglose';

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
  const datos = useDesglose(consulta, inicial, filtros.seccion !== 'actividad');
  const cargando = datos.estado === 'cargando';
  const desglose = datos.datos;

  const alElegir = useCallback(
    (fila: FilaDesglose) => {
      //mientras carga, las filas en pantalla son del nivel anterior: tocarlas mezclaria filtros
      if (cargando || !desglose?.nivel) return;
      const cambios = cambiosAlBajar([...desglose.saltados, { nivel: desglose.nivel, id: fila.id, nombre: fila.nombre }]);
      if (cambios.seleccion) elegir(cambios.seleccion);
      if (cambios.filtros) alCambiar(cambios.filtros);
    },
    [cargando, desglose, elegir, alCambiar],
  );

  const vista: VistaDesglose = {
    nivel: desglose ? desglose.nivel : inicial,
    filas: desglose?.filas ?? [],
    cargando,
    error: datos.estado === 'error' ? datos.error.message : null,
    recargar: datos.recargar,
    alElegir,
  };

  const pasos = useMemo(() => {
    const nombre = (lista: { id: number; nombre: string }[] | undefined, id: string) => lista?.find((x) => String(x.id) === id)?.nombre ?? '…';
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
