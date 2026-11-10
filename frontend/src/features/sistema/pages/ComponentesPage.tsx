import {
  ArrowUpRight,
  BadgeCheck,
  Award,
  ShieldCheck,
  TriangleAlert,
  Circle,
  CircleAlert,
  CircleCheck,
  CircleDashed,
  Clock,
  IdCard,
  LockKeyhole,
  Plus,
  Save,
  Trash2,
} from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { LogoPlataforma } from '../../../components/ui/LogoPlataforma';
import { Avatar } from '../../../components/ui/Avatar';
import { Button } from '../../../components/ui/Button';
import { Chip } from '../../../components/ui/Chip';
import { Input } from '../../../components/ui/Input';
import { Alerta } from '../../../components/ui/Alerta';
import { AnilloAvance } from '../../../components/ui/AnilloAvance';
import { BarraAvance } from '../../../components/ui/BarraAvance';
import { EncabezadoPagina } from '../../../components/ui/EncabezadoPagina';
import { Tabla } from '../../../components/ui/Tabla';
import clasesTabla from '../../../components/ui/Tabla.module.css';
import { Tarjeta } from '../../../components/ui/Tarjeta';
import { TarjetaIndicador } from '../../../components/ui/TarjetaIndicador';
import styles from './ComponentesPage.module.css';

//catalogo de los componentes base con todos sus estados
//solo existe en desarrollo: sirve para revisar la identidad de la plataforma antes de construir pantallas.
export function ComponentesPage() {
  const [guardando, setGuardando] = useState(false);
  const [numero, setNumero] = useState('10234');

  function simularGuardado() {
    setGuardando(true);
    setTimeout(() => setGuardando(false), 2000);
  }

  return (
    <main className={styles.pagina}>
      <LogoPlataforma alto={52} variante="completa" className={styles.logo} />
      <EncabezadoPagina
        etiqueta="Sistema"
        titulo="Componentes base"
        descripcion="Las piezas del rediseño con todos sus estados. Pasa el cursor, usa el teclado (Tab) y prueba cada estado. Los datos son de ejemplo."
        acciones={<Button icono={Plus}>Acción primaria</Button>}
      />

      <Seccion titulo="Sobre azul noche">
        <div className={styles.noche}>
          <div className={styles.nocheTexto}>
            <span className={styles.nocheChip}>
              <ShieldCheck size={18} strokeWidth={1.75} aria-hidden="true" />
              Cumplimiento de obligatorios
            </span>
            <p className={styles.nocheTitular}>
              Faltan <em>3 asignaciones</em> por cerrar.
            </p>
            <div className={styles.nocheAcciones}>
              <Button variante="dorado">Acción sobre noche</Button>
            </div>
          </div>
          <AnilloAvance valor={40} etiqueta="Cumplimiento de ejemplo" leyenda="Cumplido" tono="noche" />
        </div>
      </Seccion>

      <Seccion titulo="Indicadores">
        <div className={styles.rejillaIndicadores}>
          <TarjetaIndicador icono={CircleAlert} tono="critico" etiqueta="Asignaciones vencidas" valor="1" detalle="1 empleado" />
          <TarjetaIndicador
            icono={CircleCheck}
            tono="exito"
            etiqueta="Aprobación al primer intento"
            valor="50 %"
            comparacion={{ texto: '+12 pts', tendencia: 'mejor' }}
          />
          <TarjetaIndicador icono={Award} tono="info" etiqueta="Certificados emitidos" valor="2" comparacion={{ texto: 'Sin cambio', tendencia: 'igual' }} />
        </div>
        <Fila etiqueta="Anillos">
          <AnilloAvance valor={67} etiqueta="Avance de ejemplo" leyenda="Avance" />
          <AnilloAvance valor={25} etiqueta="Avance de ejemplo" tamano="chico" />
        </Fila>
      </Seccion>

      <Seccion titulo="Tarjeta con tabla">
        <Tarjeta
          etiqueta="Catálogo"
          titulo="Cursos asignados"
          pegada
          accion={
            <a href="#ver-todos" className={styles.enlaceAccion}>
              Ver todos <ArrowUpRight size={18} strokeWidth={1.75} aria-hidden="true" />
            </a>
          }
        >
          <Tabla titulo="Cursos asignados (ejemplo)">
            <thead>
              <tr>
                <th scope="col">Curso</th>
                <th scope="col">Asignados</th>
                <th scope="col">Progreso</th>
                <th scope="col" className={clasesTabla.numero}>
                  Fecha límite
                </th>
              </tr>
            </thead>
            <tbody>
              {CURSOS.map((c) => (
                <tr key={c.titulo}>
                  <td data-etiqueta="Curso">
                    <span className={styles.celdaTitulo}>{c.titulo}</span>
                    <Chip tono="marca" icono={BadgeCheck}>
                      Obligatorio
                    </Chip>
                  </td>
                  <td data-etiqueta="Asignados" className="cifras-tabulares">
                    <strong>{c.hechos}</strong> <span className={styles.tenue}>/ {c.total}</span>
                  </td>
                  <td data-etiqueta="Progreso" className={styles.celdaAvance}>
                    <BarraAvance valor={c.avance} etiqueta={`Progreso de ${c.titulo}`} />
                  </td>
                  <td data-etiqueta="Fecha límite" className={`${clasesTabla.numero} ${styles.tenue}`}>
                    {c.fecha}
                  </td>
                </tr>
              ))}
            </tbody>
          </Tabla>
        </Tarjeta>
      </Seccion>

      <Seccion titulo="Alertas en línea">
        <div className={styles.columna}>
          <Alerta tono="nota">Nota crema: orienta sin urgencia.</Alerta>
          <Alerta tono="nota" icono={LockKeyhole}>
            <strong>Con su propio icono.</strong> Como el aviso de la contraseña en el acceso.
          </Alerta>
          <Alerta tono="info">Información.</Alerta>
          <Alerta tono="exito">Se guardaron los cambios.</Alerta>
          <Alerta>No se pudo cargar la información. Intenta de nuevo.</Alerta>
        </div>
      </Seccion>

      <Seccion titulo="Botones">
        <Fila etiqueta="Variantes">
          <Button icono={Plus}>Nuevo empleado</Button>
          <Button variante="secundario">Vista previa</Button>
          <Button variante="texto">Ver curso</Button>
          <Button variante="peligro" icono={Trash2}>
            Archivar curso
          </Button>
        </Fila>
        <Fila etiqueta="Tamaños">
          <Button tamano="compacto">Compacto · 32 px</Button>
          <Button>Normal · 40 px</Button>
          <Button tamano="grande">Grande · 48 px</Button>
        </Fila>
        <Fila etiqueta="Cargando">
          <Button icono={Save} cargando={guardando} textoCargando="Guardando…" onClick={simularGuardado}>
            Guardar
          </Button>
          <Button variante="secundario" cargando textoCargando="Generando…">
            Generar reporte
          </Button>
        </Fila>
        <Fila etiqueta="Deshabilitados">
          <Button disabled motivoDeshabilitado="Completa todos los temas para presentar la evaluación final">
            Presentar evaluación
          </Button>
          <Button variante="secundario" disabled>
            Cancelar
          </Button>
          <Button variante="texto" disabled>
            Ver certificado
          </Button>
        </Fila>
      </Seccion>

      <Seccion titulo="Campos de formulario">
        <p className={styles.nota}>Los campos marcados con * son obligatorios.</p>
        <div className={styles.rejillaCampos}>
          <Input
            etiqueta="Número de empleado"
            required
            ayuda="Único dentro de la empresa."
            value={numero}
            onChange={(e) => setNumero(e.target.value)}
          />
          <Input etiqueta="Usuario" placeholder="p. ej. jperez" required />
          <Input
            etiqueta="Número de empleado"
            required
            defaultValue="10234"
            error="Ese número ya existe en esta empresa. Revisa si el empleado ya fue dado de alta."
          />
          <Input etiqueta="Apellido materno" placeholder="p. ej. Ramírez" />
          <Input etiqueta="Número de empleado (con icono)" icono={IdCard} placeholder="p. ej. 1024" />
          <Input etiqueta="Sucursal" defaultValue="Volkswagen Bonn Oaxaca" readOnly ayuda="Se asigna desde tu sesión." />
          <Input etiqueta="Fecha de ingreso" type="date" disabled />
        </div>
      </Seccion>

      <Seccion titulo="Foto de perfil">
        <Fila etiqueta="Tamaños">
          <Avatar id="u-1" nombres="Ana" apellidoPaterno="López" tamano={24} />
          <Avatar id="u-1" nombres="Ana" apellidoPaterno="López" tamano={32} />
          <Avatar id="u-1" nombres="Ana" apellidoPaterno="López" tamano={40} />
          <Avatar id="u-1" nombres="Ana" apellidoPaterno="López" tamano={96} />
        </Fila>
        <Fila etiqueta="Color estable por persona">
          {PERSONAS.map((p) => (
            <Avatar key={p.id} {...p} tamano={40} />
          ))}
        </Fila>
        <Fila etiqueta="Superpuestas · foto que no carga">
          <span className={styles.pila}>
            {PERSONAS.slice(0, 4).map((p) => (
              <Avatar key={p.id} {...p} tamano={32} superpuesto />
            ))}
          </span>
          <Avatar id="u-9" nombres="Foto" apellidoPaterno="Rota" src="/no-existe.jpg" tamano={40} />
        </Fila>
      </Seccion>

      <Seccion titulo="Chips de estado">
        <Fila etiqueta="Estados del curso">
          <Chip tono="neutro" icono={Circle}>
            Sin iniciar
          </Chip>
          <Chip tono="info" icono={CircleDashed}>
            En proceso · 45 %
          </Chip>
          <Chip tono="exito" icono={CircleCheck}>
            Completado
          </Chip>
          <Chip tono="critico" icono={CircleAlert}>
            Vencido
          </Chip>
        </Fila>
        <Fila etiqueta="Avisos y atributos">
          <Chip tono="aviso" icono={Clock}>
            Vence en 5 días
          </Chip>
          <Chip tono="marca" icono={BadgeCheck}>
            Obligatorio
          </Chip>
          <Chip tono="info" icono={CircleDashed}>
            En curso
          </Chip>
          <Chip tono="aviso" icono={TriangleAlert}>
            Por vencer
          </Chip>
        </Fila>
      </Seccion>
    </main>
  );
}

const CURSOS = [
  { titulo: 'Curso de ejemplo A', hechos: 2, total: 3, avance: 67, fecha: '30 nov 2026' },
  { titulo: 'Curso de ejemplo B', hechos: 0, total: 2, avance: 25, fecha: '15 dic 2026' },
];

const PERSONAS = [
  { id: 'a3f1', nombres: 'Ana', apellidoPaterno: 'López' },
  { id: 'b7c2', nombres: 'Jorge', apellidoPaterno: 'Pérez' },
  { id: 'c9d4', nombres: 'Lucía', apellidoPaterno: 'Martínez' },
  { id: 'd2e8', nombres: 'Ñeli', apellidoPaterno: 'Ávila' },
  { id: 'e5f6', nombres: 'Raúl', apellidoPaterno: 'Hernández' },
];

function Seccion({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <section className={styles.seccion} aria-labelledby={`seccion-${titulo}`}>
      <h2 id={`seccion-${titulo}`} className={styles.tituloSeccion}>
        {titulo}
      </h2>
      {children}
    </section>
  );
}

function Fila({ etiqueta, children }: { etiqueta: string; children: ReactNode }) {
  return (
    <div className={styles.fila}>
      <p className={styles.etiquetaFila}>{etiqueta}</p>
      <div className={styles.contenidoFila}>{children}</div>
    </div>
  );
}
