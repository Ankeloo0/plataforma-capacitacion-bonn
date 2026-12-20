import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import type { DataSource } from 'typeorm';
import type { UsuarioSesion } from '../../common/interfaces/usuario-sesion.interface.js';
import { ASIGNADOS, type Cobertura, destinoLlegaDesde, personasComoJson, valoresDeCobertura } from '../asignaciones/personas.sql.js';

export interface CursoConsultable {
  id: string;
  titulo: string;
}

export interface Fragmento {
  curso: string;
  tema: string;
  material: string;
  texto: string;
}

//la misma expresion de ix_materiales_busqueda: si cambia una letra, postgres deja de usar el indice
const TEXTO_MATERIAL = `to_tsvector('spanish', titulo || ' ' || coalesce(descripcion, '') || ' ' || coalesce(contenido, '') || ' ' || coalesce(texto_extraido, ''))`;

const TEXTO_TEMA = `to_tsvector('spanish', c.titulo || ' ' || coalesce(c.descripcion, '') || ' ' || t.titulo || ' ' || coalesce(t.descripcion, ''))`;

//los pasajes que mas coinciden, no el documento completo
const PASAJES = 'StartSel="", StopSel="", MaxFragments=3, MaxWords=120, MinWords=40, FragmentDelimiter=" … "';

@Injectable()
export class ContenidoRepository {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  //los que recibe; con cobertura (administrador e instructor), tambien los que creo y los que llegan a sus sucursales
  cursosDe(actor: UsuarioSesion, cobertura: Cobertura | null): Promise<CursoConsultable[]> {
    const persona = personasComoJson([actor.persona]);
    if (!cobertura) {
      return this.dataSource.query(
        `WITH ${ASIGNADOS}
         SELECT c.id, c.titulo FROM asignados v JOIN cursos c ON c.id = v.curso_id ORDER BY c.titulo`,
        [persona],
      );
    }
    return this.dataSource.query(
      `WITH ${ASIGNADOS}
       SELECT c.id, c.titulo FROM cursos c
       WHERE c.creado_por = $2
          OR c.id IN (SELECT curso_id FROM asignados)
          OR EXISTS (SELECT 1 FROM cursos_destinos d WHERE d.curso_id = c.id AND ${destinoLlegaDesde(3)})
       ORDER BY c.titulo`,
      [persona, actor.id, ...valoresDeCobertura(cobertura)],
    );
  }

  async instruccionesDeMarca(sabMarcaId: number): Promise<string | null> {
    const [marca] = await this.dataSource.query(`SELECT instrucciones_asistente AS instrucciones FROM marcas WHERE sab_marca_id = $1`, [
      sabMarcaId,
    ]);
    return marca?.instrucciones ?? null;
  }

  //basta con que coincida una palabra; entre mas coincidan, mas arriba queda. lo oculto no se busca
  buscar(pregunta: string, cursoIds: string[], limite: number): Promise<Fragmento[]> {
    if (cursoIds.length === 0) return Promise.resolve([]);
    return this.dataSource.query(
      `WITH consulta AS (SELECT replace(plainto_tsquery('spanish', $1)::text, '&', '|')::tsquery AS q),
       --materialized: primero el indice y despues los puntos, que obligan a leer cada texto completo
       encontrados AS MATERIALIZED (
         SELECT id, tema_id FROM materiales WHERE ${TEXTO_MATERIAL} @@ (SELECT q FROM consulta)
       ),
       coincidencias AS (
         SELECT id, ts_rank(${TEXTO_MATERIAL}, q, 1) AS puntos FROM materiales, consulta
         WHERE id IN (SELECT n.id FROM encontrados n JOIN temas t ON t.id = n.tema_id WHERE t.curso_id = ANY($2))
         UNION ALL
         SELECT m.id, ts_rank(${TEXTO_TEMA}, q, 1) FROM consulta, temas t
         JOIN cursos c ON c.id = t.curso_id JOIN materiales m ON m.tema_id = t.id
         WHERE c.id = ANY($2) AND ${TEXTO_TEMA} @@ q
       ),
       mejores AS (
         SELECT m.id, c.titulo AS curso, t.titulo AS tema, m.titulo AS material, sum(x.puntos) AS puntos
         FROM coincidencias x JOIN materiales m ON m.id = x.id AND m.activo
         JOIN temas t ON t.id = m.tema_id AND t.activo JOIN cursos c ON c.id = t.curso_id
         WHERE c.id = ANY($2)
         GROUP BY m.id, c.titulo, t.titulo
         ORDER BY puntos DESC, m.id LIMIT $3
       )
       SELECT b.curso, b.tema, b.material,
              ts_headline('spanish',
                concat_ws(' ', m.descripcion, regexp_replace(m.contenido, '<[^>]+>', ' ', 'g'), m.texto_extraido), q, '${PASAJES}') AS texto
       FROM mejores b JOIN materiales m ON m.id = b.id CROSS JOIN consulta
       ORDER BY b.puntos DESC, b.id`,
      [pregunta, cursoIds, limite],
    );
  }
}
