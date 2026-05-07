// ══════════════════════════════════════════
// migrate.js — Migra data.json a MySQL
// Uso: node migrate.js
// ══════════════════════════════════════════

const fs   = require('fs');
const path = require('path');
const { putData, getData } = require('./data-access');

const DATA_FILE = path.join(__dirname, 'data.json');

async function migrate() {
  console.log('\n  🔄 Migrando data.json → MySQL\n');

  if (!fs.existsSync(DATA_FILE)) {
    console.error('  ❌ No se encontró data.json en:', DATA_FILE);
    process.exit(1);
  }

  let data;
  try {
    data = JSON.parse(fs.readFileSync(DATA_FILE, 'utf-8'));
  } catch (e) {
    console.error('  ❌ Error leyendo data.json:', e.message);
    process.exit(1);
  }

  const ptCount = data.papelesDeTrabajo?.length || 0;
  const hCount  = data.papelesDeTrabajo?.reduce((a, pt) => a + (pt.hallazgos?.length || 0), 0) || 0;
  console.log(`  📋 ${ptCount} papel(es) de trabajo, ${hCount} hallazgo(s)\n`);

  // Asegurar campo anio
  const currentYear = new Date().getFullYear();
  data.papelesDeTrabajo = (data.papelesDeTrabajo || []).map(pt => ({
    ...pt,
    anio: pt.anio ?? currentYear,
    hallazgos: (pt.hallazgos || []).map(h => ({ ...h, evidencias: h.evidencias || [] })),
  }));

  try {
    await putData(data);
    console.log('  ✅ Datos insertados en MySQL');
  } catch (e) {
    console.error('  ❌ Error insertando:', e.message);
    process.exit(1);
  }

  try {
    const v = await getData();
    const ptM = v.papelesDeTrabajo.length;
    const hM  = v.papelesDeTrabajo.reduce((a, p) => a + p.hallazgos.length, 0);
    console.log(`  🔍 Verificación: ${ptM} PT(s), ${hM} hallazgo(s)`);
    if (ptM !== ptCount || hM !== hCount)
      console.warn('  ⚠️  Los conteos no coinciden — revisar manualmente');
    else
      console.log('  ✅ Verificación exitosa');
  } catch (e) {
    console.warn('  ⚠️  No se pudo verificar:', e.message);
  }

  const backup = DATA_FILE.replace('.json', `.backup-${Date.now()}.json`);
  fs.renameSync(DATA_FILE, backup);
  console.log(`\n  📦 data.json renombrado a: ${path.basename(backup)}`);
  console.log('  🎉 Migración completada\n');
  process.exit(0);
}

migrate().catch(e => {
  console.error('  ❌ Error fatal:', e.message);
  process.exit(1);
});
