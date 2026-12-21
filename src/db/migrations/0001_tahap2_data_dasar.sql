CREATE TABLE "collection_assignments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"collection_period_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"assigned_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"revoked_at" timestamp with time zone,
	"revoked_by" uuid,
	CONSTRAINT "collection_assignments_revocation_consistent" CHECK (("collection_assignments"."revoked_at" is null and "collection_assignments"."revoked_by" is null) or ("collection_assignments"."revoked_at" is not null and "collection_assignments"."revoked_by" is not null))
);
--> statement-breakpoint
CREATE TABLE "collection_periods" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"collection_type_id" uuid NOT NULL,
	"nama" varchar(150) NOT NULL,
	"tanggal_mulai" date NOT NULL,
	"tanggal_selesai" date NOT NULL,
	"nominal_kewajiban" bigint NOT NULL,
	"status" varchar(20) DEFAULT 'draft' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "collection_periods_nama_not_blank" CHECK (length(btrim("collection_periods"."nama")) > 0),
	CONSTRAINT "collection_periods_tanggal_berurutan" CHECK ("collection_periods"."tanggal_selesai" >= "collection_periods"."tanggal_mulai"),
	CONSTRAINT "collection_periods_nominal_non_negative" CHECK ("collection_periods"."nominal_kewajiban" between 0 and 9007199254740991),
	CONSTRAINT "collection_periods_status_valid" CHECK ("collection_periods"."status" in ('draft', 'active', 'closed'))
);
--> statement-breakpoint
CREATE TABLE "collection_types" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"nama" varchar(150) NOT NULL,
	"deskripsi" varchar(500),
	"nominal_standar" bigint,
	"aturan_frekuensi" varchar(200),
	"ketentuan_pembayaran" varchar(500),
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "collection_types_nama_not_blank" CHECK (length(btrim("collection_types"."nama")) > 0),
	CONSTRAINT "collection_types_nominal_non_negative" CHECK ("collection_types"."nominal_standar" is null or "collection_types"."nominal_standar" between 0 and 9007199254740991),
	CONSTRAINT "collection_types_deskripsi_not_blank" CHECK ("collection_types"."deskripsi" is null or length(btrim("collection_types"."deskripsi")) > 0),
	CONSTRAINT "collection_types_aturan_not_blank" CHECK ("collection_types"."aturan_frekuensi" is null or length(btrim("collection_types"."aturan_frekuensi")) > 0),
	CONSTRAINT "collection_types_ketentuan_not_blank" CHECK ("collection_types"."ketentuan_pembayaran" is null or length(btrim("collection_types"."ketentuan_pembayaran")) > 0)
);
--> statement-breakpoint
CREATE TABLE "household_obligations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"household_id" uuid NOT NULL,
	"collection_period_id" uuid NOT NULL,
	"nominal_kewajiban" bigint NOT NULL,
	"status" varchar(20) DEFAULT 'included' NOT NULL,
	"catatan" varchar(500),
	"alasan_pengecualian" varchar(500),
	"dibuat_oleh" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "household_obligations_household_period_unique" UNIQUE("household_id","collection_period_id"),
	CONSTRAINT "household_obligations_nominal_non_negative" CHECK ("household_obligations"."nominal_kewajiban" between 0 and 9007199254740991),
	CONSTRAINT "household_obligations_status_valid" CHECK ("household_obligations"."status" in ('included', 'exempt')),
	CONSTRAINT "household_obligations_exemption_reason_required" CHECK (("household_obligations"."status" = 'exempt' and length(btrim(coalesce("household_obligations"."alasan_pengecualian", ''))) > 0) or ("household_obligations"."status" = 'included' and "household_obligations"."alasan_pengecualian" is null)),
	CONSTRAINT "household_obligations_note_not_blank" CHECK ("household_obligations"."catatan" is null or length(btrim("household_obligations"."catatan")) > 0)
);
--> statement-breakpoint
ALTER TABLE "collection_assignments" ADD CONSTRAINT "collection_assignments_collection_period_id_collection_periods_id_fk" FOREIGN KEY ("collection_period_id") REFERENCES "public"."collection_periods"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "collection_assignments" ADD CONSTRAINT "collection_assignments_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "collection_assignments" ADD CONSTRAINT "collection_assignments_assigned_by_users_id_fk" FOREIGN KEY ("assigned_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "collection_assignments" ADD CONSTRAINT "collection_assignments_revoked_by_users_id_fk" FOREIGN KEY ("revoked_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "collection_periods" ADD CONSTRAINT "collection_periods_collection_type_id_collection_types_id_fk" FOREIGN KEY ("collection_type_id") REFERENCES "public"."collection_types"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "household_obligations" ADD CONSTRAINT "household_obligations_household_id_households_id_fk" FOREIGN KEY ("household_id") REFERENCES "public"."households"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "household_obligations" ADD CONSTRAINT "household_obligations_collection_period_id_collection_periods_id_fk" FOREIGN KEY ("collection_period_id") REFERENCES "public"."collection_periods"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "household_obligations" ADD CONSTRAINT "household_obligations_dibuat_oleh_users_id_fk" FOREIGN KEY ("dibuat_oleh") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "collection_assignments_active_unique" ON "collection_assignments" USING btree ("collection_period_id","user_id") WHERE "collection_assignments"."revoked_at" is null;--> statement-breakpoint
CREATE INDEX "collection_assignments_period_idx" ON "collection_assignments" USING btree ("collection_period_id");--> statement-breakpoint
CREATE INDEX "collection_assignments_user_idx" ON "collection_assignments" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "collection_assignments_revoked_by_idx" ON "collection_assignments" USING btree ("revoked_by");--> statement-breakpoint
CREATE UNIQUE INDEX "collection_periods_type_name_unique" ON "collection_periods" USING btree ("collection_type_id",lower(btrim("nama")));--> statement-breakpoint
CREATE INDEX "collection_periods_type_status_idx" ON "collection_periods" USING btree ("collection_type_id","status");--> statement-breakpoint
CREATE INDEX "collection_periods_dates_idx" ON "collection_periods" USING btree ("tanggal_mulai","tanggal_selesai");--> statement-breakpoint
CREATE INDEX "collection_types_is_active_idx" ON "collection_types" USING btree ("is_active");--> statement-breakpoint
CREATE INDEX "household_obligations_period_status_idx" ON "household_obligations" USING btree ("collection_period_id","status");--> statement-breakpoint
CREATE INDEX "household_obligations_household_idx" ON "household_obligations" USING btree ("household_id");