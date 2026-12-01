-- CreateEnum
CREATE TYPE "Role" AS ENUM ('MANAGER', 'REP');

-- CreateEnum
CREATE TYPE "DealStage" AS ENUM ('NEW', 'QUALIFIED', 'PROPOSAL', 'NEGOTIATION', 'WON', 'LOST');

-- CreateEnum
CREATE TYPE "DealEventType" AS ENUM ('CREATED', 'DETAILS_UPDATED', 'STAGE_CHANGED', 'REOPENED', 'OWNER_CHANGED', 'COLLABORATOR_ADDED', 'COLLABORATOR_REMOVED', 'NOTE_ADDED', 'ALERT_DISMISSED', 'DELETED');

-- CreateTable
CREATE TABLE "users" (
    "id" UUID NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "email" VARCHAR(254) NOT NULL,
    "password_hash" TEXT NOT NULL,
    "role" "Role" NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "companies" (
    "id" UUID NOT NULL,
    "name" VARCHAR(200) NOT NULL,
    "industry" VARCHAR(100) NOT NULL,
    "website" VARCHAR(300),
    "owner_id" UUID NOT NULL,
    "archived_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "companies_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "deals" (
    "id" UUID NOT NULL,
    "company_id" UUID NOT NULL,
    "title" VARCHAR(200) NOT NULL,
    "value" DECIMAL(14,2) NOT NULL,
    "expected_close_date" DATE NOT NULL,
    "owner_id" UUID NOT NULL,
    "stage" "DealStage" NOT NULL DEFAULT 'NEW',
    "previous_stage" "DealStage",
    "closed_at" TIMESTAMPTZ(3),
    "alert_dismissed_for_date" DATE,
    "deleted_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "deals_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "deal_collaborators" (
    "deal_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "added_by_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "deal_collaborators_pkey" PRIMARY KEY ("deal_id","user_id")
);

-- CreateTable
CREATE TABLE "deal_events" (
    "id" BIGSERIAL NOT NULL,
    "deal_id" UUID NOT NULL,
    "actor_id" UUID NOT NULL,
    "type" "DealEventType" NOT NULL,
    "from_stage" "DealStage",
    "to_stage" "DealStage",
    "reason" VARCHAR(500),
    "from_owner_id" UUID,
    "to_owner_id" UUID,
    "subject_user_id" UUID,
    "note" VARCHAR(2000),
    "metadata" JSONB,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "deal_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE INDEX "companies_owner_id_idx" ON "companies"("owner_id");

-- CreateIndex
CREATE INDEX "companies_archived_at_name_idx" ON "companies"("archived_at", "name");

-- CreateIndex
CREATE INDEX "deals_company_id_idx" ON "deals"("company_id");

-- CreateIndex
CREATE INDEX "deals_owner_id_stage_idx" ON "deals"("owner_id", "stage");

-- CreateIndex
CREATE INDEX "deals_stage_expected_close_date_idx" ON "deals"("stage", "expected_close_date");

-- CreateIndex
CREATE INDEX "deals_updated_at_idx" ON "deals"("updated_at");

-- CreateIndex
CREATE INDEX "deals_closed_at_idx" ON "deals"("closed_at");

-- CreateIndex
CREATE INDEX "deal_collaborators_user_id_idx" ON "deal_collaborators"("user_id");

-- CreateIndex
CREATE INDEX "deal_events_deal_id_id_idx" ON "deal_events"("deal_id", "id");

-- AddForeignKey
ALTER TABLE "companies" ADD CONSTRAINT "companies_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deals" ADD CONSTRAINT "deals_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deals" ADD CONSTRAINT "deals_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deal_collaborators" ADD CONSTRAINT "deal_collaborators_deal_id_fkey" FOREIGN KEY ("deal_id") REFERENCES "deals"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deal_collaborators" ADD CONSTRAINT "deal_collaborators_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deal_collaborators" ADD CONSTRAINT "deal_collaborators_added_by_id_fkey" FOREIGN KEY ("added_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deal_events" ADD CONSTRAINT "deal_events_deal_id_fkey" FOREIGN KEY ("deal_id") REFERENCES "deals"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deal_events" ADD CONSTRAINT "deal_events_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deal_events" ADD CONSTRAINT "deal_events_from_owner_id_fkey" FOREIGN KEY ("from_owner_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deal_events" ADD CONSTRAINT "deal_events_to_owner_id_fkey" FOREIGN KEY ("to_owner_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deal_events" ADD CONSTRAINT "deal_events_subject_user_id_fkey" FOREIGN KEY ("subject_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- ============================================================================
-- Hand-written additions (Prisma's schema language cannot express these).
-- ============================================================================

-- Money: a deal is worth something.
ALTER TABLE "deals" ADD CONSTRAINT "deals_value_positive" CHECK ("value" > 0);

-- closed_at is set exactly when the deal is Won or Lost.
ALTER TABLE "deals" ADD CONSTRAINT "deals_closed_at_matches_stage"
  CHECK (("stage" IN ('WON', 'LOST')) = ("closed_at" IS NOT NULL));

-- A closed deal must remember where it closed from, or a reopen would have nowhere to go.
ALTER TABLE "deals" ADD CONSTRAINT "deals_closed_has_previous_stage"
  CHECK ("stage" NOT IN ('WON', 'LOST') OR "previous_stage" IN ('NEW', 'QUALIFIED', 'PROPOSAL', 'NEGOTIATION'));

-- Emails are stored lower-case so the unique index is effectively case-insensitive.
ALTER TABLE "users" ADD CONSTRAINT "users_email_lowercase" CHECK ("email" = lower("email"));

-- Event rows must carry the fields their type is about.
ALTER TABLE "deal_events" ADD CONSTRAINT "deal_events_shape" CHECK (
  CASE "type"
    WHEN 'STAGE_CHANGED' THEN "from_stage" IS NOT NULL AND "to_stage" IS NOT NULL
    WHEN 'REOPENED'      THEN "from_stage" IS NOT NULL AND "to_stage" IS NOT NULL
    WHEN 'OWNER_CHANGED' THEN "from_owner_id" IS NOT NULL AND "to_owner_id" IS NOT NULL
    WHEN 'NOTE_ADDED'    THEN "note" IS NOT NULL
    WHEN 'COLLABORATOR_ADDED'   THEN "subject_user_id" IS NOT NULL
    WHEN 'COLLABORATOR_REMOVED' THEN "subject_user_id" IS NOT NULL
    ELSE TRUE
  END
);

-- The audit log is append-only. Any UPDATE or DELETE, from the app or from a
-- stray script, fails. (TRUNCATE is left to the table owner for test resets;
-- in production the app's role should not be the table owner. See docs/schema.md.)
CREATE FUNCTION deal_events_reject_change() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'deal_events is append-only: % is not allowed', TG_OP
    USING ERRCODE = 'insufficient_privilege';
END;
$$;

CREATE TRIGGER deal_events_append_only
  BEFORE UPDATE OR DELETE ON "deal_events"
  FOR EACH ROW EXECUTE FUNCTION deal_events_reject_change();
