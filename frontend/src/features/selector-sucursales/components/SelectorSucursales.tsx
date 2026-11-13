import { Building2, ChevronDown } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { useConsulta } from '../../../hooks/useConsulta';
import { useAuthStore } from '../../auth/stores/auth.store';
import type { SucursalResumen } from '../../auth/types/auth.types';
import { sucursalesService } from '../../empresas/services/sucursales.service';
import { TODAS, useSeleccionStore } from '../stores/seleccion.store';
import { nombreDeSeleccion, seleccionVigente } from '../utils/alcance';
import { ModalAlcance } from './ModalAlcance';
import styles from './SelectorSucursales.module.css';

// Barra superior del panel: de que datos se trata en empleados, certificados y dashboard.
// Solo se monta en esas pantallas, asi que al volver a una de ellas vuelve a pedir las sucursales
export function SelectorSucursales() {
  const usuario = useAuthStore((s) => s.usuario);
  const esSuperusuario = usuario?.rol === 'SUPERUSUARIO';
  const { seleccion, elegir } = useSeleccionStore();
  const [abierto, setAbierto] = useState(false);

  //el administrador ya trae sus sucursales en la sesion
  const cargar = useCallback(
    (): Promise<SucursalResumen[]> => (esSuperusuario ? sucursalesService.listarEnAlcance() : Promise.resolve(usuario?.sucursales ?? [])),
    [esSuperusuario, usuario?.sucursales],
  );
  const consulta = useConsulta(cargar);
  const sucursales = consulta.datos;

  //otra sesion o una sucursal que ya no le toca: vuelve a todas
  useEffect(() => {
    if (sucursales && !seleccionVigente(seleccion, sucursales, esSuperusuario)) elegir(TODAS);
  }, [sucursales, seleccion, esSuperusuario, elegir]);

  if (!usuario || !sucursales) return null;
  if (!esSuperusuario && sucursales.length === 0) return null;

  if (!esSuperusuario && sucursales.length === 1) return <AlcanceUnico sucursal={sucursales[0]} />;

  return (
    <>
      <button type="button" className={styles.selector} aria-haspopup="dialog" onClick={() => setAbierto(true)}>
        <span className={styles.icono} aria-hidden="true">
          <Building2 size={20} strokeWidth={1.75} />
        </span>
        <span className={styles.textos}>
          <span className={styles.etiqueta}>Alcance</span>
          <span className={styles.texto}>{nombreDeSeleccion(seleccion, esSuperusuario)}</span>
        </span>
        <ChevronDown size={18} strokeWidth={1.5} aria-hidden="true" className={styles.flecha} />
      </button>
      <ModalAlcance
        abierto={abierto}
        sucursales={sucursales}
        conEmpresasYMarcas={esSuperusuario}
        seleccion={seleccion}
        alAplicar={(nueva) => {
          elegir(nueva);
          setAbierto(false);
        }}
        alCerrar={() => setAbierto(false)}
      />
    </>
  );
}

//con una sola sucursal no hay nada que elegir: solo se dice cual es
function AlcanceUnico({ sucursal }: { sucursal: SucursalResumen }) {
  return (
    <div className={`${styles.selector} ${styles.unica}`}>
      <span className={styles.icono} aria-hidden="true">
        <Building2 size={20} strokeWidth={1.75} />
      </span>
      <span className={styles.textos}>
        <span className={styles.etiqueta} aria-hidden="true">
          Alcance
        </span>
        <span className={styles.texto}>
          {sucursal.nombre} · {sucursal.empresa.nombre}
        </span>
      </span>
    </div>
  );
}
