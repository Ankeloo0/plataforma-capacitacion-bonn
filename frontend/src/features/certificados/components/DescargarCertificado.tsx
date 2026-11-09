import { Download } from 'lucide-react';
import { urlPdfCertificado } from '../services/certificados.service';
import styles from './DescargarCertificado.module.css';

export function DescargarCertificado({
  id,
  etiquetaAccesible,
  variante = 'principal',
  children = 'Descargar certificado',
}: {
  id: string;
  //lo distingue de los demas en una lista
  etiquetaAccesible?: string;
  variante?: 'principal' | 'secundario';
  children?: string;
}) {
  return (
    <a href={urlPdfCertificado(id)} download className={`${styles.enlace} ${styles[variante]}`} aria-label={etiquetaAccesible}>
      <Download size={18} strokeWidth={1.75} aria-hidden="true" />
      {children}
    </a>
  );
}
