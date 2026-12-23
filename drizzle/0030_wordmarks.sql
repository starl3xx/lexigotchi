CREATE TABLE "player_card_prefs" (
	"account" text PRIMARY KEY NOT NULL,
	"pinned_wordmark" text,
	"show_x" boolean DEFAULT true NOT NULL,
	"show_farcaster" boolean DEFAULT true NOT NULL,
	"show_telegram" boolean DEFAULT false NOT NULL,
	"wake_streak" integer DEFAULT 0 NOT NULL,
	"best_wake_streak" integer DEFAULT 0 NOT NULL,
	"last_wake_day" integer,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "player_wordmarks" (
	"chain_id" integer NOT NULL,
	"account" text NOT NULL,
	"wordmark_id" text NOT NULL,
	"tier" integer DEFAULT 1 NOT NULL,
	"unlocked_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"mint_tx_hash" text,
	CONSTRAINT "player_wordmarks_chain_id_account_wordmark_id_pk" PRIMARY KEY("chain_id","account","wordmark_id")
);
--> statement-breakpoint
CREATE INDEX "player_wordmarks_account_idx" ON "player_wordmarks" USING btree ("chain_id","account");