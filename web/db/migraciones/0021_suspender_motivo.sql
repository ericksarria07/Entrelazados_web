ALTER TABLE "usuarios" ADD COLUMN "motivo_suspension" varchar(300);--> statement-breakpoint
ALTER TABLE "usuarios" ADD COLUMN "suspendida_en" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "usuarios" ADD COLUMN "suspendida_hasta" timestamp with time zone;