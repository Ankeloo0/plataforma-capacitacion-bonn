import { fireEvent, screen, within } from '@testing-library/react';

//elige una opcion de un SelectorBusqueda: lo abre y da clic en ella
export async function elegirOpcion(campo: HTMLElement, opcion: string) {
  fireEvent.focus(campo);
  fireEvent.click(await within(await screen.findByRole('listbox')).findByRole('option', { name: opcion }));
}

//las opciones que se ven al abrirlo
export function opcionesDe(campo: HTMLElement): (string | null)[] {
  fireEvent.focus(campo);
  const textos = within(screen.getByRole('listbox')).getAllByRole('option').map((o) => o.textContent);
  fireEvent.blur(campo);
  return textos;
}
