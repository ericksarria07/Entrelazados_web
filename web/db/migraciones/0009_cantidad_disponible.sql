ALTER TABLE "ofertas" ADD COLUMN "cantidad_disponible" numeric(10, 2);--> statement-breakpoint
ALTER TABLE "ofertas" ADD COLUMN "agotada" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "ofertas" ADD CONSTRAINT "ofertas_cantidad_disponible_check" CHECK ("ofertas"."cantidad_disponible" >= 0);