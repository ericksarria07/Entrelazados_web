CREATE TABLE "rutas_calculadas" (
	"origen" varchar(24) NOT NULL,
	"destino" varchar(24) NOT NULL,
	"metros" integer,
	"segundos" integer,
	"calculada_en" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "rutas_calculadas_origen_destino_pk" PRIMARY KEY("origen","destino")
);
--> statement-breakpoint
ALTER TABLE "perfiles_usuarios" ADD COLUMN "latitud" double precision;--> statement-breakpoint
ALTER TABLE "perfiles_usuarios" ADD COLUMN "longitud" double precision;--> statement-breakpoint
CREATE INDEX "idx_rutas_calculadas_fecha" ON "rutas_calculadas" USING btree ("calculada_en");--> statement-breakpoint
ALTER TABLE "perfiles_usuarios" ADD CONSTRAINT "perfiles_usuarios_ubicacion_check" CHECK (("perfiles_usuarios"."latitud" IS NULL) = ("perfiles_usuarios"."longitud" IS NULL));