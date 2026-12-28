import { fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { SelectorBusqueda } from './SelectorBusqueda';

const PUESTOS = [
  { valor: '1', etiqueta: 'Asesor de servicio' },
  { valor: '2', etiqueta: 'Hojalatero' },
  { valor: '3', etiqueta: 'Jefe de Hojalatería y Pintura' },
  { valor: '4', etiqueta: 'Técnico de diagnóstico' },
];

function Prueba({ inicial = '', textoVacio, alCambiar }: { inicial?: string; textoVacio?: string; alCambiar?: (v: string) => void }) {
  const [valor, setValor] = useState(inicial);
  return (
    <SelectorBusqueda
      etiqueta="Puesto"
      textoVacio={textoVacio}
      placeholder="Elige un puesto"
      opciones={PUESTOS}
      value={valor}
      onChange={(v) => {
        setValor(v);
        alCambiar?.(v);
      }}
    />
  );
}

const campo = () => screen.getByRole('combobox', { name: 'Puesto' });
const opciones = () => screen.getAllByRole('option').map((o) => o.textContent);

describe('SelectorBusqueda', () => {
  it('filtra sin importar acentos ni mayúsculas y elige con un clic', () => {
    const alCambiar = vi.fn();
    render(<Prueba alCambiar={alCambiar} />);
    fireEvent.focus(campo());
    expect(opciones()).toHaveLength(4);

    fireEvent.change(campo(), { target: { value: 'HOJALATERIA' } });
    expect(opciones()).toEqual(['Jefe de Hojalatería y Pintura']);
    fireEvent.change(campo(), { target: { value: 'hoja' } });
    expect(opciones()).toEqual(['Hojalatero', 'Jefe de Hojalatería y Pintura']);

    fireEvent.click(screen.getByRole('option', { name: 'Hojalatero' }));
    expect(alCambiar).toHaveBeenCalledWith('2');
    expect(campo()).toHaveValue('Hojalatero');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
  });

  it('se maneja con el teclado: flechas, Enter y Escape', () => {
    const alCambiar = vi.fn();
    render(<Prueba inicial="1" alCambiar={alCambiar} />);
    fireEvent.focus(campo());
    expect(campo()).toHaveAttribute('aria-expanded', 'true');
    //empieza en la opcion elegida
    expect(screen.getByRole('option', { name: 'Asesor de servicio' })).toHaveAttribute('aria-selected', 'true');

    fireEvent.keyDown(campo(), { key: 'ArrowDown' });
    fireEvent.keyDown(campo(), { key: 'ArrowDown' });
    expect(campo().getAttribute('aria-activedescendant')).toBe(screen.getByRole('option', { name: /Jefe de Hojalatería/ }).id);
    fireEvent.keyDown(campo(), { key: 'Enter' });
    expect(alCambiar).toHaveBeenLastCalledWith('3');

    fireEvent.focus(campo());
    fireEvent.click(campo());
    fireEvent.change(campo(), { target: { value: 'téc' } });
    fireEvent.keyDown(campo(), { key: 'Escape' });
    expect(alCambiar).toHaveBeenCalledTimes(1);
    expect(campo()).toHaveValue('Jefe de Hojalatería y Pintura');
  });

  it('el texto escrito no se queda como valor: al salir regresa lo elegido', () => {
    const alCambiar = vi.fn();
    render(<Prueba inicial="4" alCambiar={alCambiar} />);
    fireEvent.focus(campo());
    fireEvent.change(campo(), { target: { value: 'cualquier cosa' } });
    expect(screen.getByText('Ninguna opción coincide')).toBeInTheDocument();
    fireEvent.keyDown(campo(), { key: 'Enter' });
    fireEvent.blur(campo());
    expect(alCambiar).not.toHaveBeenCalled();
    expect(campo()).toHaveValue('Técnico de diagnóstico');
  });

  it('con texto vacío ofrece "Todos" para quitar el filtro, y no lo mezcla con la búsqueda', () => {
    const alCambiar = vi.fn();
    render(<Prueba inicial="2" textoVacio="Todos los puestos" alCambiar={alCambiar} />);
    fireEvent.focus(campo());
    expect(opciones()[0]).toBe('Todos los puestos');
    fireEvent.change(campo(), { target: { value: 'todos' } });
    expect(screen.queryByRole('option', { name: 'Todos los puestos' })).not.toBeInTheDocument();
    fireEvent.change(campo(), { target: { value: '' } });
    fireEvent.click(screen.getByRole('option', { name: 'Todos los puestos' }));
    expect(alCambiar).toHaveBeenCalledWith('');
    expect(campo()).toHaveValue('Todos los puestos');
  });

  it('sin nada elegido muestra el texto de ayuda y marca el error', () => {
    render(<SelectorBusqueda etiqueta="Puesto" placeholder="Elige un puesto" opciones={PUESTOS} value="" onChange={() => {}} error="Elige el puesto." required />);
    expect(campo()).toHaveValue('');
    expect(campo()).toHaveAttribute('placeholder', 'Elige un puesto');
    expect(campo()).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByText('Elige el puesto.')).toBeInTheDocument();
  });
});
