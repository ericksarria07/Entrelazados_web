ALTER TABLE "verificaciones_antifraude" ADD COLUMN "enviada_en" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "verificaciones_antifraude" ADD COLUMN "revisada_en" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "verificaciones_antifraude" ADD COLUMN "revisada_por" integer;--> statement-breakpoint
ALTER TABLE "verificaciones_antifraude" ADD COLUMN "motivo_rechazo" varchar(300);--> statement-breakpoint
ALTER TABLE "verificaciones_antifraude" ADD CONSTRAINT "verificaciones_antifraude_revisada_por_usuarios_usuario_id_fk" FOREIGN KEY ("revisada_por") REFERENCES "public"."usuarios"("usuario_id") ON DELETE set null ON UPDATE no action;