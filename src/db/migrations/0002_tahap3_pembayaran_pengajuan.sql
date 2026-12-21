CREATE TABLE "audit_logs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"actor_id" uuid NOT NULL,
	"action" varchar(80) NOT NULL,
	"entity_type" varchar(60) NOT NULL,
	"entity_id" uuid NOT NULL,
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"reason" varchar(500),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "audit_logs_action_not_blank" CHECK (length(btrim("audit_logs"."action")) > 0),
	CONSTRAINT "audit_logs_entity_type_not_blank" CHECK (length(btrim("audit_logs"."entity_type")) > 0),
	CONSTRAINT "audit_logs_reason_not_blank" CHECK ("audit_logs"."reason" is null or length(btrim("audit_logs"."reason")) > 0)
);
--> statement-breakpoint
CREATE TABLE "collection_payment_batches" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"collection_period_id" uuid NOT NULL,
	"recorded_by" uuid NOT NULL,
	"idempotency_key" varchar(100) NOT NULL,
	"payload_hash" varchar(64) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "collection_payment_batches_actor_key_unique" UNIQUE("recorded_by","idempotency_key"),
	CONSTRAINT "collection_payment_batches_idempotency_key_not_blank" CHECK (length(btrim("collection_payment_batches"."idempotency_key")) > 0),
	CONSTRAINT "collection_payment_batches_payload_hash_not_blank" CHECK (length(btrim("collection_payment_batches"."payload_hash")) > 0)
);
--> statement-breakpoint
CREATE TABLE "collection_payments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"obligation_id" uuid NOT NULL,
	"batch_id" uuid NOT NULL,
	"recorded_by" uuid NOT NULL,
	"nominal" bigint NOT NULL,
	"voided_at" timestamp with time zone,
	"voided_by" uuid,
	"alasan_pembatalan" varchar(500),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "collection_payments_nominal_positive" CHECK ("collection_payments"."nominal" between 1 and 9007199254740991),
	CONSTRAINT "collection_payments_void_consistent" CHECK (("collection_payments"."voided_at" is null and "collection_payments"."voided_by" is null and "collection_payments"."alasan_pembatalan" is null) or ("collection_payments"."voided_at" is not null and "collection_payments"."voided_by" is not null and "collection_payments"."alasan_pembatalan" is not null and length(btrim("collection_payments"."alasan_pembatalan")) > 0))
);
--> statement-breakpoint
CREATE TABLE "collection_submissions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"collection_period_id" uuid NOT NULL,
	"status" varchar(20) DEFAULT 'draft' NOT NULL,
	"created_by" uuid NOT NULL,
	"submitted_by" uuid,
	"submitted_at" timestamp with time zone,
	"reviewed_by" uuid,
	"reviewed_at" timestamp with time zone,
	"rejection_reason" varchar(500),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "collection_submissions_period_unique" UNIQUE("collection_period_id"),
	CONSTRAINT "collection_submissions_status_valid" CHECK ("collection_submissions"."status" in ('draft', 'submitted', 'approved', 'rejected', 'settled')),
	CONSTRAINT "collection_submissions_state_consistent" CHECK (("collection_submissions"."status" = 'draft' and "collection_submissions"."submitted_by" is null and "collection_submissions"."submitted_at" is null and "collection_submissions"."reviewed_by" is null and "collection_submissions"."reviewed_at" is null and "collection_submissions"."rejection_reason" is null) or ("collection_submissions"."status" = 'submitted' and "collection_submissions"."submitted_by" is not null and "collection_submissions"."submitted_at" is not null and "collection_submissions"."reviewed_by" is null and "collection_submissions"."reviewed_at" is null and "collection_submissions"."rejection_reason" is null) or ("collection_submissions"."status" in ('approved', 'settled') and "collection_submissions"."submitted_by" is not null and "collection_submissions"."submitted_at" is not null and "collection_submissions"."reviewed_by" is not null and "collection_submissions"."reviewed_at" is not null and "collection_submissions"."rejection_reason" is null) or ("collection_submissions"."status" = 'rejected' and "collection_submissions"."submitted_by" is not null and "collection_submissions"."submitted_at" is not null and "collection_submissions"."reviewed_by" is not null and "collection_submissions"."reviewed_at" is not null and "collection_submissions"."rejection_reason" is not null and length(btrim("collection_submissions"."rejection_reason")) > 0)),
	CONSTRAINT "collection_submissions_no_self_review" CHECK ("collection_submissions"."reviewed_by" is null or "collection_submissions"."submitted_by" is null or "collection_submissions"."reviewed_by" <> "collection_submissions"."submitted_by"),
	CONSTRAINT "collection_submissions_rejection_reason_not_blank" CHECK ("collection_submissions"."rejection_reason" is null or length(btrim("collection_submissions"."rejection_reason")) > 0)
);
--> statement-breakpoint
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_actor_id_users_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "collection_payment_batches" ADD CONSTRAINT "collection_payment_batches_collection_period_id_collection_periods_id_fk" FOREIGN KEY ("collection_period_id") REFERENCES "public"."collection_periods"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "collection_payment_batches" ADD CONSTRAINT "collection_payment_batches_recorded_by_users_id_fk" FOREIGN KEY ("recorded_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "collection_payments" ADD CONSTRAINT "collection_payments_obligation_id_household_obligations_id_fk" FOREIGN KEY ("obligation_id") REFERENCES "public"."household_obligations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "collection_payments" ADD CONSTRAINT "collection_payments_batch_id_collection_payment_batches_id_fk" FOREIGN KEY ("batch_id") REFERENCES "public"."collection_payment_batches"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "collection_payments" ADD CONSTRAINT "collection_payments_recorded_by_users_id_fk" FOREIGN KEY ("recorded_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "collection_payments" ADD CONSTRAINT "collection_payments_voided_by_users_id_fk" FOREIGN KEY ("voided_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "collection_submissions" ADD CONSTRAINT "collection_submissions_collection_period_id_collection_periods_id_fk" FOREIGN KEY ("collection_period_id") REFERENCES "public"."collection_periods"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "collection_submissions" ADD CONSTRAINT "collection_submissions_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "collection_submissions" ADD CONSTRAINT "collection_submissions_submitted_by_users_id_fk" FOREIGN KEY ("submitted_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "collection_submissions" ADD CONSTRAINT "collection_submissions_reviewed_by_users_id_fk" FOREIGN KEY ("reviewed_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "audit_logs_entity_idx" ON "audit_logs" USING btree ("entity_type","entity_id");--> statement-breakpoint
CREATE INDEX "audit_logs_actor_idx" ON "audit_logs" USING btree ("actor_id");--> statement-breakpoint
CREATE INDEX "audit_logs_created_at_idx" ON "audit_logs" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "audit_logs_action_idx" ON "audit_logs" USING btree ("action");--> statement-breakpoint
CREATE INDEX "collection_payment_batches_period_idx" ON "collection_payment_batches" USING btree ("collection_period_id");--> statement-breakpoint
CREATE INDEX "collection_payment_batches_actor_idx" ON "collection_payment_batches" USING btree ("recorded_by");--> statement-breakpoint
CREATE INDEX "collection_payment_batches_created_at_idx" ON "collection_payment_batches" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "collection_payments_obligation_idx" ON "collection_payments" USING btree ("obligation_id");--> statement-breakpoint
CREATE INDEX "collection_payments_batch_idx" ON "collection_payments" USING btree ("batch_id");--> statement-breakpoint
CREATE INDEX "collection_payments_recorded_by_idx" ON "collection_payments" USING btree ("recorded_by");--> statement-breakpoint
CREATE INDEX "collection_payments_voided_by_idx" ON "collection_payments" USING btree ("voided_by");--> statement-breakpoint
CREATE INDEX "collection_payments_created_at_idx" ON "collection_payments" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "collection_submissions_status_idx" ON "collection_submissions" USING btree ("status");--> statement-breakpoint
CREATE INDEX "collection_submissions_submitted_by_idx" ON "collection_submissions" USING btree ("submitted_by");--> statement-breakpoint
CREATE INDEX "collection_submissions_reviewed_by_idx" ON "collection_submissions" USING btree ("reviewed_by");--> statement-breakpoint
CREATE INDEX "collection_submissions_created_at_idx" ON "collection_submissions" USING btree ("created_at");