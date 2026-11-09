import { render, screen } from '@testing-library/react';
import { AreaTexto } from './AreaTexto';
import { Input } from './Input';
import { Select } from './Select';

//los tres campos comparten la misma estructura: etiqueta, ayuda, error y descripcion accesible
describe('Campos de formulario', () => {
  it.each([
    ['Input', () => <Input etiqueta="Campo" ayuda="Ayuda" aria-describedby="externo" />],
    ['Select', () => <Select etiqueta="Campo" ayuda="Ayuda" opciones={[]} aria-describedby="externo" />],
    ['AreaTexto', () => <AreaTexto etiqueta="Campo" ayuda="Ayuda" aria-describedby="externo" />],
  ])('%s apunta a su ayuda y tambien a la descripcion que le pasen', (_nombre, campo) => {
    render(campo());
    const control = screen.getByLabelText('Campo');
    const ayuda = screen.getByText('Ayuda');
    expect(control.getAttribute('aria-describedby')).toBe(`${ayuda.id} externo`);
  });

  it.each([
    ['Input', () => <Input etiqueta="Campo" ayuda="Ayuda" error="Falta el dato." required />],
    ['Select', () => <Select etiqueta="Campo" ayuda="Ayuda" error="Falta el dato." opciones={[]} required />],
    ['AreaTexto', () => <AreaTexto etiqueta="Campo" ayuda="Ayuda" error="Falta el dato." required />],
  ])('%s con error: lo marca invalido, cambia la ayuda por el error y muestra el asterisco', (_nombre, campo) => {
    render(campo());
    const control = screen.getByLabelText(/Campo/);
    expect(control).toHaveAttribute('aria-invalid', 'true');
    expect(control).toBeRequired();
    expect(screen.queryByText('Ayuda')).not.toBeInTheDocument();
    expect(control).toHaveAccessibleDescription('Falta el dato.');
    expect(screen.getByText('*')).toHaveAttribute('aria-hidden', 'true');
  });
});
