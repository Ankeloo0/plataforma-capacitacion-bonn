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

  it('con miles de opciones abre solo las primeras 50 y pide escribir para llegar a las demás', () => {
    const muchas = Array.from({ length: 1240 }, (_, i) => ({ valor: String(i + 1), etiqueta: `Área ${i + 1}` }));
    const alCambiar = vi.fn();
    render(<SelectorBusqueda etiqueta="Área" textoVacio="Todas las áreas" opciones={muchas} value="900" onChange={alCambiar} />);
    const area = screen.getByRole('combobox', { name: 'Área' });
    expect(area).toHaveValue('Área 900');

    fireEvent.focus(area);
    expect(screen.getAllByRole('option')).toHaveLength(50);
    expect(screen.getByText('Hay 1,191 más. Escribe para buscar.')).toBeInTheDocument();

    fireEvent.change(area, { target: { value: '1' } });
    expect(screen.getByText(/Escribe más para acotar\./)).toBeInTheDocument();
    fireEvent.change(area, { target: { value: '1239' } });
    expect(screen.getAllByRole('option').map((o) => o.textContent)).toEqual(['Área 1239']);
    expect(screen.queryByText(/Hay .* más/)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('option', { name: 'Área 1239' }));
    expect(alCambiar).toHaveBeenCalledWith('1239');
  });

  it('sin nada elegido muestra el texto de ayuda y marca el error', () => {
    render(<SelectorBusqueda etiqueta="Puesto" placeholder="Elige un puesto" opciones={PUESTOS} value="" onChange={() => {}} error="Elige el puesto." required />);
    expect(campo()).toHaveValue('');
    expect(campo()).toHaveAttribute('placeholder', 'Elige un puesto');
    expect(campo()).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByText('Elige el puesto.')).toBeInTheDocument();
  });
});
