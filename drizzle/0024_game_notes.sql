CREATE TABLE "game_notes" (
	"id" serial PRIMARY KEY NOT NULL,
	"chain_id" integer NOT NULL,
	"build" text NOT NULL,
	"audience" text NOT NULL,
	"kind" text NOT NULL,
	"note_id" text NOT NULL,
	"title" text NOT NULL,
	"body" text NOT NULL,
	"link" text,
	"attach" jsonb,
	"at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX "game_notes_once" ON "game_notes" USING btree ("chain_id","build","audience","note_id");--> statement-breakpoint
CREATE INDEX "game_notes_by_reader" ON "game_notes" USING btree ("chain_id","build","audience","at");