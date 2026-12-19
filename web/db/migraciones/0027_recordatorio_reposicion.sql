CREATE TABLE "recordatorios_reposicion" (
	"usuario_id" integer NOT NULL,
	"material" varchar(20) NOT NULL,
	"motivo" varchar(10) NOT NULL,
	"avisado_en" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "recordatorios_reposicion_usuario_id_material_pk" PRIMARY KEY("usuario_id","material"),
	CONSTRAINT "recordatorios_reposicion_motivo_check" CHECK ("recordatorios_reposicion"."motivo" IN ('Minimo', 'Costumbre'))
);
--> statement-breakpoint
ALTER TABLE "usuarios" ADD COLUMN "avisos_reposicion_correo" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "recordatorios_reposicion" ADD CONSTRAINT "recordatorios_reposicion_usuario_id_usuarios_usuario_id_fk" FOREIGN KEY ("usuario_id") REFERENCES "public"."usuarios"("usuario_id") ON DELETE cascade ON UPDATE no action;