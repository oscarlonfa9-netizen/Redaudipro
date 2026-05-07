-- ══════════════════════════════════════════
-- AuditPro — Schema MySQL (corregido)
-- ══════════════════════════════════════════

USE auditpro;

CREATE TABLE IF NOT EXISTS programa (
  id        INT AUTO_INCREMENT PRIMARY KEY,
  empresa   VARCHAR(200) NOT NULL DEFAULT '',
  programa  VARCHAR(200) NOT NULL DEFAULT '',
  auditor   VARCHAR(200) NOT NULL DEFAULT '',
  analista  VARCHAR(200) NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS papeles_trabajo (
  id           VARCHAR(60)  PRIMARY KEY,
  nombre       VARCHAR(120) NOT NULL,
  proceso      VARCHAR(120) NOT NULL,
  anio         INT          NOT NULL DEFAULT 2025,
  objetivo     TEXT,
  auditor      VARCHAR(120) NOT NULL DEFAULT '',
  analista     VARCHAR(120) NOT NULL DEFAULT '',
  fecha_inicio DATE         DEFAULT NULL,
  fecha_fin    DATE         DEFAULT NULL,
  creado_en    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS hallazgos (
  id             INT          NOT NULL,
  pt_id          VARCHAR(60)  NOT NULL,
  proceso        VARCHAR(200) NOT NULL DEFAULT '',
  procedimiento  VARCHAR(200) NOT NULL DEFAULT '',
  funcion        VARCHAR(200) NOT NULL DEFAULT '',
  observaciones  TEXT,
  hallazgo       TEXT,
  riesgo         VARCHAR(200) NOT NULL DEFAULT '',
  recomendacion  TEXT,
  soporte        VARCHAR(200) NOT NULL DEFAULT '',
  probabilidad   VARCHAR(30)  NOT NULL DEFAULT '',
  consecuencia   VARCHAR(30)  NOT NULL DEFAULT '',
  creado_en      DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id, pt_id),
  FOREIGN KEY (pt_id) REFERENCES papeles_trabajo(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS evidencias (
  id           INT AUTO_INCREMENT PRIMARY KEY,
  hallazgo_id  INT          NOT NULL,
  pt_id        VARCHAR(60)  NOT NULL,
  nombre       VARCHAR(255) NOT NULL DEFAULT '',
  url          VARCHAR(500) NOT NULL DEFAULT '',
  tipo         VARCHAR(120) NOT NULL DEFAULT '',
  subido_en    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (hallazgo_id, pt_id) REFERENCES hallazgos(id, pt_id) ON DELETE CASCADE
);

INSERT INTO programa (empresa, programa, auditor, analista)
SELECT 'REDASSIST SAS', 'AUDITORIA OPERATIVA', 'EINSTEIN MARIN BERMUDEZ', 'JULIAN LONDOÑO FAJARDO'
WHERE NOT EXISTS (SELECT 1 FROM programa);
