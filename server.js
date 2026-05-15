// ══════════════════════════════════════════
// AuditPro — Servidor Node.js + PostgreSQL
// Uso: node server.js
// ══════════════════════════════════════════

const http   = require('http');
const fs     = require('fs');
const path   = require('path');
const multer = require('multer');

const { getData, putData } = require('./data-access');
const { generarInforme }  = require('./informe');

const PORT        = 3000;
const UPLOADS_DIR = path.join(__dirname, 'uploads');
const ROOT_DIR    = __dirname;

// ── Crear carpeta uploads si no existe ──
if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  console.log('  📁 Carpeta /uploads creada automáticamente');
}

// ── Tipos permitidos para evidencias ──
const ALLOWED_MIMES = new Set([
  'application/pdf',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
]);
const ALLOWED_EXTS  = new Set(['.pdf', '.xls', '.xlsx', '.doc', '.docx']);
const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5 MB

// ── Multer ──
const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOADS_DIR),
  filename: (_req, file, cb) => {
    const ts   = Date.now();
    const ext  = path.extname(file.originalname).toLowerCase();
    const base = file.originalname
      .replace(ext, '')
      .replace(/[^a-zA-Z0-9_\-]/g, '_')
      .substring(0, 60);
    cb(null, `${ts}_${base}${ext}`);
  },
});

const fileFilter = (_req, file, cb) => {
  const ext = path.extname(file.originalname).toLowerCase();
  if (!ALLOWED_EXTS.has(ext) && !ALLOWED_MIMES.has(file.mimetype))
    return cb(new Error(`Tipo no permitido: ${file.originalname}`));
  cb(null, true);
};

const upload = multer({
  storage,
  fileFilter,
  limits: { fileSize: MAX_FILE_SIZE },
}).array('files', 20);

function runMulter(req, res) {
  return new Promise((resolve, reject) => {
    upload(req, res, err => {
      if (err instanceof multer.MulterError)
        return reject(new Error(err.code === 'LIMIT_FILE_SIZE' ? 'Archivo excede 5 MB' : err.message));
      if (err) return reject(err);
      resolve();
    });
  });
}

// ── Mime types estáticos ──
const STATIC_MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js':   'application/javascript',
  '.json': 'application/json',
  '.css':  'text/css',
  '.png':  'image/png',
  '.ico':  'image/x-icon',
  '.pdf':  'application/pdf',
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  '.xls':  'application/vnd.ms-excel',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.doc':  'application/msword',
};

const CORS_HEADERS = {
  'Access-Control-Allow-Origin':  '*',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

function jsonRes(res, status, data) {
  res.writeHead(status, { 'Content-Type': 'application/json', ...CORS_HEADERS });
  res.end(JSON.stringify(data));
}
function errRes(res, status, msg) { jsonRes(res, status, { error: msg }); }

function readBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', chunk => body += chunk);
    req.on('end', () => {
      try { resolve(body ? JSON.parse(body) : {}); } catch (e) { reject(e); }
    });
    req.on('error', reject);
  });
}

// ══════════════════════════════════════════
// SERVIDOR
// ══════════════════════════════════════════
const server = http.createServer(async (req, res) => {
  const url    = new URL(req.url, `http://localhost:${PORT}`);
  const method = req.method.toUpperCase();

  // CORS preflight
  if (method === 'OPTIONS') {
    res.writeHead(204, CORS_HEADERS);
    return res.end();
  }

  // ── GET /api/data — lee desde PostgreSQL ──
  if (url.pathname === '/api/data' && method === 'GET') {
    try {
      const data = await getData();
      return jsonRes(res, 200, data);
    } catch (e) {
      console.error('  ❌ GET /api/data:', e.message);
      return errRes(res, 500, 'Error leyendo base de datos: ' + e.message);
    }
  }

  // ── PUT /api/data — sincroniza en PostgreSQL ──
  if (url.pathname === '/api/data' && method === 'PUT') {
    try {
      const body = await readBody(req);
      await putData(body);
      return jsonRes(res, 200, { ok: true });
    } catch (e) {
      console.error('  ❌ PUT /api/data:', e.message);
      return errRes(res, 500, 'Error guardando en base de datos: ' + e.message);
    }
  }

  // ── GET /api/informe/:ptId — genera y descarga el informe .docx ──
  if (method === 'GET' && url.pathname.startsWith('/api/informe/')) {
    const ptId = decodeURIComponent(url.pathname.replace('/api/informe/', ''));
    try {
      const data = await getData();
      const pt   = data.papelesDeTrabajo.find(p => p.id === ptId);
      if (!pt) return errRes(res, 404, 'Papel de trabajo no encontrado: ' + ptId);

      const buffer   = await generarInforme(pt, data);
      const filename = `Informe_${pt.nombre}_${pt.proceso}.docx`
        .replace(/[^a-zA-Z0-9_\-\.]/g, '_');

      res.writeHead(200, {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        'Content-Disposition': `attachment; filename="${filename}"`,
        'Content-Length': buffer.length,
        ...CORS_HEADERS,
      });
      return res.end(buffer);
    } catch (e) {
      console.error('  ❌ GET /api/informe:', e.message);
      return errRes(res, 500, 'Error generando informe: ' + e.message);
    }
  }

  // ── POST /api/upload — sube evidencias (sin cambios) ──
  if (url.pathname === '/api/upload' && method === 'POST') {
    try {
      await runMulter(req, res);
      if (!req.files || req.files.length === 0)
        return errRes(res, 400, 'No se recibieron archivos');

      const evidencias = req.files.map(f => ({
        nombre: f.originalname,
        url:    '/uploads/' + f.filename,
        tipo:   f.mimetype,
      }));

      console.log(`  📎 ${evidencias.length} archivo(s) subido(s):`,
        evidencias.map(e => e.nombre).join(', '));

      return jsonRes(res, 200, { ok: true, evidencias });
    } catch (e) {
      console.error('  ❌ POST /api/upload:', e.message);
      return errRes(res, 400, e.message);
    }
  }

  // ── GET /uploads/* — servir evidencias ──
  if (method === 'GET' && url.pathname.startsWith('/uploads/')) {
    const filename = path.basename(url.pathname);
    const filePath = path.join(UPLOADS_DIR, filename);
    if (!filePath.startsWith(UPLOADS_DIR)) return errRes(res, 403, 'Acceso denegado');
    if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
      const ext  = path.extname(filePath).toLowerCase();
      const mime = STATIC_MIME[ext] || 'application/octet-stream';
      res.writeHead(200, { 'Content-Type': mime, 'Content-Disposition': `inline; filename="${filename}"`, ...CORS_HEADERS });
      return res.end(fs.readFileSync(filePath));
    }
    return errRes(res, 404, 'Archivo no encontrado');
  }

  // ── GET archivos estáticos ──
  if (method === 'GET') {
    let filePath = url.pathname === '/' ? '/index.html' : url.pathname;
    filePath = path.join(ROOT_DIR, filePath);
    if (!filePath.startsWith(ROOT_DIR)) return errRes(res, 403, 'Acceso denegado');
    if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
      const ext  = path.extname(filePath).toLowerCase();
      const mime = STATIC_MIME[ext] || 'application/octet-stream';
      res.writeHead(200, { 'Content-Type': mime });
      return res.end(fs.readFileSync(filePath));
    }
    return errRes(res, 404, 'No encontrado: ' + url.pathname);
  }

  return errRes(res, 405, 'Método no permitido');
});

server.listen(PORT, () => {
  console.log('');
  console.log('  ✅ AuditPro en http://localhost:' + PORT);
  console.log('  📁 uploads/ : ' + UPLOADS_DIR);
  console.log('  🛑 Para detener: Ctrl + C');
  console.log('');
});
