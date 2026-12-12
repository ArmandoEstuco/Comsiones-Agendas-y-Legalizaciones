ALTER TABLE agendas
    ADD COLUMN IF NOT EXISTS datos_formulario jsonb NOT NULL DEFAULT '{}';

ALTER TABLE usuarios
    ADD COLUMN IF NOT EXISTS telefono varchar(40),
    ADD COLUMN IF NOT EXISTS firma_perfil text,
    ADD COLUMN IF NOT EXISTS documento_coordinador varchar(30)
        REFERENCES usuarios(documento_usuario);

INSERT INTO roles (nombre_rol)
VALUES ('Coordinador académico')
ON CONFLICT (nombre_rol) DO NOTHING;

INSERT INTO estados_agenda (nombre_estado, es_final)
VALUES ('En revisión de coordinación', false)
ON CONFLICT (nombre_estado) DO NOTHING;

CREATE TABLE IF NOT EXISTS sesiones_revocadas (
    jti uuid PRIMARY KEY,
    expira timestamptz NOT NULL
);

ALTER TABLE obligaciones
    ADD COLUMN IF NOT EXISTS activa boolean NOT NULL DEFAULT true;
