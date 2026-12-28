import { useId, useMemo, useRef, useState, type KeyboardEvent, type Ref } from 'react';
import { CampoFormulario } from './CampoFormulario';
import styles from './Input.module.css';
import propios from './SelectorBusqueda.module.css';
import { useCampo } from './useCampo';

export interface SelectorBusquedaProps {
  etiqueta: string;
  opciones: { valor: string; etiqueta: string }[];
  value: string;
  onChange: (valor: string) => void;
  //opcion que se puede elegir y deja el valor vacio ("Todos los puestos")
  textoVacio?: string;
  //texto gris cuando no hay nada elegido y no hay opcion vacia ("Elige un puesto")
  placeholder?: string;
  ayuda?: string;
  error?: string;
  required?: boolean;
  disabled?: boolean;
  id?: string;
  name?: string;
  className?: string;
  onBlur?: () => void;
  ref?: Ref<HTMLInputElement>;
}

//con miles de opciones la lista abre igual de rapido; para llegar a las demas se escribe
const LIMITE = 50;

//sin acentos ni mayusculas: "hojalateria" encuentra "Hojalatería"
const normalizar = (texto: string) =>
  texto
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();

// Como Select, pero se escribe para filtrar las opciones. Patron combobox de ARIA:
// el texto solo filtra, el valor cambia al elegir una opcion de la lista
export function SelectorBusqueda({
  etiqueta,
  opciones,
  value,
  onChange,
  textoVacio,
  placeholder,
  ayuda,
  error,
  required,
  disabled,
  id,
  name,
  className,
  onBlur,
  ref,
}: SelectorBusquedaProps) {
  const campo = useCampo(id, ayuda, error);
  const idLista = useId();
  const lista = useRef<HTMLUListElement>(null);
  const [abierto, setAbierto] = useState(false);
  const [busqueda, setBusqueda] = useState('');
  const [activa, setActiva] = useState(0);

  const todas = useMemo(() => (textoVacio === undefined ? opciones : [{ valor: '', etiqueta: textoVacio }, ...opciones]), [opciones, textoVacio]);
  const coincidencias = useMemo(() => {
    const buscado = normalizar(busqueda.trim());
    if (!buscado) return todas;
    return todas.filter((o) => o.valor !== '' && normalizar(o.etiqueta).includes(buscado));
  }, [todas, busqueda]);
  const visibles = coincidencias.slice(0, LIMITE);
  const ocultas = coincidencias.length - visibles.length;
  const elegida = todas.find((o) => o.valor === value);

  const abrir = () => {
    if (disabled || abierto) return;
    setBusqueda('');
    const indice = todas.findIndex((o) => o.valor === value);
    setActiva(indice >= 0 && indice < LIMITE ? indice : 0);
    setAbierto(true);
  };

  const cerrar = () => {
    setAbierto(false);
    setBusqueda('');
  };

  const elegir = (valor: string) => {
    if (valor !== value) onChange(valor);
    cerrar();
  };

  const moverA = (indice: number) => {
    setActiva(indice);
    lista.current?.children[indice]?.scrollIntoView?.({ block: 'nearest' });
  };

  const alTeclear = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!abierto) return abrir();
      if (visibles.length === 0) return;
      const paso = e.key === 'ArrowDown' ? 1 : -1;
      moverA((activa + paso + visibles.length) % visibles.length);
    } else if (e.key === 'Enter') {
      if (!abierto) return;
      e.preventDefault();
      if (visibles[activa]) elegir(visibles[activa].valor);
    } else if (e.key === 'Escape') {
      if (abierto) {
        e.preventDefault();
        cerrar();
      }
    } else if (e.key === 'Home' && abierto) {
      e.preventDefault();
      moverA(0);
    } else if (e.key === 'End' && abierto) {
      e.preventDefault();
      moverA(Math.max(0, visibles.length - 1));
    }
  };

  const idOpcion = (indice: number) => `${idLista}-${indice}`;

  return (
    <CampoFormulario {...campo} etiqueta={etiqueta} ayuda={ayuda} error={error} required={required} className={className}>
      <div className={`${styles.envoltura} ${propios.selector}`}>
        <input
          ref={ref}
          id={campo.idCampo}
          name={name}
          type="text"
          role="combobox"
          autoComplete="off"
          spellCheck={false}
          className={`${styles.control} ${styles.lista}`}
          value={abierto ? busqueda : (elegida?.etiqueta ?? '')}
          placeholder={abierto ? (elegida?.etiqueta ?? 'Escribe para buscar') : placeholder}
          required={required}
          disabled={disabled}
          aria-expanded={abierto}
          aria-controls={idLista}
          aria-autocomplete="list"
          aria-activedescendant={abierto && visibles[activa] ? idOpcion(activa) : undefined}
          aria-invalid={error ? true : undefined}
          aria-describedby={campo.descritoPor}
          onClick={abrir}
          onFocus={abrir}
          onChange={(e) => {
            setBusqueda(e.target.value);
            setActiva(0);
            setAbierto(true);
          }}
          onKeyDown={alTeclear}
          onBlur={() => {
            cerrar();
            onBlur?.();
          }}
        />
        {abierto && (
          //sin esto el campo pierde el foco con el clic (en una opcion, el aviso o la barra) y la lista se cierra
          <div className={propios.opciones} onMouseDown={(e) => e.preventDefault()}>
            <ul ref={lista} id={idLista} role="listbox" aria-label={etiqueta} className={propios.lista}>
              {visibles.map((opcion, indice) => (
                <li
                  key={opcion.valor || 'vacio'}
                  id={idOpcion(indice)}
                  role="option"
                  aria-selected={opcion.valor === value}
                  className={[propios.opcion, indice === activa && propios.activa, opcion.valor === '' && propios.vacia].filter(Boolean).join(' ')}
                  onMouseEnter={() => setActiva(indice)}
                  onClick={() => elegir(opcion.valor)}
                >
                  {opcion.etiqueta}
                </li>
              ))}
            </ul>
            {visibles.length === 0 && <p className={propios.aviso}>Ninguna opción coincide</p>}
            {ocultas > 0 && (
              <p className={propios.aviso}>
                Hay {ocultas.toLocaleString('es-MX')} más. {busqueda.trim() ? 'Escribe más para acotar.' : 'Escribe para buscar.'}
              </p>
            )}
          </div>
        )}
      </div>
    </CampoFormulario>
  );
}
