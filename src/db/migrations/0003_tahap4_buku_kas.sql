CREATE TABLE "cash_transactions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"type" varchar(10) NOT NULL,
	"category" varchar(40) NOT NULL,
	"amount" bigint NOT NULL,
	"transaction_date" date NOT NULL,
	"description" varchar(500) NOT NULL,
	"settlement_id" uuid,
	"replaces_transaction_id" uuid,
	"is_public" boolean DEFAULT false NOT NULL,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"voided_at" timestamp with time zone,
	"voided_by" uuid,
	"void_reason" varchar(500),
	CONSTRAINT "cash_transactions_type_valid" CHECK ("cash_transactions"."type" in ('income', 'expense')),
	CONSTRAINT "cash_transactions_category_valid" CHECK ("cash_transactions"."category" in ('pungutan_rt', 'pemasukan_lain', 'pengeluaran_operasional', 'pengeluaran_kegiatan_rt')),
	CONSTRAINT "cash_transactions_category_type_consistent" CHECK (("cash_transactions"."type" = 'income' and "cash_transactions"."category" in ('pungutan_rt', 'pemasukan_lain')) or ("cash_transactions"."type" = 'expense' and "cash_transactions"."category" in ('pengeluaran_operasional', 'pengeluaran_kegiatan_rt'))),
	CONSTRAINT "cash_transactions_settlement_link_consistent" CHECK (("cash_transactions"."category" = 'pungutan_rt' and "cash_transactions"."settlement_id" is not null) or ("cash_transactions"."category" <> 'pungutan_rt' and "cash_transactions"."settlement_id" is null)),
	CONSTRAINT "cash_transactions_amount_positive" CHECK ("cash_transactions"."amount" between 1 and 9007199254740991),
	CONSTRAINT "cash_transactions_description_not_blank" CHECK (length(btrim("cash_transactions"."description")) > 0),
	CONSTRAINT "cash_transactions_no_self_replace" CHECK ("cash_transactions"."replaces_transaction_id" is null or "cash_transactions"."replaces_transaction_id" <> "cash_transactions"."id"),
	CONSTRAINT "cash_transactions_void_consistent" CHECK (("cash_transactions"."voided_at" is null and "cash_transactions"."voided_by" is null and "cash_transactions"."void_reason" is null) or ("cash_transactions"."voided_at" is not null and "cash_transactions"."voided_by" is not null and "cash_transactions"."void_reason" is not null and length(btrim("cash_transactions"."void_reason")) > 0))
);
--> statement-breakpoint
CREATE TABLE "collection_settlements" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"submission_id" uuid NOT NULL,
	"collection_period_id" uuid NOT NULL,
	"amount" bigint NOT NULL,
	"settled_by" uuid NOT NULL,
	"settled_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "collection_settlements_submission_unique" UNIQUE("submission_id"),
	CONSTRAINT "collection_settlements_amount_positive" CHECK ("collection_settlements"."amount" between 1 and 9007199254740991)
);
--> statement-breakpoint
CREATE TABLE "transaction_attachments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"transaction_id" uuid NOT NULL,
	"file_name" varchar(255) NOT NULL,
	"content_type" varchar(100) NOT NULL,
	"size_bytes" bigint NOT NULL,
	"storage_key" varchar(500) NOT NULL,
	"uploaded_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "transaction_attachments_storage_key_unique" UNIQUE("storage_key"),
	CONSTRAINT "transaction_attachments_size_valid" CHECK ("transaction_attachments"."size_bytes" between 1 and 5242880),
	CONSTRAINT "transaction_attachments_content_type_valid" CHECK ("transaction_attachments"."content_type" in ('image/jpeg', 'image/png', 'image/webp', 'application/pdf')),
	CONSTRAINT "transaction_attachments_file_name_not_blank" CHECK (length(btrim("transaction_attachments"."file_name")) > 0),
	CONSTRAINT "transaction_attachments_storage_key_not_blank" CHECK (length(btrim("transaction_attachments"."storage_key")) > 0)
);
--> statement-breakpoint
ALTER TABLE "cash_transactions" ADD CONSTRAINT "cash_transactions_settlement_id_collection_settlements_id_fk" FOREIGN KEY ("settlement_id") REFERENCES "public"."collection_settlements"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cash_transactions" ADD CONSTRAINT "cash_transactions_replaces_transaction_id_cash_transactions_id_fk" FOREIGN KEY ("replaces_transaction_id") REFERENCES "public"."cash_transactions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cash_transactions" ADD CONSTRAINT "cash_transactions_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cash_transactions" ADD CONSTRAINT "cash_transactions_voided_by_users_id_fk" FOREIGN KEY ("voided_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "collection_settlements" ADD CONSTRAINT "collection_settlements_submission_id_collection_submissions_id_fk" FOREIGN KEY ("submission_id") REFERENCES "public"."collection_submissions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "collection_settlements" ADD CONSTRAINT "collection_settlements_collection_period_id_collection_periods_id_fk" FOREIGN KEY ("collection_period_id") REFERENCES "public"."collection_periods"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "collection_settlements" ADD CONSTRAINT "collection_settlements_settled_by_users_id_fk" FOREIGN KEY ("settled_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transaction_attachments" ADD CONSTRAINT "transaction_attachments_transaction_id_cash_transactions_id_fk" FOREIGN KEY ("transaction_id") REFERENCES "public"."cash_transactions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transaction_attachments" ADD CONSTRAINT "transaction_attachments_uploaded_by_users_id_fk" FOREIGN KEY ("uploaded_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "cash_transactions_active_settlement_unique" ON "cash_transactions" USING btree ("settlement_id") WHERE "cash_transactions"."settlement_id" is not null and "cash_transactions"."voided_at" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "cash_transactions_replaces_unique" ON "cash_transactions" USING btree ("replaces_transaction_id") WHERE "cash_transactions"."replaces_transaction_id" is not null;--> statement-breakpoint
CREATE INDEX "cash_transactions_type_date_idx" ON "cash_transactions" USING btree ("type","transaction_date");--> statement-breakpoint
CREATE INDEX "cash_transactions_date_idx" ON "cash_transactions" USING btree ("transaction_date");--> statement-breakpoint
CREATE INDEX "cash_transactions_category_idx" ON "cash_transactions" USING btree ("category");--> statement-breakpoint
CREATE INDEX "cash_transactions_settlement_idx" ON "cash_transactions" USING btree ("settlement_id");--> statement-breakpoint
CREATE INDEX "cash_transactions_replaces_idx" ON "cash_transactions" USING btree ("replaces_transaction_id");--> statement-breakpoint
CREATE INDEX "cash_transactions_created_by_idx" ON "cash_transactions" USING btree ("created_by");--> statement-breakpoint
CREATE INDEX "cash_transactions_voided_by_idx" ON "cash_transactions" USING btree ("voided_by");--> statement-breakpoint
CREATE INDEX "cash_transactions_public_date_idx" ON "cash_transactions" USING btree ("is_public","transaction_date") WHERE "cash_transactions"."is_public" = true and "cash_transactions"."voided_at" is null;--> statement-breakpoint
CREATE INDEX "collection_settlements_period_idx" ON "collection_settlements" USING btree ("collection_period_id");--> statement-breakpoint
CREATE INDEX "collection_settlements_settled_by_idx" ON "collection_settlements" USING btree ("settled_by");--> statement-breakpoint
CREATE INDEX "collection_settlements_settled_at_idx" ON "collection_settlements" USING btree ("settled_at");--> statement-breakpoint
CREATE INDEX "transaction_attachments_transaction_idx" ON "transaction_attachments" USING btree ("transaction_id");--> statement-breakpoint
CREATE INDEX "transaction_attachments_uploaded_by_idx" ON "transaction_attachments" USING btree ("uploaded_by");--> statement-breakpoint
CREATE UNIQUE INDEX "collection_assignments_one_active_per_period_unique" ON "collection_assignments" USING btree ("collection_period_id") WHERE "collection_assignments"."revoked_at" is null;