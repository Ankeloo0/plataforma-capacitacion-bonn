// lo que el empleado lleva de sus cursos. Lo ve el empleado en su inicio y, en su ficha,
// quien tiene "Ver empleados" y lo tiene en su alcance
export class ResumenEmpleadoDto {
  obligatorios: number;
  //obligatorios sin certificado
  obligatoriosPendientes: number;
  //el obligatorio pendiente con la fecha limite mas proxima, aunque ya haya vencido
  proximoVencimiento: { fecha: string; vencido: boolean } | null;
  //por estado, a hoy: sin iniciar + en proceso + vencidos + completados = asignados
  asignados: number;
  sinIniciar: number;
  enProceso: number;
  vencidos: number;
  completados: number;
  //con fecha limite que todavia no pasa (el filtro "Por vencer" de sus cursos)
  porVencer: number;
  //todos sus certificados, tambien de cursos que ya no recibe
  certificados: number;
  horas: number;
}
