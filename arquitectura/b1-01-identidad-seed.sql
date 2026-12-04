-- Identificadores y huellas sintéticos para la prueba de persistencia SQL.
BEGIN;
SET LOCAL search_path TO b1_identidad;

INSERT INTO empresa (id, nombre) VALUES ('demo-a', 'Empresa A'), ('demo-b', 'Empresa B');
INSERT INTO cuenta (id, email, nombre, ambito) VALUES
  ('demo-interno', 'interno@example.test', 'Interno de prueba', 'interno'),
  ('demo-cliente', 'cliente@example.test', 'Cliente de prueba', 'cliente');
INSERT INTO rol (codigo, ambito) VALUES
  ('consulta', 'interno'), ('revision', 'interno'), ('portal', 'cliente');
INSERT INTO cuenta_rol VALUES
  ('demo-interno', 'consulta', 'interno'),
  ('demo-interno', 'revision', 'interno'),
  ('demo-cliente', 'portal', 'cliente');
INSERT INTO membresia (cuenta_id, empresa_id) VALUES ('demo-cliente', 'demo-a');
INSERT INTO sesion (id, cuenta_id, ambito, empresa_activa_id, token_hash, creada_en, expira_en) VALUES
  ('demo-vigente', 'demo-interno', 'interno', NULL, decode(repeat('01', 32), 'hex'), now(), now() + interval '12 hours'),
  ('demo-revocable', 'demo-cliente', 'cliente', 'demo-a', decode(repeat('02', 32), 'hex'), now(), now() + interval '12 hours');

COMMIT;
