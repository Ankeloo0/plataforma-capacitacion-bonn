import { zodResolver } from '@hookform/resolvers/zod';
import { useCallback, useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { z } from 'zod';
import { Alerta } from '../../../components/ui/Alerta';
import { Button } from '../../../components/ui/Button';
import { CampoBusqueda } from '../../../components/ui/CampoBusqueda';
import formulario from '../../../components/ui/Formulario.module.css';
import { Input } from '../../../components/ui/Input';
import { Select } from '../../../components/ui/Select';
import { SelectorBusqueda } from '../../../components/ui/SelectorBusqueda';
import { Skeleton } from '../../../components/ui/Skeleton';
import { useConsulta } from '../../../hooks/useConsulta';
import type { ApiError } from '../../../services/api/client';
import { fechaDia } from '../../../utils/formato';
import { catalogoSabService } from '../../catalogo/services/catalogo-sab.service';
import { empleadosService } from '../../empleados/services/empleados.service';
import { empresasService } from '../../empresas/services/empresas.service';
import { marcasService } from '../../marcas/services/marcas.service';
import { alcanceService } from '../../selector-sucursales/services/alcance.service';
import type { DatosDestino, Destino, TipoDestino } from '../types/destinos.types';
import type { Curso } from '../types/cursos.types';
import { TIPOS_DESTINO } from '../utils/destino';

type Filtro = 'ninguno' | 'area' | 'puesto';

type CampoDestino = 'empresaId' | 'marcaId' | 'sucursalId' | 'sabUsuarioId' | 'areaId' | 'puestoId';

//el campo que pide cada tipo de destino y cada filtro, con su mensaje si falta
const CAMPO_DEL_TIPO: Partial<Record<TipoDestino, { campo: CampoDestino; falta: string }>> = {
  EMPRESA: { campo: 'empresaId', falta: 'Elige la empresa.' },
  MARCA: { campo: 'marcaId', falta: 'Elige la marca.' },
  SUCURSAL: { campo: 'sucursalId', falta: 'Elige la sucursal.' },
  EMPLEADO: { campo: 'sabUsuarioId', falta: 'Elige al empleado.' },
};

const CAMPO_DEL_FILTRO: Partial<Record<Filtro, { campo: CampoDestino; falta: string }>> = {
  area: { campo: 'areaId', falta: 'Elige el área.' },
  puesto: { campo: 'puestoId', falta: 'Elige el puesto.' },
};

const esquema = z
  .object({
    tipo: z.enum(['TODOS', 'EMPRESA', 'MARCA', 'SUCURSAL', 'EMPLEADO']),
    empresaId: z.string(),
    marcaId: z.string(),
    sucursalId: z.string(),
    sabUsuarioId: z.string(),
    filtro: z.enum(['ninguno', 'area', 'puesto']),
    areaId: z.string(),
    puestoId: z.string(),
    dias: z.string().trim(),
  })
  .superRefine((d, ctx) => {
    const falta = (campo: keyof typeof d, message: string) => ctx.addIssue({ code: 'custom', path: [campo], message });
    const delTipo = CAMPO_DEL_TIPO[d.tipo];
    if (delTipo && !d[delTipo.campo]) falta(delTipo.campo, delTipo.falta);
    const delFiltro = d.tipo === 'EMPLEADO' ? undefined : CAMPO_DEL_FILTRO[d.filtro];
    if (delFiltro && !d[delFiltro.campo]) falta(delFiltro.campo, delFiltro.falta);
    if (d.dias && (!/^\d{1,3}$/.test(d.dias) || Number(d.dias) < 1)) falta('dias', 'Escribe un número de días de 1 a 999.');
  });

type Datos = z.infer<typeof esquema>;

//que error de la API va junto a que campo
const CAMPO_DEL_ERROR: Record<string, keyof Datos> = {
  EMPRESA_INACTIVA: 'empresaId',
  EMPRESA_NO_ENCONTRADA: 'empresaId',
  MARCA_INACTIVA: 'marcaId',
  MARCA_NO_ENCONTRADA: 'marcaId',
  SUCURSAL_INACTIVA: 'sucursalId',
  SUCURSAL_NO_ENCONTRADA: 'sucursalId',
  EMPLEADO_INACTIVO: 'sabUsuarioId',
  EMPLEADO_NO_ENCONTRADO: 'sabUsuarioId',
  AREA_NO_ENCONTRADA: 'areaId',
  AREA_INACTIVA: 'areaId',
  PUESTO_NO_ENCONTRADO: 'puestoId',
  PUESTO_INACTIVO: 'puestoId',
  DESTINO_DIAS_CON_FECHA_FIJA: 'dias',
};

const OPCIONES_FILTRO: { valor: Filtro; etiqueta: string }[] = [
  { valor: 'ninguno', etiqueta: 'Todas las áreas y puestos' },
  { valor: 'area', etiqueta: 'Solo un área' },
  { valor: 'puesto', etiqueta: 'Solo un puesto' },
];

//agregar o editar un destino: a quien, opcionalmente hasta el area o el puesto, y el plazo en dias.
//el administrador solo elige sus sucursales o sus empleados; la API lo vuelve a revisar
export function FormularioDestino({
  curso,
  esSuperusuario,
  destino,
  alGuardar,
  alCancelar,
}: {
  curso: Curso;
  esSuperusuario: boolean;
  //al editar, sus datos de inicio
  destino?: Destino;
  alGuardar: (datos: DatosDestino) => Promise<void>;
  alCancelar: () => void;
}) {
  const [errorServidor, setErrorServidor] = useState<string | null>(null);
  const [busquedaEmpleado, setBusquedaEmpleado] = useState('');
  const tipos: TipoDestino[] = esSuperusuario ? ['TODOS', 'EMPRESA', 'MARCA', 'SUCURSAL', 'EMPLEADO'] : ['SUCURSAL', 'EMPLEADO'];

  const {
    register,
    handleSubmit,
    setError,
    control,
    formState: { errors, isSubmitting },
  } = useForm<Datos>({
    resolver: zodResolver(esquema),
    mode: 'onBlur',
    defaultValues: valoresIniciales(destino, tipos[0]),
  });
  const [tipo, filtro] = useWatch({ control, name: ['tipo', 'filtro'] });

  //de SAB llegan completas; solo se ofrecen las activas
  const empresas = useConsulta(
    useCallback(async () => (esSuperusuario ? (await empresasService.listar()).filter((e) => e.activo) : []), [esSuperusuario]),
  );
  const marcas = useConsulta(useCallback(async () => (esSuperusuario ? (await marcasService.listar()).filter((m) => m.activo) : []), [esSuperusuario]));
  const sucursales = useConsulta(useCallback(() => alcanceService.listarSucursales(), []));
  const areas = useConsulta(useCallback(async () => (await catalogoSabService.listarAreas()).filter((a) => a.activo), []));
  const puestos = useConsulta(useCallback(async () => (await catalogoSabService.listarPuestos()).filter((p) => p.activo), []));
  const empleados = useConsulta(
    useCallback(
      () =>
        tipo === 'EMPLEADO'
          ? empleadosService
              .listar({ page: 1, limit: 20, search: busquedaEmpleado, rol: 'todos', areaId: '', puestoId: '', activo: 'true' })
              .then((p) => p.data)
          : Promise.resolve([]),
      [tipo, busquedaEmpleado],
    ),
  );

  const fechaFija = curso.fechaLimite;

  //al editar, el empleado del destino se ofrece aunque la busqueda no lo traiga
  const actual = destino?.empleado;
  const opcionesEmpleado = (empleados.datos ?? []).map((e) => ({
    valor: String(e.sabUsuarioId),
    etiqueta: `${[e.nombres, e.apellidoPaterno, e.apellidoMaterno].filter(Boolean).join(' ')} · No. ${e.numeroEmpleado} · ${e.sucursal.nombre}`,
  }));
  if (actual && !opcionesEmpleado.some((o) => o.valor === String(actual.sabUsuarioId))) {
    opcionesEmpleado.unshift({ valor: String(actual.sabUsuarioId), etiqueta: `${actual.nombre} · No. ${actual.numeroEmpleado}` });
  }

  async function enviar(v: Datos) {
    setErrorServidor(null);
    try {
      await alGuardar(aDatosDestino(v, fechaFija));
    } catch (error) {
      const { code, message } = error as ApiError;
      const campo = code ? CAMPO_DEL_ERROR[code] : undefined;
      if (campo) setError(campo, { message }, { shouldFocus: true });
      else setErrorServidor(message);
    }
  }

  //al editar, las listas tienen que estar antes de armar el formulario: si no, sus selects no muestran el valor guardado
  const sinCatalogos = [empresas, marcas, sucursales, areas, puestos].some((c) => c.datos === null && c.estado === 'cargando');
  if (destino && sinCatalogos) {
    return (
      <div aria-busy="true" aria-label="Cargando el destino">
        <Skeleton alto={320} />
      </div>
    );
  }

  return (
    <form className={formulario.formulario} onSubmit={handleSubmit(enviar)} noValidate>
      <p className={formulario.nota}>Los campos con * son obligatorios.</p>
      <Select
        etiqueta="Dirigido a"
        required
        opciones={tipos.map((t) => ({ valor: t, etiqueta: TIPOS_DESTINO[t] }))}
        ayuda={esSuperusuario ? undefined : 'Puedes dirigirlo a tus sucursales o a empleados de tus sucursales.'}
        {...register('tipo')}
      />

      {tipo === 'EMPRESA' && (
        <Select
          etiqueta="Empresa"
          required
          textoVacio={empresas.datos ? 'Elige una empresa' : 'Cargando empresas…'}
          opciones={(empresas.datos ?? []).map((e) => ({ valor: String(e.id), etiqueta: e.nombre }))}
          error={errors.empresaId?.message}
          {...register('empresaId')}
        />
      )}
      {tipo === 'MARCA' && (
        <Select
          etiqueta="Marca"
          required
          textoVacio={marcas.datos ? 'Elige una marca' : 'Cargando marcas…'}
          opciones={(marcas.datos ?? []).map((m) => ({ valor: String(m.id), etiqueta: m.nombre }))}
          ayuda="Llega a las sucursales de esa marca en todas las empresas."
          error={errors.marcaId?.message}
          {...register('marcaId')}
        />
      )}
      {tipo === 'SUCURSAL' && (
        <Controller
          control={control}
          name="sucursalId"
          render={({ field }) => (
            <SelectorBusqueda
              {...field}
              etiqueta="Sucursal"
              required
              placeholder={sucursales.datos ? 'Elige una sucursal' : 'Cargando sucursales…'}
              opciones={(sucursales.datos ?? []).map((s) => ({ valor: String(s.id), etiqueta: `${s.nombre} · ${s.empresa.nombre}` }))}
              error={errors.sucursalId?.message}
            />
          )}
        />
      )}
      {tipo === 'EMPLEADO' && (
        <div className={formulario.grupo}>
          <CampoBusqueda etiqueta="Buscar empleado" placeholder="Buscar por nombre o número" valor={busquedaEmpleado} alBuscar={setBusquedaEmpleado} />
          <Select
            etiqueta="Empleado"
            required
            textoVacio={empleados.datos ? (empleados.datos.length ? 'Elige un empleado' : 'Ningún empleado coincide') : 'Buscando…'}
            opciones={opcionesEmpleado}
            error={errors.sabUsuarioId?.message}
            {...register('sabUsuarioId')}
          />
        </div>
      )}

      {tipo !== 'EMPLEADO' && (
        <div className={formulario.grupo}>
          <Select etiqueta="Hasta" opciones={OPCIONES_FILTRO} {...register('filtro')} />
          {filtro === 'area' && (
            <Controller
              control={control}
              name="areaId"
              render={({ field }) => (
                <SelectorBusqueda
                  {...field}
                  etiqueta="Área"
                  required
                  placeholder="Elige un área"
                  opciones={(areas.datos ?? []).map((a) => ({ valor: String(a.id), etiqueta: a.nombre }))}
                  error={errors.areaId?.message}
                />
              )}
            />
          )}
          {filtro === 'puesto' && (
            <Controller
              control={control}
              name="puestoId"
              render={({ field }) => (
                <SelectorBusqueda
                  {...field}
                  etiqueta="Puesto"
                  required
                  placeholder="Elige un puesto"
                  opciones={(puestos.datos ?? []).map((p) => ({ valor: String(p.id), etiqueta: p.nombre }))}
                  error={errors.puestoId?.message}
                />
              )}
            />
          )}
        </div>
      )}

      <Input
        etiqueta="Días para completarlo"
        inputMode="numeric"
        autoComplete="off"
        disabled={Boolean(fechaFija)}
        ayuda={
          fechaFija
            ? `El curso tiene fecha límite fija (${fechaDia(fechaFija)}). Quítala en los datos del curso para dar días por destino.`
            : 'Opcional. Se cuentan desde que cada empleado recibe el curso; un empleado nuevo tiene sus días completos.'
        }
        error={errors.dias?.message}
        {...register('dias')}
      />
      {curso.estado === 'PUBLICADO' && !fechaFija && (
        <p className={formulario.aviso}>Si los días cambian el plazo de quien ya tiene el curso, se te pregunta qué fecha límite debe tener.</p>
      )}
      {destino && curso.estado === 'PUBLICADO' && (
        <p className={formulario.aviso}>Si con el cambio alguien deja de recibir el curso, se te pide confirmarlo. Conserva su avance y sus certificados.</p>
      )}

      {errorServidor && <Alerta>{errorServidor}</Alerta>}
      <div className={formulario.acciones}>
        <Button type="submit" cargando={isSubmitting} textoCargando={destino ? 'Guardando…' : 'Agregando…'}>
          {destino ? 'Guardar cambios' : 'Agregar destino'}
        </Button>
        <Button variante="secundario" onClick={alCancelar}>
          Cancelar
        </Button>
      </div>
    </form>
  );
}

//solo viaja el campo del tipo elegido y, si no es un empleado, el del filtro
function aDatosDestino(v: Datos, fechaFija: string | null): DatosDestino {
  const datos: DatosDestino = { tipo: v.tipo };
  const delTipo = CAMPO_DEL_TIPO[v.tipo];
  if (delTipo) datos[delTipo.campo] = Number(v[delTipo.campo]);
  const delFiltro = v.tipo === 'EMPLEADO' ? undefined : CAMPO_DEL_FILTRO[v.filtro];
  if (delFiltro) datos[delFiltro.campo] = Number(v[delFiltro.campo]);
  if (v.dias && !fechaFija) datos.diasParaCompletar = Number(v.dias);
  return datos;
}

function valoresIniciales(destino: Destino | undefined, tipo: TipoDestino): Datos {
  const id = (ref: { id: number } | null | undefined) => (ref ? String(ref.id) : '');
  return {
    tipo: destino?.tipo ?? tipo,
    empresaId: id(destino?.empresa),
    marcaId: id(destino?.marca),
    sucursalId: id(destino?.sucursal),
    sabUsuarioId: destino?.empleado ? String(destino.empleado.sabUsuarioId) : '',
    filtro: destino?.area ? 'area' : destino?.puesto ? 'puesto' : 'ninguno',
    areaId: id(destino?.area),
    puestoId: id(destino?.puesto),
    dias: destino?.diasParaCompletar ? String(destino.diasParaCompletar) : '',
  };
}
