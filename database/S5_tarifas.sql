-- La circular selecciona la tarifa por autorización, la resolución por inicio del trámite.
-- Las fuentes originales locales se importan por separado para mantenerlas privadas.
CREATE TABLE IF NOT EXISTS normas_gastos (
    codigo text PRIMARY KEY,
    tipo text NOT NULL CHECK (tipo IN ('contratista', 'funcionario')),
    desde date NOT NULL, hasta date NOT NULL CHECK (hasta >= desde),
    fuente text NOT NULL,
    fraccion_con_noche numeric(4,3) NOT NULL CHECK (fraccion_con_noche BETWEEN 0 AND 1),
    fraccion_sin_noche numeric(4,3) NOT NULL CHECK (fraccion_sin_noche BETWEEN 0 AND 1)
);
CREATE TABLE IF NOT EXISTS escalas_gastos (
    norma text NOT NULL REFERENCES normas_gastos(codigo),
    nivel smallint NOT NULL, minimo numeric(16,2) NOT NULL, maximo numeric(16,2),
    a numeric(12,2) NOT NULL, b numeric(12,2) NOT NULL, c numeric(12,2) NOT NULL,
    PRIMARY KEY (norma, nivel), CHECK (minimo >= 0 AND (maximo IS NULL OR maximo >= minimo)),
    CHECK (a > 0 AND b > 0 AND c > 0)
);
CREATE TABLE IF NOT EXISTS tarifas_transporte (
    norma text NOT NULL REFERENCES normas_gastos(codigo),
    concepto text NOT NULL, importe numeric(12,2) NOT NULL CHECK (importe >= 0),
    PRIMARY KEY (norma, concepto)
);
CREATE TABLE IF NOT EXISTS rutas_gastos (
    origen text NOT NULL, municipio text NOT NULL, departamento text NOT NULL,
    desde date NOT NULL, hasta date NOT NULL CHECK (hasta >= desde),
    categoria char(1) CHECK (categoria IN ('A','B','C')),
    categoria_funcionario char(1) CHECK (categoria_funcionario IN ('A','B','C')),
    sencillo numeric(12,2) CHECK (sencillo >= 0),
    ida_regreso numeric(12,2) CHECK (ida_regreso >= 0),
    peaje_sencillo numeric(12,2) CHECK (peaje_sencillo >= 0),
    fuente text NOT NULL,
    fuente_peaje text,
    PRIMARY KEY (origen,municipio,departamento,desde),
    CHECK (peaje_sencillo IS NULL OR fuente_peaje IS NOT NULL)
);
CREATE TABLE IF NOT EXISTS proyecciones_agenda (
    id_proyeccion bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_agenda bigint NOT NULL REFERENCES agendas(id_agenda),
    fecha_registro timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    fecha_norma date NOT NULL, datos jsonb NOT NULL, resultado jsonb NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_proyecciones_agenda ON proyecciones_agenda(id_agenda,id_proyeccion DESC);

INSERT INTO normas_gastos VALUES
('C221-2026','contratista','2026-11-06','2026-12-31','Circular 3-2026-000221, apartados 2.3 y 2.6; Resolución 092 de 2015, artículos 1 y 5',1,.5),
('R2334-2026','funcionario','2026-07-16','2026-12-31','Resolución SENA 1-02334 de 2026, artículos 1, 2, 3, 6 y 7',.8,.5)
ON CONFLICT DO NOTHING;

INSERT INTO escalas_gastos (norma,nivel,minimo,maximo,a,b,c)
SELECT norma,nivel,minimo,CASE WHEN norma='C221-2026' AND nivel=6 THEN NULL ELSE maximo END,a,b,c
FROM (VALUES
    (1,0,1917184,139109,118242,104332),
    (2,1917185,3012670,190117,161599,142588),
    (3,3012671,4022982,230678,196076,173008),
    (4,4022983,5102609,268416,228154,201312),
    (5,5102610,6162456,308226,261992,231170),
    (6,6162457,9293915,347893,295709,260920),
    (7,9293916,12989690,422568,359183,316926),
    (8,12989691,15423452,570046,484539,427534),
    (9,15423453,18986843,741049,629891,555787),
    (10,18986844,22958733,896371,761916,672278),
    (11,22958734,NULL,1055613,897271,791710)
) AS escala(nivel,minimo,maximo,a,b,c)
CROSS JOIN (VALUES ('C221-2026'), ('R2334-2026')) AS regimen(norma)
WHERE nivel <= 6 OR norma='R2334-2026'
ON CONFLICT DO NOTHING;

INSERT INTO tarifas_transporte (norma,concepto,importe)
SELECT norma,concepto,importe FROM (VALUES
    ('terrestre_doble',56813), ('terrestre_sencillo',28326),
    ('aereo_doble',162343), ('aereo_sencillo',80255),
    ('aereo_adicional_doble',108262), ('aereo_adicional_sencillo',54131),
    ('funciones_especificas',162344), ('kilometro',3651),
    ('tope_desplazamiento',236760), ('tope_mensual',473504)
) AS transporte(concepto,importe)
CROSS JOIN (VALUES ('C221-2026'), ('R2334-2026')) AS regimen(norma)
ON CONFLICT DO NOTHING;
