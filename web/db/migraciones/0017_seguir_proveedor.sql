CREATE TABLE "seguimientos" (
	"seguidor_id" integer NOT NULL,
	"proveedor_id" integer NOT NULL,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "seguimientos_seguidor_id_proveedor_id_pk" PRIMARY KEY("seguidor_id","proveedor_id"),
	CONSTRAINT "seguimientos_no_a_si_mismo_check" CHECK ("seguimientos"."seguidor_id" <> "seguimientos"."proveedor_id")
);
--> statement-breakpoint
ALTER TABLE "seguimientos" ADD CONSTRAINT "seguimientos_seguidor_id_usuarios_usuario_id_fk" FOREIGN KEY ("seguidor_id") REFERENCES "public"."usuarios"("usuario_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "seguimientos" ADD CONSTRAINT "seguimientos_proveedor_id_usuarios_usuario_id_fk" FOREIGN KEY ("proveedor_id") REFERENCES "public"."usuarios"("usuario_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_seguimientos_proveedor" ON "seguimientos" USING btree ("proveedor_id");