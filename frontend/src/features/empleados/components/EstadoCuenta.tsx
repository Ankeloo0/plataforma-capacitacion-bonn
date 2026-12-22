import { CircleCheck, CircleMinus, Lock } from 'lucide-react';
import { Chip } from '../../../components/ui/Chip';
import { hora } from '../../../utils/formato';

//un solo chip con el estado que mas importa: la baja viene de SAB y el bloqueo, de la plataforma
export function EstadoCuenta({ cuenta }: { cuenta: { activo: boolean; bloqueadoHasta: string | null } }) {
  if (!cuenta.activo) return <Chip icono={CircleMinus}>De baja</Chip>;
  if (cuenta.bloqueadoHasta) {
    return (
      <Chip tono="critico" icono={Lock}>
        Bloqueado hasta {hora(cuenta.bloqueadoHasta)}
      </Chip>
    );
  }
  return (
    <Chip tono="exito" icono={CircleCheck}>
      Activo
    </Chip>
  );
}
