import { zodResolver } from '@hookform/resolvers/zod';
import { Building2, IdCard, LockKeyhole, LogIn } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { Alerta } from '../../../components/ui/Alerta';
import { Button } from '../../../components/ui/Button';
import { Input } from '../../../components/ui/Input';
import { PasswordInput } from '../../../components/ui/PasswordInput';
import { Select } from '../../../components/ui/Select';
import { Skeleton } from '../../../components/ui/Skeleton';
import { useConsulta } from '../../../hooks/useConsulta';
import type { ApiError } from '../../../services/api/client';
import styles from '../pages/AuthPages.module.css';
import { authService } from '../services/auth.service';
import { useAuthStore } from '../stores/auth.store';
import type { Perfil, ReferenciaSab } from '../types/auth.types';

const esquema = z.object({
  empresaId: z.string().min(1, 'Elige tu empresa.'),
  numeroEmpleado: z
    .string()
    .trim()
    .min(1, 'Escribe tu número de empleado.')
    .regex(/^\d{1,9}$/, 'El número de empleado solo lleva números.'),
  password: z.string().min(1, 'Escribe tu contraseña.'),
});

type Datos = z.infer<typeof esquema>;

// El dispositivo recuerda la empresa para no elegirla cada vez. Si el navegador
// no deja guardar (modo privado), solo se vuelve a elegir.
const CLAVE_EMPRESA = 'bonn_empresa_login';

function empresaRecordada(): string {
  try {
    return localStorage.getItem(CLAVE_EMPRESA) ?? '';
  } catch {
    return '';
  }
}

function recordarEmpresa(id: string): void {
  try {
    localStorage.setItem(CLAVE_EMPRESA, id);
  } catch {
    // Sin almacenamiento disponible
  }
}

// Para todos los roles, con los datos de SAB. El numero de empleado solo es unico dentro de la empresa, por eso se pide la empresa
export function FormularioLogin({ alEntrar }: { alEntrar: (usuario: Perfil) => void }) {
  const empresas = useConsulta(authService.listarEmpresas);

  if (empresas.estado === 'cargando') {
    return (
      <div className={styles.formulario} aria-busy="true">
        <Skeleton alto={68} />
        <Skeleton alto={68} />
        <Skeleton alto={68} />
      </div>
    );
  }
  if (empresas.estado === 'error') {
    return (
      <div className={styles.formulario}>
        <Alerta>No se pudo cargar la lista de empresas. Revisa tu conexión e intenta de nuevo.</Alerta>
        <Button variante="secundario" onClick={empresas.recargar}>
          Reintentar
        </Button>
      </div>
    );
  }
  if (empresas.datos.length === 0) {
    return (
      <div className={styles.formulario}>
        <Alerta tono="info">No hay empresas activas en SAB. Pide ayuda al responsable de la plataforma.</Alerta>
      </div>
    );
  }
  return <Campos empresas={empresas.datos} alEntrar={alEntrar} />;
}

// Se monta con la lista ya cargada para que la empresa recordada quede elegida desde el inicio
function Campos({ empresas, alEntrar }: { empresas: ReferenciaSab[]; alEntrar: (usuario: Perfil) => void }) {
  const iniciarSesion = useAuthStore((s) => s.iniciarSesion);
  const [errorServidor, setErrorServidor] = useState<string | null>(null);

  const recordada = empresaRecordada();
  //el select trabaja con texto; el id de SAB se convierte al enviar
  const inicial = empresas.some((e) => String(e.id) === recordada) ? recordada : empresas.length === 1 ? String(empresas[0].id) : '';

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<Datos>({
    resolver: zodResolver(esquema),
    mode: 'onBlur',
    defaultValues: { empresaId: inicial, numeroEmpleado: '', password: '' },
  });

  async function enviar({ empresaId, numeroEmpleado, password }: Datos) {
    setErrorServidor(null);
    try {
      const usuario = await iniciarSesion(Number(empresaId), numeroEmpleado, password);
      recordarEmpresa(empresaId);
      alEntrar(usuario);
    } catch (error) {
      setErrorServidor((error as ApiError).message);
    }
  }

  return (
    <form className={styles.formulario} onSubmit={handleSubmit(enviar)} noValidate>
      <Select
        etiqueta="Empresa"
        textoVacio="Elige tu empresa"
        icono={Building2}
        opciones={empresas.map((e) => ({ valor: String(e.id), etiqueta: e.nombre }))}
        error={errors.empresaId?.message}
        {...register('empresaId')}
      />
      <Input
        etiqueta="Número de empleado"
        autoComplete="username"
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        placeholder="p. ej. 1024"
        icono={IdCard}
        error={errors.numeroEmpleado?.message}
        {...register('numeroEmpleado')}
      />
      <PasswordInput
        etiqueta="Contraseña"
        autoComplete="current-password"
        icono={LockKeyhole}
        error={errors.password?.message}
        {...register('password')}
      />

      {errorServidor && <Alerta>{errorServidor}</Alerta>}

      <Button type="submit" tamano="grande" icono={LogIn} cargando={isSubmitting} textoCargando="Ingresando…" className={styles.ingresar}>
        Ingresar
      </Button>
    </form>
  );
}
