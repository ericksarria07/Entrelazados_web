ALTER TABLE "subastas" ADD COLUMN "precio_minimo" numeric(10, 2);--> statement-breakpoint
ALTER TABLE "subastas" ADD COLUMN "extensiones" integer DEFAULT 0 NOT NULL;