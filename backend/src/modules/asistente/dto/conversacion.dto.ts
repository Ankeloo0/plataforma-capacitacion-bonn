import { IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { Recortar } from '../../../common/utils/transformaciones.js';
import type { Conversacion, Mensaje } from '../conversaciones.repository.js';

export class PreguntarDto {
  @Recortar()
  @IsString()
  @IsNotEmpty({ message: 'Escribe tu pregunta.' })
  @MaxLength(1000, { message: 'La pregunta no puede pasar de 1000 caracteres.' })
  pregunta: string;
}

export class ConversacionResponseDto {
  id: string;
  titulo: string;
  actualizadoEn: string;

  static desde({ id, titulo, actualizadoEn }: Conversacion): ConversacionResponseDto {
    return { id, titulo, actualizadoEn: actualizadoEn.toISOString() };
  }
}

export class MensajeResponseDto {
  id: string;
  autor: Mensaje['autor'];
  contenido: string;
  creadoEn: string;
}

export class ConversacionDetalleResponseDto extends ConversacionResponseDto {
  mensajes: MensajeResponseDto[];

  static conMensajes(conversacion: Conversacion, mensajes: Mensaje[]): ConversacionDetalleResponseDto {
    return {
      id: conversacion.id,
      titulo: conversacion.titulo,
      actualizadoEn: conversacion.actualizadoEn.toISOString(),
      mensajes: mensajes.map(({ id, autor, contenido, creadoEn }) => ({ id, autor, contenido, creadoEn: creadoEn.toISOString() })),
    };
  }
}
