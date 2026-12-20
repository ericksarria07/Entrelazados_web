ALTER TABLE "tratos_cerrados" ADD COLUMN "cantidad" numeric(10, 2);--> statement-breakpoint
ALTER TABLE "tratos_cerrados" ADD COLUMN "unidad_medida" varchar(30);--> statement-breakpoint
ALTER TABLE "tratos_cerrados" ADD COLUMN "precio_unitario" numeric(10, 2);