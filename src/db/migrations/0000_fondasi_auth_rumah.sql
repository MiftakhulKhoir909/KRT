CREATE TABLE "households" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"kode" varchar(50) NOT NULL,
	"nama_kepala_keluarga" varchar(150),
	"is_active" boolean DEFAULT true NOT NULL,
	"catatan" varchar(500),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "households_kode_unique" UNIQUE("kode"),
	CONSTRAINT "households_kode_not_blank" CHECK (length(btrim("households"."kode")) > 0),
	CONSTRAINT "households_catatan_not_blank" CHECK ("households"."catatan" is null or length(btrim("households"."catatan")) > 0)
);
--> statement-breakpoint
CREATE TABLE "roles" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"kode" varchar(50) NOT NULL,
	"nama" varchar(100) NOT NULL,
	"deskripsi" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "roles_kode_unique" UNIQUE("kode"),
	CONSTRAINT "roles_kode_not_blank" CHECK (length(btrim("roles"."kode")) > 0),
	CONSTRAINT "roles_kode_terdaftar" CHECK ("roles"."kode" in ('SUPER_ADMIN', 'KETUA_RT', 'BENDAHARA', 'PETUGAS_PUNGUTAN'))
);
--> statement-breakpoint
CREATE TABLE "user_roles" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"role_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "user_roles_user_role_unique" UNIQUE("user_id","role_id")
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"nama" varchar(120) NOT NULL,
	"email" varchar(255) NOT NULL,
	"password_hash" text NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "users_email_unique" UNIQUE("email"),
	CONSTRAINT "users_nama_not_blank" CHECK (length(btrim("users"."nama")) > 0),
	CONSTRAINT "users_email_not_blank" CHECK (length(btrim("users"."email")) > 0),
	CONSTRAINT "users_email_huruf_kecil" CHECK ("users"."email" = lower("users"."email")),
	CONSTRAINT "users_password_hash_not_blank" CHECK (length(btrim("users"."password_hash")) > 0)
);
--> statement-breakpoint
ALTER TABLE "user_roles" ADD CONSTRAINT "user_roles_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_roles" ADD CONSTRAINT "user_roles_role_id_roles_id_fk" FOREIGN KEY ("role_id") REFERENCES "public"."roles"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "households_is_active_idx" ON "households" USING btree ("is_active");--> statement-breakpoint
CREATE INDEX "user_roles_user_id_idx" ON "user_roles" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "user_roles_role_id_idx" ON "user_roles" USING btree ("role_id");
--> statement-breakpoint
INSERT INTO "roles" ("kode", "nama", "deskripsi") VALUES
  ('SUPER_ADMIN', 'Super Admin', 'Akses penuh administrasi aplikasi.'),
  ('KETUA_RT', 'Ketua RT', 'Mengelola rumah dan pungutan serta meninjau laporan sesuai kebijakan.'),
  ('BENDAHARA', 'Bendahara', 'Mengelola pungutan dan transaksi keuangan RT.'),
  ('PETUGAS_PUNGUTAN', 'Petugas Pungutan', 'Melihat tugas pungutan dan mencatat pembayaran tanpa mengubah data induk rumah.')
ON CONFLICT ("kode") DO NOTHING;