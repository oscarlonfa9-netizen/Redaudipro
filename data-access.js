// ══════════════════════════════════════════
// data-access.js — GET y PUT contra MySQL
// Mantiene exactamente el mismo contrato JSON
// ══════════════════════════════════════════

const { query, transaction } = require('./db');

// ── GET /api/data ─────────────────────────
async function getData() {
  const [prog] = await query('SELECT * FROM programa LIMIT 1');

  const pts = await query(`
    SELECT id, nombre, proceso, anio, objetivo, auditor, analista,
           DATE_FORMAT(fecha_inicio, '%Y-%m-%d') AS fechaInicio,
           DATE_FORMAT(fecha_fin,    '%Y-%m-%d') AS fechaFin
    FROM   papeles_trabajo
    ORDER  BY anio DESC, nombre ASC
  `);

  if (pts.length === 0) {
    return {
      empresa: prog?.empresa || '', programa: prog?.programa || '',
      auditor: prog?.auditor || '', analista: prog?.analista || '',
      papelesDeTrabajo: [],
    };
  }

  const ptIds = pts.map(p => p.id);
  const placeholders = ptIds.map(() => '?').join(',');

  const hallazgos = await query(`
    SELECT id, pt_id AS ptId, proceso, procedimiento, funcion,
           observaciones, hallazgo, riesgo, recomendacion, soporte,
           probabilidad, consecuencia
    FROM   hallazgos
    WHERE  pt_id IN (${placeholders})
    ORDER  BY pt_id, id ASC
  `, ptIds);

  const evidencias = hallazgos.length > 0
    ? await query(`
        SELECT hallazgo_id AS hallazgoId, pt_id AS ptId, nombre, url, tipo
        FROM   evidencias
        WHERE  pt_id IN (${placeholders})
        ORDER  BY hallazgo_id, id ASC
      `, ptIds)
    : [];

  // Agrupar hallazgos por PT
  const hallazgosByPt = {};
  ptIds.forEach(id => { hallazgosByPt[id] = []; });
  hallazgos.forEach(h => hallazgosByPt[h.ptId].push(h));

  // Agrupar evidencias por hallazgo
  const evByHallazgo = {};
  evidencias.forEach(e => {
    const key = `${e.ptId}_${e.hallazgoId}`;
    if (!evByHallazgo[key]) evByHallazgo[key] = [];
    evByHallazgo[key].push({ nombre: e.nombre, url: e.url, tipo: e.tipo });
  });

  return {
    empresa:  prog?.empresa  || '',
    programa: prog?.programa || '',
    auditor:  prog?.auditor  || '',
    analista: prog?.analista || '',
    papelesDeTrabajo: pts.map(pt => ({
      id: pt.id, nombre: pt.nombre, proceso: pt.proceso,
      anio: pt.anio, objetivo: pt.objetivo,
      auditor: pt.auditor, analista: pt.analista,
      fechaInicio: pt.fechaInicio || '',
      fechaFin:    pt.fechaFin    || '',
      hallazgos: hallazgosByPt[pt.id].map(h => ({
        id: h.id, proceso: h.proceso, procedimiento: h.procedimiento,
        funcion: h.funcion, observaciones: h.observaciones,
        hallazgo: h.hallazgo, riesgo: h.riesgo,
        recomendacion: h.recomendacion, soporte: h.soporte,
        probabilidad: h.probabilidad, consecuencia: h.consecuencia,
        evidencias: evByHallazgo[`${pt.id}_${h.id}`] || [],
      })),
    })),
  };
}

// ── PUT /api/data ─────────────────────────
async function putData(body) {
  const {
    empresa = '', programa = '', auditor = '', analista = '',
    papelesDeTrabajo = [],
  } = body;

  await transaction(async (conn) => {

    // 1. Actualizar metadatos
    await conn.execute(
      'UPDATE programa SET empresa=?, programa=?, auditor=?, analista=?',
      [empresa, programa, auditor, analista]
    );

    const incomingPtIds = papelesDeTrabajo.map(p => p.id);

    // 2. Borrar PTs eliminados (CASCADE borra hallazgos y evidencias)
    if (incomingPtIds.length > 0) {
      const ph = incomingPtIds.map(() => '?').join(',');
      await conn.execute(
        `DELETE FROM papeles_trabajo WHERE id NOT IN (${ph})`,
        incomingPtIds
      );
    } else {
      await conn.execute('DELETE FROM papeles_trabajo');
    }

    // 3. Upsert cada PT
    for (const pt of papelesDeTrabajo) {
      await conn.execute(`
        INSERT INTO papeles_trabajo
          (id, nombre, proceso, anio, objetivo, auditor, analista, fecha_inicio, fecha_fin)
        VALUES (?,?,?,?,?,?,?,?,?)
        ON DUPLICATE KEY UPDATE
          nombre=VALUES(nombre), proceso=VALUES(proceso), anio=VALUES(anio),
          objetivo=VALUES(objetivo), auditor=VALUES(auditor), analista=VALUES(analista),
          fecha_inicio=VALUES(fecha_inicio), fecha_fin=VALUES(fecha_fin)
      `, [
        pt.id, pt.nombre||'', pt.proceso||'',
        pt.anio || new Date().getFullYear(),
        pt.objetivo||'', pt.auditor||'', pt.analista||'',
        pt.fechaInicio || null,
        pt.fechaFin    || null,
      ]);

      const hallazgos = pt.hallazgos || [];
      const incomingHIds = hallazgos.map(h => Number(h.id));

      // 4. Borrar hallazgos eliminados
      if (incomingHIds.length > 0) {
        const ph = incomingHIds.map(() => '?').join(',');
        await conn.execute(
          `DELETE FROM hallazgos WHERE pt_id=? AND id NOT IN (${ph})`,
          [pt.id, ...incomingHIds]
        );
      } else {
        await conn.execute('DELETE FROM hallazgos WHERE pt_id=?', [pt.id]);
      }

      // 5. Upsert cada hallazgo
      for (const h of hallazgos) {
        await conn.execute(`
          INSERT INTO hallazgos
            (id, pt_id, proceso, procedimiento, funcion, observaciones,
             hallazgo, riesgo, recomendacion, soporte, probabilidad, consecuencia)
          VALUES (?,?,?,?,?,?,?,?,?,?,?,?)
          ON DUPLICATE KEY UPDATE
            proceso=VALUES(proceso), procedimiento=VALUES(procedimiento),
            funcion=VALUES(funcion), observaciones=VALUES(observaciones),
            hallazgo=VALUES(hallazgo), riesgo=VALUES(riesgo),
            recomendacion=VALUES(recomendacion), soporte=VALUES(soporte),
            probabilidad=VALUES(probabilidad), consecuencia=VALUES(consecuencia)
        `, [
          Number(h.id), pt.id,
          h.proceso||'', h.procedimiento||'', h.funcion||'',
          h.observaciones||'', h.hallazgo||'', h.riesgo||'',
          h.recomendacion||'', h.soporte||'',
          h.probabilidad||'', h.consecuencia||'',
        ]);

        // 6. Sincronizar evidencias (delete + re-insert)
        await conn.execute(
          'DELETE FROM evidencias WHERE hallazgo_id=? AND pt_id=?',
          [Number(h.id), pt.id]
        );
        for (const e of (h.evidencias || [])) {
          await conn.execute(
            'INSERT INTO evidencias (hallazgo_id, pt_id, nombre, url, tipo) VALUES (?,?,?,?,?)',
            [Number(h.id), pt.id, e.nombre||'', e.url||'', e.tipo||'']
          );
        }
      }
    }
  });
}

module.exports = { getData, putData };
