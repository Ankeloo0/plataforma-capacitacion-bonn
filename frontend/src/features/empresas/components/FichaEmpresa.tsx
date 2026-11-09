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

// Razon social, prefijo del folio y auditoria; mientras carga, su forma
export function DatosEmpresaFicha({ empresa }: { empresa: Empresa | null }) {
  if (!empresa) {
    return (
      <div className={pagina.datos}>
        <Skeleton alto={40} />
        <Skeleton alto={40} />
        <Skeleton alto={40} />
      </div>
    );
  }
  return (
    <dl className={pagina.datos}>
      <div>
        <dt>Razón social</dt>
        <dd>{empresa.razonSocial ?? <span className={pagina.sinDato}>Sin registrar</span>}</dd>
      </div>
      <div>
        <dt>Prefijo del folio</dt>
        <dd className="cifras-tabulares">
          {empresa.prefijoFolio}
          <span className={pagina.datoSecundario}>p. ej. {empresa.prefijoFolio}-2026-000123</span>
        </dd>
      </div>
      <div>
        <dt>Creada</dt>
        <dd>
          {fechaHora(empresa.creadoEn)}
          {empresa.creadoPor && <span className={pagina.datoSecundario}>por {empresa.creadoPor}</span>}
        </dd>
      </div>
      <div>
        <dt>Última modificación</dt>
        <dd>
          {empresa.actualizadoPor ? (
            <>
              {fechaHora(empresa.actualizadoEn)}
              <span className={pagina.datoSecundario}>por {empresa.actualizadoPor}</span>
            </>
          ) : (
            <span className={pagina.sinDato}>Sin cambios desde su creación</span>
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
  if (!firmanteNombre) return 'Sin firmante: los certificados se emiten sin bloque de firma. Agrégalo con Editar.';
  return `Firma ${firmanteNombre}${firmanteCargo ? `, ${firmanteCargo}` : ''}.`;
}
