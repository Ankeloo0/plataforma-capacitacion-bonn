//de SAB: id, nombre y estado. la plataforma solo guarda las instrucciones del asistente
export interface Marca {
  id: number;
  nombre: string;
  activo: boolean;
  //a cuantas sucursales y empresas activas afecta un cambio
  sucursales: number;
  empresas: number;
  logoUrl: string | null;
  instruccionesAsistente: string | null;
  //null = nadie la ha configurado
  actualizadoEn: string | null;
  actualizadoPor: string | null;
}

export interface ConfiguracionMarca {
  instruccionesAsistente: string | null;
}
