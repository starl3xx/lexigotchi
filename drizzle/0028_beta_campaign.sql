CREATE TABLE "beta_campaign_progress" (
	"chain_id" integer NOT NULL,
	"account" text NOT NULL,
	"verified_at" timestamp with time zone,
	"verified_via" text,
	"opened_pack_at" timestamp with time zone,
	"rolled_letter_at" timestamp with time zone,
	"spelled_word_at" timestamp with time zone,
	"woke_word_at" timestamp with time zone,
	"tried_room_at" timestamp with time zone,
	"tried_room_via" text,
	"shared_at" timestamp with time zone,
	"shared_via" text,
	"share_proof" text,
	"reach_at" timestamp with time zone,
	"reach_via" text,
	"completed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "beta_campaign_progress_chain_id_account_pk" PRIMARY KEY("chain_id","account")
);
--> statement-breakpoint
CREATE INDEX "beta_campaign_completed_idx" ON "beta_campaign_progress" USING btree ("chain_id","completed_at");