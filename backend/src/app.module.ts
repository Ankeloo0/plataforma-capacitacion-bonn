import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { ScheduleModule } from '@nestjs/schedule';
import { TypeOrmModule } from '@nestjs/typeorm';
import { PermisosGuard } from './common/guards/permisos.guard.js';
import { RolesGuard } from './common/guards/roles.guard.js';
import { AdministradoresModule } from './modules/administradores/administradores.module.js';
import { AsistenteModule } from './modules/asistente/asistente.module.js';
import { AprendizajeModule } from './modules/aprendizaje/aprendizaje.module.js';
import { AuthModule } from './modules/auth/auth.module.js';
import { CatalogoModule } from './modules/catalogo/catalogo.module.js';
import { CursosModule } from './modules/cursos/cursos.module.js';
import { DashboardModule } from './modules/dashboard/dashboard.module.js';
import { EmpleadosModule } from './modules/empleados/empleados.module.js';
import { CertificadosModule } from './modules/certificados/certificados.module.js';
import { EvaluacionesModule } from './modules/evaluaciones/evaluaciones.module.js';
import { JwtAuthGuard } from './modules/auth/guards/jwt-auth.guard.js';
import { MustChangePasswordGuard } from './modules/auth/guards/must-change-password.guard.js';
import { SoloLecturaEntrandoComoGuard } from './modules/auth/guards/solo-lectura-entrando-como.guard.js';
import { EmpresasModule } from './modules/empresas/empresas.module.js';
import configuration from './config/configuration.js';
import { envValidationSchema } from './config/env.validation.js';
import { HealthModule } from './modules/health/health.module.js';
import { MarcasModule } from './modules/marcas/marcas.module.js';
import { NotificacionesModule } from './modules/notificaciones/notificaciones.module.js';
import { ReportesModule } from './modules/reportes/reportes.module.js';
import { SabModule } from './modules/sab/sab.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      ignoreEnvFile: process.env.IGNORE_ENV_FILE === 'true',
      load: [configuration],
      validationSchema: envValidationSchema,
    }),
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        type: 'postgres',
        host: config.get<string>('database.host'),
        port: config.get<number>('database.port'),
        database: config.get<string>('database.name'),
        username: config.get<string>('database.user'),
        password: config.get<string>('database.password'),
        autoLoadEntities: true,
        //nunca sincronizar el esquema automaticamente: todo cambio es una migracion
        synchronize: false,
      }),
    }),
    //tareas programadas dentro de la api
    ScheduleModule.forRoot(),
    SabModule,
    HealthModule,
    AuthModule,
    EmpresasModule,
    MarcasModule,
    AdministradoresModule,
    CatalogoModule,
    EmpleadosModule,
    CursosModule,
    EvaluacionesModule,
    CertificadosModule,
    AprendizajeModule,
    NotificacionesModule,
    DashboardModule,
    ReportesModule,
    AsistenteModule,
  ],
  // Se ejecutan en este orden: sesion, contrasena temporal, rol y permiso
  providers: [
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: MustChangePasswordGuard },
    { provide: APP_GUARD, useClass: SoloLecturaEntrandoComoGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
    { provide: APP_GUARD, useClass: PermisosGuard },
  ],
})
export class AppModule {}
