ALTER TABLE "usuarios" ADD COLUMN "avisos_chat_correo" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "usuarios" ADD COLUMN "ultimo_aviso_chat" timestamp with time zone;