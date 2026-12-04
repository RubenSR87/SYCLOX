-- Migración inicial del piloto. Ejecutar exclusivamente en una base local desechable.
BEGIN;

CREATE SCHEMA b1_identidad;
SET LOCAL search_path TO b1_identidad;

CREATE TYPE ambito AS ENUM ('interno', 'cliente');

CREATE TABLE empresa (
  id text PRIMARY KEY,
  nombre text NOT NULL,
  activa boolean NOT NULL DEFAULT true
);

CREATE TABLE cuenta (
  id text PRIMARY KEY,
  email text NOT NULL CHECK (email = lower(btrim(email))),
  nombre text NOT NULL,
  ambito ambito NOT NULL,
  habilitada boolean NOT NULL DEFAULT true,
  UNIQUE (email),
  UNIQUE (id, ambito)
);

CREATE TABLE rol (
  codigo text NOT NULL,
  ambito ambito NOT NULL,
  PRIMARY KEY (codigo, ambito)
);

CREATE TABLE cuenta_rol (
  cuenta_id text NOT NULL,
  rol_codigo text NOT NULL,
  ambito ambito NOT NULL,
  PRIMARY KEY (cuenta_id, rol_codigo, ambito),
  FOREIGN KEY (cuenta_id, ambito) REFERENCES cuenta (id, ambito),
  FOREIGN KEY (rol_codigo, ambito) REFERENCES rol (codigo, ambito)
);

CREATE TABLE membresia (
  cuenta_id text NOT NULL,
  empresa_id text NOT NULL REFERENCES empresa (id),
  activa boolean NOT NULL DEFAULT true,
  PRIMARY KEY (cuenta_id, empresa_id),
  FOREIGN KEY (cuenta_id) REFERENCES cuenta (id)
);

CREATE TABLE sesion (
  id text PRIMARY KEY,
  cuenta_id text NOT NULL,
  ambito ambito NOT NULL,
  empresa_activa_id text,
  token_hash bytea NOT NULL UNIQUE CHECK (octet_length(token_hash) = 32),
  creada_en timestamptz NOT NULL,
  expira_en timestamptz NOT NULL CHECK (expira_en > creada_en),
  revocada_en timestamptz CHECK (revocada_en >= creada_en),
  CHECK ((ambito = 'cliente') = (empresa_activa_id IS NOT NULL)),
  FOREIGN KEY (cuenta_id, ambito) REFERENCES cuenta (id, ambito),
  FOREIGN KEY (cuenta_id, empresa_activa_id) REFERENCES membresia (cuenta_id, empresa_id)
);

COMMIT;
