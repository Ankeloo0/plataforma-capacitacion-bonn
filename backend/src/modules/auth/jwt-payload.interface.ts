export interface JwtPayload {
  sub: string;
  ver: number;
  //solo al entrar como un empleado: quien entro, su version de token y el registro del acceso
  por?: string;
  porVer?: number;
  acceso?: string;
}
