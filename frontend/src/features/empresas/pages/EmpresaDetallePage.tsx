import { Pencil, RotateCw, Store } from 'lucide-react';
import { useCallback, useState } from 'react';
import { Link, useParams } from 'react-router';
import { Alerta } from '../../../components/ui/Alerta';
import { Button } from '../../../components/ui/Button';
import { EstadoVacio } from '../../../components/ui/EstadoVacio';
import { PanelLateral } from '../../../components/ui/PanelLateral';
import { Skeleton } from '../../../components/ui/Skeleton';
import { mostrarToast } from '../../../components/ui/toast.store';
import { useConsulta } from '../../../hooks/useConsulta';
import { alcanceService } from '../../selector-sucursales/services/alcance.service';
import { CertificadoEmpresa, DatosEmpresaFicha, EstadoEmpresa } from '../components/FichaEmpresa';
import { FormularioEmpresa } from '../components/FormularioEmpresa';
import { TablaSucursales } from '../components/TablaSucursales';
import { empresasService } from '../services/empresas.service';
import type { ConfiguracionEmpresa } from '../types/empresas.types';
import styles from '../../../components/ui/Pagina.module.css';

//una empresa de SAB: la configuracion de sus certificados y sus sucursales activas, de solo lectura
export function EmpresaDetallePage() {
  const { id = '' } = useParams();
  const empresaId = Number(id);
  const [configurando, setConfigurando] = useState(false);

  const empresa = useConsulta(useCallback(() => empresasService.obtener(empresaId), [empresaId]));
  const sucursales = useConsulta(
    useCallback(async () => (await alcanceService.listarSucursales()).filter((s) => s.empresa.id === empresaId), [empresaId]),
  );

  async function configurar(datos: ConfiguracionEmpresa) {
    empresa.reemplazar(await empresasService.configurar(empresaId, datos));
    setConfigurando(false);
    mostrarToast('Empresa configurada');
  }

  async function cambiarImagen(campo: 'logo' | 'firma', archivo: File) {
    empresa.reemplazar(await empresasService.cambiarImagen(empresaId, campo, archivo));
    mostrarToast(campo === 'logo' ? 'Logotipo actualizado' : 'Firma actualizada');
  }

  async function quitarImagen(campo: 'logo' | 'firma') {
    empresa.reemplazar(await empresasService.quitarImagen(empresaId, campo));
    mostrarToast(campo === 'logo' ? 'Logotipo quitado' : 'Firma quitada');
  }

  if (empresa.estado === 'error' && !empresa.datos) {
    return (
      <div className={styles.errorCarga}>
        <Alerta>{empresa.error.statusCode === 404 ? 'Esta empresa no está en SAB.' : empresa.error.message}</Alerta>
        <Link to="/empresas">Volver a empresas</Link>
      </div>
    );
  }

  const datos = empresa.datos;
  const lista = sucursales.datos;

  return (
    <>
      <nav aria-label="Ruta" className={styles.migas}>
        <ol>
          <li>
            <Link to="/empresas">Empresas</Link>
          </li>
          <li aria-current="page">{datos?.nombre ?? '…'}</li>
        </ol>
      </nav>

      <header className={styles.encabezado}>
        <div className={styles.titulo}>
          {datos ? <h1 className="titulo-pagina">{datos.nombre}</h1> : <Skeleton ancho={320} alto={40} />}
          {datos && <EstadoEmpresa activo={datos.activo} />}
        </div>
        {datos && (
          <div className={styles.accionesEncabezado}>
            <Button variante="secundario" icono={Pencil} onClick={() => setConfigurando(true)}>
              Configurar
            </Button>
          </div>
        )}
      </header>

      <DatosEmpresaFicha empresa={datos} />

      {datos && <CertificadoEmpresa empresa={datos} alCambiarImagen={cambiarImagen} alQuitarImagen={quitarImagen} />}

      <section aria-labelledby="titulo-sucursales">
        <div className={styles.seccion}>
          <h2 id="titulo-sucursales" className={styles.seccionTitulo}>
            Sucursales activas
          </h2>
        </div>

        {sucursales.estado === 'error' && (
          <div className={styles.errorCarga}>
            <Alerta>{sucursales.error.message}</Alerta>
            <Button variante="secundario" icono={RotateCw} onClick={sucursales.recargar}>
              Reintentar
            </Button>
          </div>
        )}

        {!lista && sucursales.estado === 'cargando' && <Skeleton alto={104} />}

        {lista && lista.length === 0 && (
          <EstadoVacio icono={Store} titulo="Esta empresa no tiene sucursales activas en SAB">
            <p>Las sucursales se dan de alta en SAB y aparecen aquí solas.</p>
          </EstadoVacio>
        )}

        {lista && lista.length > 0 && <TablaSucursales titulo={`Sucursales de ${datos?.nombre ?? 'la empresa'}`} sucursales={lista} />}
      </section>

      <PanelLateral abierto={configurando} titulo="Configurar empresa" descripcion="Datos de sus certificados." alCerrar={() => setConfigurando(false)}>
        {datos && <FormularioEmpresa empresa={datos} alGuardar={configurar} alCancelar={() => setConfigurando(false)} />}
      </PanelLateral>
    </>
  );
}
