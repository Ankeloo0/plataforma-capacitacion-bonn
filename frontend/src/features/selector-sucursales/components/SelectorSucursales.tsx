import { Building2 } from 'lucide-react';
import { useCallback, useEffect, useId, useMemo } from 'react';
import { useConsulta } from '../../../hooks/useConsulta';
import { useAuthStore } from '../../auth/stores/auth.store';
import type { SucursalResumen } from '../../auth/types/auth.types';
import { sucursalesService } from '../../empresas/services/sucursales.service';
import { TODAS, useSeleccionStore, type Seleccion } from '../stores/seleccion.store';
import { valorDeSeleccion } from '../utils/seleccion';
import styles from './SelectorSucursales.module.css';

interface Opcion {
  valor: string;
  etiqueta: string;
  seleccion: Seleccion;
}

interface Grupo {
  etiqueta: string;
  opciones: Opcion[];
}

function opcion(tipo: 'EMPRESA' | 'MARCA' | 'SUCURSAL', id: string, nombre: string): Opcion {
  const seleccion: Seleccion = { tipo, id, nombre };
  return { valor: valorDeSeleccion(seleccion), etiqueta: nombre, seleccion };
}

function porNombre(a: { etiqueta: string }, b: { etiqueta: string }) {
  return a.etiqueta.localeCompare(b.etiqueta, 'es');
}

//el superusuario elige empresa, marca o sucursal; el administrador, una de sus sucursales.
//las sucursales van agrupadas por empresa
function armarGrupos(sucursales: SucursalResumen[], conEmpresasYMarcas: boolean): Grupo[] {
  const empresas = new Map<string, { nombre: string; sucursales: Opcion[] }>();
  const marcas = new Map<string, string>();
  for (const s of sucursales) {
    const empresa = empresas.get(s.empresa.id) ?? { nombre: s.empresa.nombre, sucursales: [] };
    empresa.sucursales.push(opcion('SUCURSAL', s.id, s.nombre));
    empresas.set(s.empresa.id, empresa);
    marcas.set(s.marca.id, s.marca.nombre);
  }
  const grupos: Grupo[] = [];
  if (conEmpresasYMarcas) {
    grupos.push({ etiqueta: 'Empresas', opciones: [...empresas].map(([id, e]) => opcion('EMPRESA', id, e.nombre)).sort(porNombre) });
    grupos.push({ etiqueta: 'Marcas', opciones: [...marcas].map(([id, nombre]) => opcion('MARCA', id, nombre)).sort(porNombre) });
  }
  for (const e of [...empresas.values()].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'))) {
    grupos.push({ etiqueta: `Sucursales de ${e.nombre}`, opciones: e.sucursales.sort(porNombre) });
  }
  return grupos;
}

// Barra superior del panel: de que datos se trata en empleados, certificados y dashboard.
// Solo se monta en esas pantallas, asi que al volver a una de ellas vuelve a pedir las sucursales
export function SelectorSucursales() {
  const usuario = useAuthStore((s) => s.usuario);
  const esSuperusuario = usuario?.rol === 'SUPERUSUARIO';
  const { seleccion, elegir } = useSeleccionStore();
  const id = useId();

  //el administrador ya trae sus sucursales en la sesion
  const cargar = useCallback(
    (): Promise<SucursalResumen[]> => (esSuperusuario ? sucursalesService.listarEnAlcance() : Promise.resolve(usuario?.sucursales ?? [])),
    [esSuperusuario, usuario?.sucursales],
  );
  const consulta = useConsulta(cargar);
  const sucursales = consulta.datos;

  const grupos = useMemo(() => (sucursales ? armarGrupos(sucursales, esSuperusuario) : []), [sucursales, esSuperusuario]);
  const opciones = useMemo(() => grupos.flatMap((g) => g.opciones), [grupos]);

  //otra sesion o una sucursal que ya no le toca: vuelve a todas
  useEffect(() => {
    if (!sucursales || seleccion.tipo === 'TODAS') return;
    if (!opciones.some((o) => o.valor === valorDeSeleccion(seleccion))) elegir(TODAS);
  }, [sucursales, opciones, seleccion, elegir]);

  if (!usuario || !sucursales) return null;
  if (!esSuperusuario && sucursales.length === 0) return null;

  //con una sola sucursal no hay nada que elegir: solo se dice cual es
  if (!esSuperusuario && sucursales.length === 1) {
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
            {sucursales[0].nombre} · {sucursales[0].empresa.nombre}
          </span>
        </span>
      </div>
    );
  }

  return (
    <div className={styles.selector}>
      <span className={styles.icono} aria-hidden="true">
        <Building2 size={20} strokeWidth={1.75} />
      </span>
      <span className={styles.textos}>
        <span className={styles.etiqueta} aria-hidden="true">
          Alcance
        </span>
        <label htmlFor={id} className="solo-lector">
          Ver datos de
        </label>
        <select
        id={id}
        className={styles.lista}
        value={valorDeSeleccion(seleccion)}
        onChange={(evento) => elegir(opciones.find((o) => o.valor === evento.target.value)?.seleccion ?? TODAS)}
      >
        <option value="">{esSuperusuario ? 'Toda la plataforma' : 'Todas mis sucursales'}</option>
        {grupos.map((grupo) => (
          <optgroup key={grupo.etiqueta} label={grupo.etiqueta}>
            {grupo.opciones.map((o) => (
              <option key={o.valor} value={o.valor}>
                {o.etiqueta}
              </option>
            ))}
          </optgroup>
        ))}
        </select>
      </span>
    </div>
  );
}
