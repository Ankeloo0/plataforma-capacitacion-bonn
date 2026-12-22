import { CircleCheck, CircleMinus } from 'lucide-react';
import { Chip } from '../../../components/ui/Chip';
import pagina from '../../../components/ui/Pagina.module.css';
import { Skeleton } from '../../../components/ui/Skeleton';
import { fechaHora } from '../../../utils/formato';
import type { Empresa } from '../types/empresas.types';
import estilos from '../pages/EmpresaDetallePage.module.css';
import { ImagenCertificado } from './ImagenCertificado';

export function EstadoEmpresa({ activo }: { activo: boolean }) {
  return activo ? (
    <Chip tono="exito" icono={CircleCheck}>
      Activa
    </Chip>
  ) : (
    <Chip icono={CircleMinus}>Inactiva</Chip>
  );
}

//prefijo del folio y ultima configuracion; mientras carga, su forma
export function DatosEmpresaFicha({ empresa }: { empresa: Empresa | null }) {
  if (!empresa) {
    return (
      <div className={pagina.datos}>
        <Skeleton alto={40} />
        <Skeleton alto={40} />
      </div>
    );
  }
  return (
    <dl className={pagina.datos}>
      <div>
        <dt>Prefijo del folio</dt>
        <dd className="cifras-tabulares">
          {empresa.prefijoFolio}
          <span className={pagina.datoSecundario}>
            {empresa.actualizadoEn ? `p. ej. ${empresa.prefijoFolio}-2026-000123` : 'Provisional: elige el de la empresa con Configurar'}
          </span>
        </dd>
      </div>
      <div>
        <dt>Última configuración</dt>
        <dd>
          {empresa.actualizadoEn ? (
            <>
              {fechaHora(empresa.actualizadoEn)}
              {empresa.actualizadoPor && <span className={pagina.datoSecundario}>por {empresa.actualizadoPor}</span>}
            </>
          ) : (
            <span className={pagina.sinDato}>Sin configurar</span>
          )}
        </dd>
      </div>
    </dl>
  );
}

interface CertificadoEmpresaProps {
  empresa: Empresa;
  alCambiarImagen: (campo: 'logo' | 'firma', archivo: File) => Promise<void>;
  alQuitarImagen: (campo: 'logo' | 'firma') => Promise<void>;
}

// Como se ven los certificados de la empresa: firmante, logotipo y firma
export function CertificadoEmpresa({ empresa, alCambiarImagen, alQuitarImagen }: CertificadoEmpresaProps) {
  return (
    <section aria-labelledby="titulo-certificado" className={estilos.seccion}>
      <div className={pagina.seccion}>
        <h2 id="titulo-certificado" className={pagina.seccionTitulo}>
          Certificado
        </h2>
      </div>
      <p className={estilos.nota}>
        {textoFirmante(empresa)} Los cambios solo aplican a los certificados que se emitan desde ahora.
      </p>
      <div className={estilos.imagenes}>
        <ImagenCertificado
          etiqueta="Logotipo"
          url={empresa.logoUrl}
          textoVacio={`Sin logotipo: se escribe "${empresa.nombre}"`}
          alCambiar={(archivo) => alCambiarImagen('logo', archivo)}
          alQuitar={() => alQuitarImagen('logo')}
        />
        <ImagenCertificado
          etiqueta="Firma"
          url={empresa.firmaUrl}
          textoVacio="Sin firma: queda solo la línea"
          alCambiar={(archivo) => alCambiarImagen('firma', archivo)}
          alQuitar={() => alQuitarImagen('firma')}
        />
      </div>
    </section>
  );
}

function textoFirmante({ firmanteNombre, firmanteCargo }: Empresa): string {
  if (!firmanteNombre) return 'Sin firmante: los certificados se emiten sin bloque de firma. Agrégalo con Configurar.';
  return `Firma ${firmanteNombre}${firmanteCargo ? `, ${firmanteCargo}` : ''}.`;
}
