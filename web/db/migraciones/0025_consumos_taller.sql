CREATE TABLE "consumos_taller" (
	"usuario_id" integer NOT NULL,
	"producto" varchar(20) NOT NULL,
	"material" varchar(20) NOT NULL,
	"cantidad" numeric(7, 2) NOT NULL,
	"actualizado_en" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "consumos_taller_usuario_id_producto_material_pk" PRIMARY KEY("usuario_id","producto","material"),
	CONSTRAINT "consumos_taller_cantidad_check" CHECK ("consumos_taller"."cantidad" BETWEEN 0 AND 1000)
);
--> statement-breakpoint
ALTER TABLE "consumos_taller" ADD CONSTRAINT "consumos_taller_usuario_id_usuarios_usuario_id_fk" FOREIGN KEY ("usuario_id") REFERENCES "public"."usuarios"("usuario_id") ON DELETE cascade ON UPDATE no action;