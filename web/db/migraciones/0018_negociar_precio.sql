ALTER TABLE "tratos_cerrados" ADD COLUMN "precio_propuesto" numeric(10, 2);--> statement-breakpoint
ALTER TABLE "tratos_cerrados" ADD COLUMN "propuesto_por" integer;--> statement-breakpoint
ALTER TABLE "tratos_cerrados" ADD COLUMN "rondas" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "tratos_cerrados" ADD COLUMN "precio_lista" numeric(10, 2);--> statement-breakpoint
ALTER TABLE "tratos_cerrados" ADD CONSTRAINT "tratos_cerrados_propuesto_por_usuarios_usuario_id_fk" FOREIGN KEY ("propuesto_por") REFERENCES "public"."usuarios"("usuario_id") ON DELETE set null ON UPDATE no action;