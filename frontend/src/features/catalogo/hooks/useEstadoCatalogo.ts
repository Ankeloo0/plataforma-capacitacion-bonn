import { useState } from 'react';
import { mostrarToast } from '../../../components/ui/toast.store';
import type { ApiError } from '../../../services/api/client';
import type { Desactivando } from '../components/DialogoDesactivar';
import { catalogoService } from '../services/catalogo.service';

// Activar al momento y desactivar con confirmacion un area o un puesto
export function useEstadoCatalogo(alCambiar: () => void) {
  const [desactivando, setDesactivando] = useState<Desactivando>(null);
  const [procesando, setProcesando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  //activar falla en un aviso; desactivar, dentro del dialogo
  async function cambiarEstado(accion: () => Promise<unknown>, activo: boolean, mensaje: string) {
    setProcesando(true);
    setError(null);
    try {
      await accion();
      setDesactivando(null);
      alCambiar();
      mostrarToast(mensaje);
    } catch (e) {
      if (activo) mostrarToast((e as ApiError).message, 'critico');
      else setError((e as ApiError).message);
    } finally {
      setProcesando(false);
    }
  }

  function pedirDesactivar(cual: NonNullable<Desactivando>) {
    setError(null);
    setDesactivando(cual);
  }

  function confirmar() {
    if (desactivando?.tipo === 'area') {
      void cambiarEstado(() => catalogoService.cambiarEstadoArea(desactivando.area.id, false), false, 'Área desactivada');
    } else if (desactivando?.tipo === 'puesto') {
      void cambiarEstado(() => catalogoService.cambiarEstadoPuesto(desactivando.puesto.id, false), false, 'Puesto desactivado');
    }
  }

  const activarArea = (id: string) => cambiarEstado(() => catalogoService.cambiarEstadoArea(id, true), true, 'Área activada');
  const activarPuesto = (id: string) => cambiarEstado(() => catalogoService.cambiarEstadoPuesto(id, true), true, 'Puesto activado');

  return { desactivando, procesando, error, pedirDesactivar, confirmar, cancelar: () => setDesactivando(null), activarArea, activarPuesto };
}
