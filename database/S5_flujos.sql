BEGIN;

ALTER TABLE agendas ADD COLUMN IF NOT EXISTS version integer NOT NULL DEFAULT 0;
ALTER TABLE firmas_documentos ADD COLUMN IF NOT EXISTS version integer;
ALTER TABLE agendas ADD COLUMN IF NOT EXISTS version_verificada_viaticos integer;
ALTER TABLE agendas ADD COLUMN IF NOT EXISTS clave_masiva text;
CREATE UNIQUE INDEX IF NOT EXISTS agendas_clave_masiva ON agendas(clave_masiva);
CREATE INDEX IF NOT EXISTS notificaciones_bandeja ON notificaciones(documento_destinatario, canal, fecha_creacion DESC);

INSERT INTO estados_agenda(nombre_estado, es_final)
VALUES ('Devuelta a coordinación', false)
ON CONFLICT (nombre_estado) DO NOTHING;

CREATE TABLE IF NOT EXISTS encargos_supervision (
    id_encargo bigserial PRIMARY KEY,
    id_contrato bigint NOT NULL REFERENCES contratos,
    documento_suplente varchar(30) NOT NULL REFERENCES usuarios,
    fecha_inicio date NOT NULL,
    fecha_fin date NOT NULL CHECK (fecha_fin >= fecha_inicio),
    referencia_acto text NOT NULL CHECK (length(trim(referencia_acto)) > 0)
);

-- La fecha de revisión determina el encargado. Dos actos superpuestos bloquean
-- la asignación hasta que el responsable de parametrización los aclare.
CREATE OR REPLACE FUNCTION supervisor_vigente(contrato_id bigint)
RETURNS varchar LANGUAGE sql STABLE AS $$
    SELECT CASE count(s.id_encargo)
        WHEN 0 THEN c.documento_supervisor
        WHEN 1 THEN min(s.documento_suplente)
        ELSE NULL END
      FROM contratos c LEFT JOIN encargos_supervision s
        ON s.id_contrato=c.id_contrato
       AND (CURRENT_TIMESTAMP AT TIME ZONE 'America/Bogota')::date
           BETWEEN s.fecha_inicio AND s.fecha_fin
     WHERE c.id_contrato=contrato_id GROUP BY c.documento_supervisor
$$;

CREATE TABLE IF NOT EXISTS excepciones_agenda (
    id_excepcion bigserial PRIMARY KEY,
    id_agenda bigint NOT NULL REFERENCES agendas,
    fecha_inicio date NOT NULL,
    fecha_fin date NOT NULL,
    id_destino bigint NOT NULL REFERENCES destinos,
    justificacion text NOT NULL,
    documento_solicitante varchar(30) NOT NULL REFERENCES usuarios,
    fecha_solicitud timestamptz NOT NULL DEFAULT now(),
    estado varchar(20) NOT NULL CHECK (estado IN ('pendiente','aprobada','devuelta')),
    documento_decisor varchar(30) REFERENCES usuarios,
    fecha_decision timestamptz,
    observacion text,
    soporte_pdf bytea,
    CHECK (estado <> 'aprobada' OR (soporte_pdf IS NOT NULL AND documento_decisor IS NOT NULL))
);
CREATE UNIQUE INDEX IF NOT EXISTS excepcion_en_curso ON excepciones_agenda
    (id_agenda, fecha_inicio, fecha_fin, id_destino) WHERE estado IN ('pendiente','aprobada');
CREATE INDEX IF NOT EXISTS historial_agenda_orden ON historial_agenda(id_agenda,id_historial);

COMMIT;
