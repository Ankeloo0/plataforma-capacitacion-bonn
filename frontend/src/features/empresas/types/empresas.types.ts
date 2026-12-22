//de SAB: id, nombre y estado. la plataforma guarda la configuracion de sus certificados
export interface Empresa {
  id: number;
  nombre: string;
  activo: boolean;
  sucursalesActivas: number;
  empleadosActivos: number;
  //sin configurar es el provisional: E y su id de SAB
  prefijoFolio: string;
  logoUrl: string | null;
  firmaUrl: string | null;
  firmanteNombre: string | null;
  firmanteCargo: string | null;
  //null = nadie la ha configurado
  actualizadoEn: string | null;
  actualizadoPor: string | null;
}

export interface ConfiguracionEmpresa {
  prefijoFolio: string;
  firmanteNombre: string | null;
  firmanteCargo: string | null;
}
