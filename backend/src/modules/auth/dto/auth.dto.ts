import { IsInt, IsNotEmpty, IsPositive, IsString, Matches, MaxLength } from 'class-validator';
import { Recortar } from '../../../common/utils/transformaciones.js';

//el numero de empleado solo es unico dentro de la empresa, por eso se pide
export class LoginDto {
  //id de SAB
  @IsInt({ message: 'Elige tu empresa.' })
  @IsPositive({ message: 'Elige tu empresa.' })
  empresaId: number;

  //en SAB es un entero
  @Recortar()
  @IsString()
  @IsNotEmpty({ message: 'Escribe tu número de empleado.' })
  @Matches(/^\d{1,9}$/, { message: 'El número de empleado solo lleva números.' })
  numeroEmpleado: string;

  @IsString()
  @IsNotEmpty({ message: 'Escribe tu contraseña.' })
  @MaxLength(72)
  password: string;
}
