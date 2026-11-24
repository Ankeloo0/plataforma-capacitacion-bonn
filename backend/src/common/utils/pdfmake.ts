import path from 'node:path';
import pdfmake from 'pdfmake';

export const FUENTES = path.resolve('assets/fonts');

//certificados y reportes usan la misma instancia. lo que lleva un pdf no puede pedir una url
//ni leer archivos fuera de las fuentes: las imagenes van dentro del documento
export function configurarPdfmake(): typeof pdfmake {
  pdfmake.setUrlAccessPolicy(() => false);
  //con el separador: sin el, fonts-otra tambien empezaria igual
  pdfmake.setLocalAccessPolicy((ruta) => path.resolve(ruta).startsWith(FUENTES + path.sep));
  pdfmake.setFonts({
    Figtree: { normal: path.join(FUENTES, 'Figtree-Regular.ttf') },
    Spectral: { normal: path.join(FUENTES, 'Spectral-Medium.ttf') },
  });
  return pdfmake;
}
