import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, ParseIntPipe, ParseUUIDPipe, Post, Put, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { PERMISOS } from '../../common/constants/permisos.js';
import { ROLES, ROLES_CON_PERMISOS } from '../../common/constants/roles.js';
import { RequierePermiso } from '../../common/decorators/requiere-permiso.decorator.js';
import { Roles } from '../../common/decorators/roles.decorator.js';
import { UsuarioActual } from '../../common/decorators/usuario-actual.decorator.js';
import type { PaginatedResponseDto } from '../../common/dto/paginated-response.dto.js';
import type { UsuarioSesion } from '../../common/interfaces/usuario-sesion.interface.js';
import { DestinosService } from './destinos.service.js';
import { AsignarCursosDto, CrearDestinoDto, EditarDestinoDto, QueryAsignadosDto, QueryCursosAsignablesDto } from './dto/destino.dto.js';
import type { AsignadoResponseDto, CursoAsignableDto, DestinoResponseDto, RepetidosDto } from './dto/destino-response.dto.js';

@ApiTags('Destinos')
@Roles(ROLES.SUPERUSUARIO, ...ROLES_CON_PERMISOS)
@RequierePermiso(PERMISOS.CURSOS_ASIGNAR)
@Controller()
export class DestinosController {
  constructor(private readonly destinosService: DestinosService) {}

  @ApiOperation({
    summary: 'Destinos de un curso',
    description:
      'Cada destino con el número de empleados activos a los que llega, aunque el curso siga en borrador, y si quien consulta puede retirarlo. ' +
      'Al administrador solo se le cuentan los empleados de sus sucursales.',
  })
  @Get('cursos/:id/destinos')
  listar(@Param('id', ParseUUIDPipe) id: string, @UsuarioActual() actor: UsuarioSesion): Promise<DestinoResponseDto[]> {
    return this.destinosService.listar(id, actor);
  }

  @ApiOperation({
    summary: 'Empleados que reciben el curso por más de un destino',
    description:
      'Empleados activos que coinciden con dos o más destinos del curso, aunque siga en borrador, con los destinos por los que les llega. ' +
      'Trae los primeros 50 y el total. Es una advertencia: no se impide. Al administrador solo se le cuentan los de sus sucursales.',
  })
  @Get('cursos/:id/destinos/repetidos')
  repetidos(@Param('id', ParseUUIDPipe) id: string, @UsuarioActual() actor: UsuarioSesion): Promise<RepetidosDto> {
    return this.destinosService.repetidos(id, actor);
  }

  @ApiOperation({
    summary: 'Agregar un destino',
    description:
      'El tipo lleva solo su dato (empresaId, marcaId, sucursalId o sabUsuarioId, con ids de SAB; ninguno para TODOS) y, salvo EMPLEADO, un área o un puesto opcional. ' +
      'diasParaCompletar da el plazo contado desde que cada empleado recibe el curso; con fecha límite fija en el curso responde 422 DESTINO_DIAS_CON_FECHA_FIJA. ' +
      'Un administrador solo crea destinos SUCURSAL y EMPLEADO de sus sucursales (403 DESTINO_FUERA_DE_ALCANCE). Un destino repetido responde 409 DESTINO_DUPLICADO. ' +
      'Si diasParaCompletar le daría otro plazo a empleados que ya tienen el curso, responde 409 DESTINO_CAMBIA_PLAZOS con detalle ' +
      '{ total, porDestino: [{ destinoId, empleados }], nuevaFecha, igualar: { destinos, otrosEmpleados, permitido } } y no guarda nada; ' +
      'se repite con plazoExistente: CONSERVAR (su fecha no cambia), CAMBIAR (vence en nuevaFecha, los días contados desde hoy) ' +
      'o IGUALAR (además, los destinos que chocan quedan con esos días y todos sus empleados vencen en nuevaFecha; 403 DESTINO_NO_IGUALABLE ' +
      'si alguno de esos destinos no lo puede retirar quien asigna). Quien recibe el curso por primera vez tiene el plazo más corto de sus destinos. ' +
      'empleadosNuevos dice a cuántos empleados les llegó el curso por primera vez (0 en borrador).',
  })
  @Post('cursos/:id/destinos')
  agregar(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CrearDestinoDto,
    @UsuarioActual() actor: UsuarioSesion,
  ): Promise<DestinoResponseDto> {
    return this.destinosService.agregar(id, dto, actor);
  }

  @ApiOperation({
    summary: 'Editar un destino',
    description:
      'Se manda el destino completo, como al agregarlo, y pasa por las mismas revisiones y respuestas (DESTINO_DUPLICADO, DESTINO_CAMBIA_PLAZOS con plazoExistente, etc.). ' +
      'En DESTINO_CAMBIA_PLAZOS, detalle.soloPorEste cuenta a quienes solo lo reciben por este destino y tenían el plazo anterior. ' +
      'Solo lo edita quien puede retirarlo (403 DESTINO_NO_EDITABLE). Si con el cambio algunos empleados dejan de recibir el curso, responde ' +
      '409 DESTINO_QUITA_EMPLEADOS con detalle { salen, entran } y no guarda nada; se repite con confirmarSalida: true. ' +
      'Quien deja de recibirlo conserva su avance y sus certificados. empleadosNuevos dice a cuántos les llegó por primera vez.',
  })
  @Put('destinos/:id')
  editar(@Param('id', ParseUUIDPipe) id: string, @Body() dto: EditarDestinoDto, @UsuarioActual() actor: UsuarioSesion): Promise<DestinoResponseDto> {
    return this.destinosService.editar(id, dto, actor);
  }

  @ApiOperation({
    summary: 'Retirar un destino',
    description:
      'El avance y los certificados se conservan. Un administrador solo retira destinos de sus sucursales o de sus empleados que haya puesto un administrador (403 DESTINO_NO_RETIRABLE).',
  })
  @HttpCode(HttpStatus.NO_CONTENT)
  @Delete('destinos/:id')
  retirar(@Param('id', ParseUUIDPipe) id: string, @UsuarioActual() actor: UsuarioSesion): Promise<void> {
    return this.destinosService.retirar(id, actor);
  }

  @ApiOperation({
    summary: 'Cursos que se pueden asignar a un empleado',
    description:
      'Los cursos publicados que quien consulta puede ver, con asignado = true si el empleado ya los recibe por algún destino. ' +
      'Un empleado fuera de las sucursales del administrador responde 404 EMPLEADO_NO_ENCONTRADO; uno dado de baja, 422 EMPLEADO_INACTIVO.',
  })
  @Get('empleados/:sabUsuarioId/cursos-asignables')
  cursosAsignables(
    @Param('sabUsuarioId', ParseIntPipe) sabUsuarioId: number,
    @Query() query: QueryCursosAsignablesDto,
    @UsuarioActual() actor: UsuarioSesion,
  ): Promise<PaginatedResponseDto<CursoAsignableDto>> {
    return this.destinosService.cursosAsignables(sabUsuarioId, query, actor);
  }

  @ApiOperation({
    summary: 'Asignar cursos a un empleado',
    description:
      'Crea un destino EMPLEADO en cada curso, todos en una transacción. Solo cursos publicados (422 CURSO_NO_PUBLICADO) que el empleado ' +
      'todavía no recibe (409 CURSO_YA_ASIGNADO). diasParaCompletar se aplica a los cursos sin fecha límite fija; los que la tienen conservan su fecha. ' +
      'Un empleado fuera de las sucursales del administrador responde 404.',
  })
  @HttpCode(HttpStatus.NO_CONTENT)
  @Post('empleados/:sabUsuarioId/cursos')
  asignarCursos(
    @Param('sabUsuarioId', ParseIntPipe) sabUsuarioId: number,
    @Body() dto: AsignarCursosDto,
    @UsuarioActual() actor: UsuarioSesion,
  ): Promise<void> {
    return this.destinosService.asignarCursos(sabUsuarioId, dto, actor);
  }

  @ApiOperation({
    summary: 'A quién llega un curso',
    description:
      'Empleados que reciben el curso publicado, con la fecha en que lo recibieron, su fecha límite y los destinos por los que les llega. ' +
      'El administrador solo ve los de sus sucursales.',
  })
  @Get('cursos/:id/asignados')
  listarAsignados(
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: QueryAsignadosDto,
    @UsuarioActual() actor: UsuarioSesion,
  ): Promise<PaginatedResponseDto<AsignadoResponseDto>> {
    return this.destinosService.listarAsignados(id, query, actor);
  }
}
