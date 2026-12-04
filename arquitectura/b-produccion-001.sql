-- Piloto, después de b1-01-identidad.sql. El adaptador de aplicación sigue siendo JSON.
BEGIN;
CREATE EXTENSION IF NOT EXISTS btree_gist;
CREATE SCHEMA b_produccion;
SET LOCAL search_path TO b_produccion, public;

CREATE TABLE componente (id text PRIMARY KEY);
CREATE TABLE maquina (id text PRIMARY KEY);
CREATE TABLE material (id text PRIMARY KEY);
CREATE TABLE pedido_aceptado (
  id text PRIMARY KEY,
  empresa_id text NOT NULL REFERENCES b1_identidad.empresa,
  referencia text NOT NULL,
  aceptado_en date NOT NULL,
  UNIQUE (id, empresa_id)
);
CREATE TABLE pedido_item (
  id text PRIMARY KEY,
  pedido_id text NOT NULL REFERENCES pedido_aceptado,
  componente_id text NOT NULL REFERENCES componente,
  cantidad integer NOT NULL CHECK (cantidad > 0),
  UNIQUE (id, pedido_id, componente_id)
);
CREATE TABLE orden (
  id text PRIMARY KEY,
  numero bigint GENERATED ALWAYS AS IDENTITY UNIQUE,
  pedido_id text NOT NULL,
  item_id text NOT NULL,
  empresa_id text NOT NULL,
  componente_id text NOT NULL,
  cantidad integer NOT NULL CHECK (cantidad > 0),
  fecha_requerida date NOT NULL,
  prioridad text NOT NULL CHECK (prioridad IN ('normal', 'alta')),
  estado text NOT NULL CHECK (estado IN ('pendiente', 'programada', 'en_produccion', 'pendiente_calidad', 'entregada')),
  version integer NOT NULL DEFAULT 1 CHECK (version > 0),
  creada_por text NOT NULL REFERENCES b1_identidad.cuenta,
  creada_en timestamptz NOT NULL DEFAULT now(),
  actualizada_por text NOT NULL REFERENCES b1_identidad.cuenta,
  actualizada_en timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (pedido_id, empresa_id) REFERENCES pedido_aceptado (id, empresa_id),
  FOREIGN KEY (item_id, pedido_id, componente_id) REFERENCES pedido_item (id, pedido_id, componente_id),
  UNIQUE (id, componente_id)
);
CREATE INDEX orden_item ON orden (item_id);
CREATE INDEX orden_empresa_fecha ON orden (empresa_id, fecha_requerida, id);

CREATE TABLE operacion (
  id text PRIMARY KEY,
  orden_id text NOT NULL REFERENCES orden,
  secuencia integer NOT NULL CHECK (secuencia > 0),
  proceso_codigo text NOT NULL,
  maquina_id text NOT NULL REFERENCES maquina,
  operario_id text NOT NULL REFERENCES b1_identidad.cuenta,
  ventana tstzrange NOT NULL CHECK (NOT isempty(ventana) AND lower_inc(ventana) AND NOT upper_inc(ventana)
    AND NOT lower_inf(ventana) AND NOT upper_inf(ventana)),
  activa boolean NOT NULL DEFAULT true,
  UNIQUE (orden_id, secuencia) DEFERRABLE,
  UNIQUE (id, orden_id),
  EXCLUDE USING gist (maquina_id WITH =, ventana WITH &&) WHERE (activa) DEFERRABLE,
  EXCLUDE USING gist (operario_id WITH =, ventana WITH &&) WHERE (activa) DEFERRABLE
);
CREATE TABLE programacion_auditoria (
  orden_id text NOT NULL REFERENCES orden,
  version integer NOT NULL,
  actor_id text NOT NULL REFERENCES b1_identidad.cuenta,
  registrada_en timestamptz NOT NULL DEFAULT now(),
  plan jsonb NOT NULL,
  PRIMARY KEY (orden_id, version)
);
CREATE TABLE evento_operacion (
  id text PRIMARY KEY,
  operacion_id text NOT NULL REFERENCES operacion,
  secuencia integer NOT NULL CHECK (secuencia > 0),
  tipo text NOT NULL CHECK (tipo IN ('inicio', 'pausa', 'reanudacion', 'finalizacion')),
  actor_id text NOT NULL REFERENCES b1_identidad.cuenta,
  ocurrido_en timestamptz NOT NULL DEFAULT now(),
  UNIQUE (operacion_id, secuencia)
);
CREATE TABLE avance (
  id text PRIMARY KEY,
  operacion_id text NOT NULL REFERENCES operacion,
  cantidad_original integer NOT NULL CHECK (cantidad_original > 0),
  cantidad_efectiva integer NOT NULL CHECK (cantidad_efectiva >= 0),
  minutos_original integer CHECK (minutos_original > 0),
  minutos_efectivos integer CHECK (minutos_efectivos >= 0),
  actor_id text NOT NULL REFERENCES b1_identidad.cuenta,
  fecha timestamptz NOT NULL,
  version integer NOT NULL DEFAULT 1 CHECK (version > 0)
);
CREATE INDEX avance_operacion ON avance (operacion_id);
CREATE TABLE ajuste_avance (
  id text PRIMARY KEY,
  avance_id text NOT NULL REFERENCES avance,
  version integer NOT NULL,
  motivo text NOT NULL CHECK (btrim(motivo) <> ''),
  anterior jsonb NOT NULL,
  aplicado jsonb NOT NULL,
  actor_id text NOT NULL REFERENCES b1_identidad.cuenta,
  creado_en timestamptz NOT NULL DEFAULT now(),
  UNIQUE (avance_id, version)
);
CREATE TABLE consumo (
  id text PRIMARY KEY,
  orden_id text NOT NULL REFERENCES orden,
  material_id text NOT NULL REFERENCES material,
  unidad text NOT NULL CHECK (unidad IN ('kg', 'm', 'unidad')),
  cantidad_original numeric(18,3) NOT NULL CHECK (cantidad_original > 0),
  cantidad_efectiva numeric(18,3) NOT NULL CHECK (cantidad_efectiva >= 0),
  fecha date NOT NULL,
  actor_id text NOT NULL REFERENCES b1_identidad.cuenta,
  version integer NOT NULL DEFAULT 1 CHECK (version > 0)
);
CREATE INDEX consumo_orden_unidad ON consumo (orden_id, material_id, unidad);
CREATE TABLE ajuste_consumo (
  id text PRIMARY KEY,
  consumo_id text NOT NULL REFERENCES consumo,
  version integer NOT NULL,
  cantidad_anterior numeric(18,3) NOT NULL CHECK (cantidad_anterior >= 0),
  cantidad_aplicada numeric(18,3) NOT NULL CHECK (cantidad_aplicada >= 0),
  motivo text NOT NULL CHECK (btrim(motivo) <> ''),
  actor_id text NOT NULL REFERENCES b1_identidad.cuenta,
  creado_en timestamptz NOT NULL DEFAULT now(),
  UNIQUE (consumo_id, version)
);
CREATE TABLE archivo_privado (
  id text PRIMARY KEY,
  clave text NOT NULL UNIQUE,
  sha256 bytea NOT NULL CHECK (octet_length(sha256) = 32),
  mime text NOT NULL,
  bytes bigint NOT NULL CHECK (bytes > 0)
);
CREATE TABLE inspeccion (
  id text PRIMARY KEY,
  orden_id text REFERENCES orden,
  operacion_id text,
  componente_id text NOT NULL REFERENCES componente,
  lote text,
  cantidad integer CHECK (cantidad > 0),
  resultado_original text NOT NULL CHECK (resultado_original IN ('conforme', 'observada', 'no_conforme')),
  resultado_efectivo text NOT NULL CHECK (resultado_efectivo IN ('conforme', 'observada', 'no_conforme')),
  mediciones jsonb NOT NULL DEFAULT '[]',
  observacion text NOT NULL,
  fecha date NOT NULL,
  actor_id text NOT NULL REFERENCES b1_identidad.cuenta,
  certificado_id text REFERENCES archivo_privado,
  version integer NOT NULL DEFAULT 1 CHECK (version > 0),
  CHECK (orden_id IS NULL OR (lote IS NOT NULL AND cantidad IS NOT NULL AND operacion_id IS NOT NULL)),
  FOREIGN KEY (operacion_id, orden_id) REFERENCES operacion (id, orden_id),
  FOREIGN KEY (orden_id, componente_id) REFERENCES orden (id, componente_id),
  UNIQUE (orden_id, lote),
  UNIQUE (id, orden_id)
);
CREATE TABLE regularizacion (
  id text PRIMARY KEY,
  inspeccion_id text NOT NULL REFERENCES inspeccion,
  version integer NOT NULL,
  resultado_anterior text NOT NULL,
  resultado text NOT NULL,
  motivo text NOT NULL CHECK (btrim(motivo) <> ''),
  evidencia_id text REFERENCES archivo_privado,
  actor_id text NOT NULL REFERENCES b1_identidad.cuenta,
  creada_en timestamptz NOT NULL DEFAULT now(),
  UNIQUE (inspeccion_id, version)
);
CREATE TABLE liberacion (
  id text PRIMARY KEY,
  inspeccion_id text NOT NULL,
  orden_id text NOT NULL,
  cantidad integer NOT NULL CHECK (cantidad > 0),
  actor_id text NOT NULL REFERENCES b1_identidad.cuenta,
  creada_en timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (inspeccion_id, orden_id) REFERENCES inspeccion (id, orden_id),
  UNIQUE (id, inspeccion_id, orden_id)
);
CREATE INDEX liberacion_inspeccion ON liberacion (inspeccion_id);
CREATE TABLE recepcion (
  id text PRIMARY KEY,
  liberacion_id text NOT NULL,
  inspeccion_id text NOT NULL,
  orden_id text NOT NULL,
  referencia text NOT NULL CHECK (referencia <> '' AND referencia = upper(btrim(referencia))),
  cantidad integer NOT NULL CHECK (cantidad > 0),
  actor_id text NOT NULL REFERENCES b1_identidad.cuenta,
  recibida_en timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (liberacion_id, inspeccion_id, orden_id) REFERENCES liberacion (id, inspeccion_id, orden_id),
  UNIQUE (orden_id, inspeccion_id, referencia)
);
CREATE INDEX recepcion_liberacion ON recepcion (liberacion_id);
CREATE TABLE idempotencia (
  actor_id text NOT NULL REFERENCES b1_identidad.cuenta,
  ambito b1_identidad.ambito NOT NULL,
  metodo text NOT NULL,
  recurso text NOT NULL,
  clave text NOT NULL,
  huella bytea NOT NULL CHECK (octet_length(huella) = 32),
  status integer NOT NULL,
  respuesta jsonb NOT NULL,
  ubicacion text,
  creada_en timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (actor_id, ambito, metodo, recurso, clave)
);
COMMIT;
