export interface ReferenciaCertificado {
  id: string;
  folio: string;
}

//los datos del dia en que se emitio
export interface Certificado extends ReferenciaCertificado {
  emitidoEn: string;
  empleado: string;
  empresa: string;
  sucursal: string;
  marca: string;
  curso: string;
  duracionHoras: number;
  calificacion: number;
}

export interface FiltrosCertificados {
  page: number;
  limit: number;
  search: string;
  //los de una persona, en su ficha
  sabUsuarioId?: number;
}
