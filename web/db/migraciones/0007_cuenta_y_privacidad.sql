ALTER TABLE "usuarios" ADD COLUMN "terminos_version" varchar(10);--> statement-breakpoint
ALTER TABLE "usuarios" ADD COLUMN "terminos_aceptados_en" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "usuarios" ADD COLUMN "eliminada_en" timestamp with time zone;