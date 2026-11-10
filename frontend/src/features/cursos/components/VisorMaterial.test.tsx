import { fireEvent, render, screen } from '@testing-library/react';
import type { Material } from '../types/contenido.types';
import { VisorMaterial } from './VisorMaterial';

const material = (datos: Partial<Material>): Material => ({
  id: 'm1',
  temaId: 't1',
  titulo: 'Material',
  descripcion: null,
  tipo: 'ARTICULO',
  orden: 1,
  activo: true,
  duracionSegundos: 0,
  archivo: null,
  urlExterna: null,
  contenido: null,
  actualizadoEn: '2026-10-08T15:00:00Z',
  ...datos,
});

const archivo = (nombre: string) => ({ id: 'a1', url: '/api/v1/archivos/a1/contenido', nombreOriginal: nombre }) as Material['archivo'];

describe('VisorMaterial: cuándo cuenta como visto', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('el video, al terminar; la imagen, al mostrarse', () => {
    const alTerminar = vi.fn();
    const { container, rerender } = render(<VisorMaterial material={material({ tipo: 'VIDEO', archivo: archivo('a.mp4') })} alTerminar={alTerminar} />);
    fireEvent.ended(container.querySelector('video')!);
    expect(alTerminar).toHaveBeenCalledTimes(1);

    rerender(<VisorMaterial material={material({ id: 'm2', tipo: 'IMAGEN', titulo: 'Motor', archivo: archivo('motor.png') })} alTerminar={alTerminar} />);
    fireEvent.load(screen.getByRole('img', { name: 'Motor' }));
    expect(alTerminar).toHaveBeenCalledTimes(2);
  });

  it('el video empieza con el boton dorado y despues muestra los controles del navegador', () => {
    const play = vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
    const { container } = render(<VisorMaterial material={material({ tipo: 'VIDEO', titulo: 'Recepción', archivo: archivo('a.mp4') })} inicio={42} />);
    const video = container.querySelector('video')!;
    expect(video).not.toHaveAttribute('controls');

    fireEvent.click(screen.getByRole('button', { name: 'Continuar video: Recepción' }));
    expect(play).toHaveBeenCalled();
    expect(video).toHaveAttribute('controls');
    expect(screen.queryByRole('button', { name: /video: Recepción/ })).not.toBeInTheDocument();
    play.mockRestore();
  });

  it('el pdf y el documento, al abrirlos o descargarlos', () => {
    const alTerminar = vi.fn();
    render(<VisorMaterial material={material({ tipo: 'DOCUMENTO', archivo: archivo('manual.docx') })} alTerminar={alTerminar} />);
    fireEvent.click(screen.getByRole('link', { name: 'Descargar (se abre en otra pestaña)' }));
    expect(alTerminar).toHaveBeenCalled();
  });

  it('la página, cuando su final entra en pantalla', () => {
    let avisar: (entradas: { isIntersecting: boolean }[]) => void = () => undefined;
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        constructor(callback: typeof avisar) {
          avisar = callback;
        }
        observe() {}
        disconnect() {}
      },
    );
    const alTerminar = vi.fn();
    render(<VisorMaterial material={material({ contenido: '<p>Hola</p>' })} alTerminar={alTerminar} />);

    avisar([{ isIntersecting: false }]);
    expect(alTerminar).not.toHaveBeenCalled();
    avisar([{ isIntersecting: true }]);
    expect(alTerminar).toHaveBeenCalledTimes(1);
  });
});
