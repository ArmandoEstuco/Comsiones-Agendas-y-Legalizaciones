BEGIN;

-- Datos personales y contractuales tal como se encontraban al enviar cada versión.
CREATE TABLE IF NOT EXISTS versiones_documento_agenda (
    id_agenda bigint NOT NULL REFERENCES agendas,
    version integer NOT NULL,
    contenido jsonb NOT NULL,
    PRIMARY KEY (id_agenda,version)
);
CREATE OR REPLACE FUNCTION contenido_documento(agenda_id bigint) RETURNS jsonb
LANGUAGE sql STABLE AS $$
 SELECT jsonb_build_object(
   'id',a.id_agenda,'version',a.version,'tipo',a.tipo_agenda,
   'nombres',u.nombres,'apellidos',u.apellidos,'tipo_documento',u.tipo_documento,'documento',u.documento_usuario,
   'fecha',a.fecha_elaboracion,'inicio',a.fecha_inicio,'fin',a.fecha_fin,
   'objetivo',coalesce(nullif(a.objetivo_desplazamiento,''),a.objeto_comision),
   'destino',d.ciudad,'departamento',d.departamento,'entidad',coalesce(a.datos_formulario->>'entidadDestino',a.observaciones),
   'numero',c.numero_contrato,'anio',c.anio,'vencimiento',c.fecha_fin,'objeto',c.objeto_contractual,
   'supervisor',concat_ws(' ',s.nombres,s.apellidos),'datos',a.datos_formulario,
   'obligaciones',coalesce((select jsonb_agg(o.descripcion order by o.id_obligacion)
     from agenda_obligaciones ao join obligaciones o using(id_obligacion) where ao.id_agenda=a.id_agenda),'[]'),
   'dias',coalesce((select jsonb_agg(jsonb_build_object('fecha',di.fecha,'notas',di.observaciones,'actividades',
     coalesce((select jsonb_agg(jsonb_build_object('hora',ac.hora_inicio,'fin',ac.hora_fin,'texto',ac.descripcion,
     'interno',ac.desplazamiento_interno) order by ac.hora_inicio,ac.id_actividad)
     from actividades ac where ac.id_dia_agenda=di.id_dia_agenda),'[]')) order by di.fecha)
     from dias_agenda di where di.id_agenda=a.id_agenda),'[]'),
   'ciudades',coalesce((select jsonb_object_agg(t.id_destino,t.ciudad) from destinos t where
     exists (select 1 from jsonb_each(coalesce(a.datos_formulario->'trayectosPorFecha','{}')) f,
         lateral jsonb_each(f.value) tr where t.id_destino::text in (tr.value->>'origenId',tr.value->>'destinoId'))),'{}')
 ) FROM agendas a JOIN usuarios u ON u.documento_usuario=a.documento_comisionado
 LEFT JOIN contratos c USING(id_contrato)
 LEFT JOIN usuarios s ON s.documento_usuario=supervisor_vigente(c.id_contrato)
 LEFT JOIN LATERAL (SELECT d.ciudad,d.departamento FROM agenda_destinos ad JOIN destinos d USING(id_destino)
   WHERE ad.id_agenda=a.id_agenda AND ad.tipo_trayecto='ida' ORDER BY ad.orden,ad.id_agenda_destino LIMIT 1) d ON true
 WHERE a.id_agenda=agenda_id
$$;

CREATE OR REPLACE FUNCTION guardar_version_documento() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    INSERT INTO versiones_documento_agenda VALUES(NEW.id_agenda,NEW.version,contenido_documento(NEW.id_agenda));
    RETURN NEW;
END $$;
CREATE OR REPLACE TRIGGER registrar_version_documento AFTER UPDATE OF version ON agendas
FOR EACH ROW WHEN (NEW.version > OLD.version) EXECUTE FUNCTION guardar_version_documento();

ALTER TABLE firmas_documentos ADD COLUMN IF NOT EXISTS nombre_firmante text;
CREATE OR REPLACE FUNCTION identificar_firmante() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    SELECT concat_ws(' ',nombres,apellidos) INTO NEW.nombre_firmante FROM usuarios
        WHERE documento_usuario=NEW.documento_usuario;
    RETURN NEW;
END $$;
CREATE OR REPLACE TRIGGER registrar_firmante BEFORE INSERT ON firmas_documentos
FOR EACH ROW EXECUTE FUNCTION identificar_firmante();

-- El archivo de soporte comparte la transacción de la legalización.
ALTER TABLE soportes_legalizacion ADD COLUMN IF NOT EXISTS contenido bytea;
ALTER TABLE soportes_legalizacion ADD COLUMN IF NOT EXISTS mime text;
INSERT INTO tipos_gasto(nombre_tipo_gasto,requiere_soporte) VALUES
 ('Transporte',true),('Alojamiento',true),('Manutención',true) ON CONFLICT DO NOTHING;

ALTER TABLE notificaciones ADD COLUMN IF NOT EXISTS intentos integer NOT NULL DEFAULT 0;
ALTER TABLE notificaciones ADD COLUMN IF NOT EXISTS proximo_intento timestamptz;
CREATE INDEX IF NOT EXISTS correo_pendiente ON notificaciones(proximo_intento,id_notificacion)
 WHERE canal='correo' AND estado_envio <> 'enviada';
COMMIT;
