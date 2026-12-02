CREATE TABLE "word_wishes" (
	"profile" text NOT NULL,
	"word" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "word_wishes_profile_word_pk" PRIMARY KEY("profile","word")
);
--> statement-breakpoint
CREATE INDEX "word_wishes_word_idx" ON "word_wishes" USING btree ("word");