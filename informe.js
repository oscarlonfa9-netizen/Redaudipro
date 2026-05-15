// ══════════════════════════════════════════
// informe.js — Generador de informe .docx
// Formato fiel a la plantilla oficial REDASSIST SAS
// Fuente: Calibri Light · Sin colores · Sin tablas en hallazgos
// ══════════════════════════════════════════

'use strict';

const {
  Document, Packer, Paragraph, TextRun,
  AlignmentType, LevelFormat, UnderlineType,
  Header, Footer, PageNumber,
} = require('docx');

// ── Mapas de riesgo ──────────────────────
const PROB_MAP = { CONSTANTE:5, MODERADO:4, OCASIONAL:3, POSIBLE:2, IMPROBABLE:1 };
const CONS_MAP = { CATASTROFICO:16, MAYOR:8, CRITICO:4, MENOR:2, INSIGNIFICANTE:1 };

function nivelRiesgo(prob, cons) {
  const v = (PROB_MAP[prob] || 0) * (CONS_MAP[cons] || 0);
  if (v >= 32) return 'Extremo';
  if (v >= 16) return 'Alto';
  if (v >= 5)  return 'Tolerable';
  return 'Aceptable';
}

// ── Constantes de formato ────────────────
const FONT = 'Calibri Light';
const SZ   = 22;   // 11 pt en half-points
const JUST = AlignmentType.BOTH;

// ── TextRun base ─────────────────────────
function t(text, bold = false) {
  return new TextRun({
    text: String(text || ''),
    font: FONT,
    size: SZ,
    bold,
  });
}

// ── Párrafo normal justificado ───────────
function p(runs, opts = {}) {
  return new Paragraph({
    children: Array.isArray(runs) ? runs : [runs],
    alignment: opts.align || JUST,
    spacing: {
      before: opts.before !== undefined ? opts.before : 0,
      after:  opts.after  !== undefined ? opts.after  : 160,
      line:   240,
    },
    indent: opts.indent ? { left: opts.indent } : undefined,
  });
}

// ── Párrafo vacío (separador) ─────────────
function blank(after = 120) {
  return p([t('')], { before: 0, after });
}

// ── Encabezado de sección (negrita) ──────
function sectionTitle(text) {
  return p([t(text, true)], { before: 80, after: 120 });
}

// ── Ítem de lista numerada (Alcance / Antecedentes) ──
function listItem(children, numRef, level = 0) {
  return new Paragraph({
    children: Array.isArray(children) ? children : [children],
    numbering: { reference: numRef, level },
    alignment: JUST,
    spacing: { before: 0, after: 0, line: 240 },
    indent: { left: 709, hanging: 709 },
  });
}

// ── Párrafo de sub-ítem con sangría (Observaciones, Hallazgo, etc.) ──
// label en negrita + texto normal en el mismo párrafo
function subItem(label, text) {
  return new Paragraph({
    children: [t(label + ': ', true), t(text)],
    alignment: JUST,
    spacing: { before: 0, after: 0, line: 240 },
    indent: { left: 709 },
  });
}

// ══════════════════════════════════════════
// Función principal
// ══════════════════════════════════════════
async function generarInforme(pt, programa) {
  const fecha = new Date().toLocaleDateString('es-CO', {
    day: 'numeric', month: 'long', year: 'numeric',
  });

  const empresa  = programa.empresa  || 'REDASSIST SAS';
  const auditor  = programa.auditor  || pt.auditor  || '';
  const analista = programa.analista || pt.analista || '';

  // ── 1. Portada ────────────────────────
  const portada = [
    blank(240),
    p([t('AUDITORIA INTERNA', true)],           { align: AlignmentType.CENTER, after: 80 }),
    p([t(`INFORME AUDITORIA ${(pt.proceso || '').toUpperCase()}`, true)],
      { align: AlignmentType.CENTER, after: 280 }),
    p([t(`${fecha}.`)],                         { align: AlignmentType.LEFT,   after: 160 }),
    blank(40),
    p([t('Señores:')],                          { after: 60 }),
    p([t(`${empresa}.`, true)],                 { after: 280 }),
  ];

  // ── 2. Objetivo ───────────────────────
  const objetivo = [
    sectionTitle('Objetivo:'),
    p([t(pt.objetivo || '')], { after: 240 }),
  ];

  // ── 3. Alcance ────────────────────────
  const procedimientos = [...new Set(
    (pt.hallazgos || []).map(h => h.procedimiento).filter(Boolean)
  )];

  const periodoTexto = (pt.fechaInicio && pt.fechaFin)
    ? `En el período comprendido entre ${pt.fechaInicio} y ${pt.fechaFin}, esta Auditoría efectuó revisión de los siguientes temas:`
    : 'En el desarrollo de esta Auditoría se efectuó revisión de los siguientes temas:';

  const alcance = [
    sectionTitle('Alcance:'),
    p([t(periodoTexto)], { after: 80 }),
    ...procedimientos.map(proc => listItem(t(proc), 'alcance-list')),
    blank(240),
  ];

  // ── 4. Criterios de auditoría ─────────
  const criterios = [
    sectionTitle('Criterios de auditoria:'),
    p([t(
      'Se aplicó una auditoría para revisar de manera estructurada los procesos del área evaluada, ' +
      'utilizando métodos y técnicas de auditoría como la indagación, observación de procesos, ' +
      'inspección de documentos y muestreo.'
    )], { after: 240 }),
  ];

  // ── 5. Equipo auditor ─────────────────
  const equipo = [
    sectionTitle('Equipo auditor:'),
    p([t(`Auditor líder: ${auditor}.`)],   { after: 40 }),
    p([t(`Analista organización y métodos: ${analista}.`)], { after: 120 }),
    p([t(
      'El área auditada nos suministró la información solicitada para la correcta ejecución del ' +
      'Programa de Auditoría Interna, dicha información comprende: archivos físicos y archivos magnéticos.'
    )], { after: 240 }),
  ];

  // ── 6. Antecedentes / Hallazgos ───────
  const antecedentes = [
    sectionTitle('Antecedentes:'),
  ];

  (pt.hallazgos || []).forEach((h) => {
    const nivel = nivelRiesgo(h.probabilidad, h.consecuencia);

    // Nombre del procedimiento como ítem numerado
    antecedentes.push(
      listItem(t(h.procedimiento || ''), 'hallazgos-list')
    );

    // Sub-ítems con etiqueta en negrita + contenido
    if (h.observaciones) {
      antecedentes.push(subItem('Observaciones', h.observaciones));
    }
    antecedentes.push(subItem('Hallazgos', h.hallazgo || ''));

    const riesgoLabel = h.riesgo
      ? `${h.riesgo}`
      : '';
    antecedentes.push(subItem('Riesgo', riesgoLabel));

    if (h.recomendacion) {
      antecedentes.push(subItem('Recomendaciones', h.recomendacion));
    }

    // Probabilidad · Consecuencia · Nivel
    antecedentes.push(
      subItem('Probabilidad / Consecuencia', `${h.probabilidad} / ${h.consecuencia}`)
    );
    antecedentes.push(subItem('Nivel de riesgo', nivel));

    antecedentes.push(blank(160));
  });

  // ── 7. Plan de acción ─────────────────
  const planAccion = [
    sectionTitle('Plan de Acción Acordado:'),
    p([t(
      'Se realiza una reunión de cierre de auditoría con el líder de área, quien se encontró de ' +
      'acuerdo con los hallazgos, riesgos y recomendaciones del presente informe, los planes de ' +
      'acción serán socializados en el comité de auditoría para su posterior creación y aplicación.'
    )], { after: 240 }),
  ];

  // ── 8. Opinión del auditor ────────────
  const tieneRiesgoAlto = (pt.hallazgos || []).some(h =>
    ['Extremo', 'Alto'].includes(nivelRiesgo(h.probabilidad, h.consecuencia))
  );

  const opinionTexto = tieneRiesgoAlto
    ? 'Los hallazgos del presente informe incluyen riesgos de nivel Alto o Extremo que requieren ' +
      'atención prioritaria. Es importante que la administración implemente las recomendaciones ' +
      'señaladas, las cuales buscan minimizar el riesgo identificado y fortalecer el sistema de ' +
      'control interno, garantizando el cumplimiento de la normativa legal y el logro de los ' +
      'objetivos propuestos en términos de eficiencia y efectividad organizacional.'
    : 'Los hallazgos del presente informe no generan riesgo material para la compañía, es ' +
      'importante que la administración tenga en cuenta mis recomendaciones, las cuales buscan ' +
      'minimizar el riesgo identificado y fortalecer el sistema de control interno de la Compañía, ' +
      'para garantizar el cumplimiento de la normativa legal que afecte a la entidad, y que la ' +
      'administración logre los objetivos propuestos en términos de eficiencia y efectividad ' +
      'organizacional.';

  const opinion = [
    sectionTitle('Opinión del Auditor:'),
    p([t(opinionTexto)], { after: 480 }),
    p([t('Atentamente:')],                          { after: 280 }),
    p([t(auditor.toUpperCase(), true)],             { after: 40 }),
    p([t('Auditor Interno.')],                      { after: 0 }),
  ];

  // ── Documento ─────────────────────────
  const doc = new Document({
    numbering: {
      config: [
        {
          reference: 'alcance-list',
          levels: [{
            level:     0,
            format:    LevelFormat.DECIMAL,
            text:      '%1.',
            alignment: AlignmentType.LEFT,
            style: {
              run:       { font: FONT, size: SZ },
              paragraph: { indent: { left: 709, hanging: 709 } },
            },
          }],
        },
        {
          reference: 'hallazgos-list',
          levels: [{
            level:     0,
            format:    LevelFormat.DECIMAL,
            text:      '%1.',
            alignment: AlignmentType.LEFT,
            style: {
              run:       { font: FONT, size: SZ },
              paragraph: { indent: { left: 709, hanging: 709 } },
            },
          }],
        },
      ],
    },
    styles: {
      default: {
        document: { run: { font: FONT, size: SZ } },
      },
    },
    sections: [{
      properties: {
        page: {
          size:   { width: 12240, height: 15840 },
          margin: { top: 1440, right: 1440, bottom: 1440, left: 1800 },
        },
      },
      headers: {
        default: new Header({
          children: [
            new Paragraph({
              children: [
                new TextRun({ text: `${empresa} — Auditoría Interna`, font: FONT, size: 18 }),
              ],
              alignment: AlignmentType.RIGHT,
              spacing: { after: 0 },
            }),
          ],
        }),
      },
      footers: {
        default: new Footer({
          children: [
            new Paragraph({
              children: [
                new TextRun({ text: `${pt.nombre} — ${pt.proceso}    Página `, font: FONT, size: 18 }),
                new TextRun({ children: [PageNumber.CURRENT], font: FONT, size: 18 }),
                new TextRun({ text: ' de ', font: FONT, size: 18 }),
                new TextRun({ children: [PageNumber.TOTAL_PAGES], font: FONT, size: 18 }),
              ],
              alignment: AlignmentType.CENTER,
              spacing: { before: 80 },
            }),
          ],
        }),
      },
      children: [
        ...portada,
        ...objetivo,
        ...alcance,
        ...criterios,
        ...equipo,
        ...antecedentes,
        ...planAccion,
        ...opinion,
      ],
    }],
  });

  return Packer.toBuffer(doc);
}

module.exports = { generarInforme };
