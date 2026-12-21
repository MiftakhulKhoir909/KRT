CREATE TABLE "application_settings" (
	"key" varchar(100) PRIMARY KEY NOT NULL,
	"value" varchar(500) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "application_settings_key_not_blank" CHECK (length(btrim("application_settings"."key")) > 0),
	CONSTRAINT "application_settings_value_not_blank" CHECK (length(btrim("application_settings"."value")) > 0)
);
--> statement-breakpoint
ALTER TABLE "collection_types" ADD COLUMN "monthly_mode" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "collection_types" ADD COLUMN "monthly_nominal" bigint;--> statement-breakpoint
ALTER TABLE "collection_types" ADD COLUMN "start_month" varchar(7);--> statement-breakpoint
ALTER TABLE "collection_types" ADD COLUMN "end_month" varchar(7);--> statement-breakpoint
ALTER TABLE "collection_types" ADD COLUMN "default_collector_id" uuid;--> statement-breakpoint
ALTER TABLE "collection_types" ADD CONSTRAINT "collection_types_default_collector_id_users_id_fk" FOREIGN KEY ("default_collector_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "collection_payments_one_active_per_obligation" ON "collection_payments" USING btree ("obligation_id") WHERE "collection_payments"."voided_at" is null;--> statement-breakpoint
CREATE INDEX "collection_periods_monthly_range_idx" ON "collection_periods" USING btree ("collection_type_id","tanggal_mulai","tanggal_selesai");--> statement-breakpoint
CREATE INDEX "household_obligations_period_household_idx" ON "household_obligations" USING btree ("collection_period_id","household_id");--> statement-breakpoint
ALTER TABLE "collection_types" ADD CONSTRAINT "collection_types_monthly_nominal_non_negative" CHECK ("collection_types"."monthly_nominal" is null or "collection_types"."monthly_nominal" between 0 and 9007199254740991);--> statement-breakpoint
ALTER TABLE "collection_types" ADD CONSTRAINT "collection_types_monthly_range_valid" CHECK ((not "collection_types"."monthly_mode") or ("collection_types"."monthly_nominal" is not null and "collection_types"."start_month" is not null and "collection_types"."end_month" is not null and "collection_types"."start_month" ~ '^\d{4}-\d{2}$' and "collection_types"."end_month" ~ '^\d{4}-\d{2}$' and "collection_types"."end_month" >= "collection_types"."start_month"));