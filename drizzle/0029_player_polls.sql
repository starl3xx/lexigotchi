CREATE TABLE "player_poll_votes" (
	"poll_id" integer NOT NULL,
	"account" text NOT NULL,
	"option_idx" integer NOT NULL,
	"verified_via" text NOT NULL,
	"voted_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "player_poll_votes_poll_id_account_pk" PRIMARY KEY("poll_id","account")
);
--> statement-breakpoint
CREATE TABLE "player_polls" (
	"id" serial PRIMARY KEY NOT NULL,
	"chain_id" integer NOT NULL,
	"title" text NOT NULL,
	"kind" text NOT NULL,
	"options" jsonb NOT NULL,
	"closes_at" timestamp with time zone NOT NULL,
	"closed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" text
);
--> statement-breakpoint
ALTER TABLE "player_poll_votes" ADD CONSTRAINT "player_poll_votes_poll_id_player_polls_id_fk" FOREIGN KEY ("poll_id") REFERENCES "public"."player_polls"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "player_poll_votes_poll_idx" ON "player_poll_votes" USING btree ("poll_id");--> statement-breakpoint
CREATE INDEX "player_polls_chain_closes_idx" ON "player_polls" USING btree ("chain_id","closes_at");