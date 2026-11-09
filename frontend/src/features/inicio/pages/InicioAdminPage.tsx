import { ChartNoAxesColumn, ShieldAlert } from 'lucide-react';
import { EncabezadoPagina } from '../../../components/ui/EncabezadoPagina';
import { EstadoVacio } from '../../../components/ui/EstadoVacio';
import { useAuthStore } from '../../auth/stores/auth.store';

// Inicio del administrador
export function InicioAdminPage() {
  const usuario = useAuthStore((s) => s.usuario);
  if (!usuario) return null;

  const { sucursales, permisos } = usuario;
  const sinAcceso = permisos.length === 0 || sucursales.length === 0;

  return (
    <>
      <EncabezadoPagina
        etiqueta="Panel de capacitación"
        titulo={
          <>
            Hola, <em>{usuario.nombres}</em>
          </>
        }
        descripcion={alcanceDeSucursales(sucursales)}
      />

      {sinAcceso ? (
        <EstadoVacio icono={ShieldAlert} titulo="Todavía no tienes permisos o sucursales asignados">
          <p>
            El superusuario decide qué puedes hacer y en qué sucursales. Cuando te los asigne, las opciones aparecerán en el
            menú sin que tengas que volver a iniciar sesión.
          </p>
        </EstadoVacio>
      ) : (
        <EstadoVacio icono={ChartNoAxesColumn} titulo="Aquí verás cómo va la capacitación de tus sucursales">
          <p>
            Cuando tus sucursales tengan cursos asignados, este inicio mostrará el cumplimiento de los obligatorios, los
            cursos por vencer y quién necesita apoyo.
          </p>
          <p>Las opciones de tus permisos aparecerán en el menú en cuanto estén disponibles.</p>
        </EstadoVacio>
      )}
    </>
  );
}

function alcanceDeSucursales(sucursales: { nombre: string; empresa: { nombre: string } }[]): string | undefined {
  if (sucursales.length === 0) return undefined;
  return sucursales.length === 1 ? `${sucursales[0].nombre} · ${sucursales[0].empresa.nombre}` : `${sucursales.length} sucursales a tu cargo`;
}
