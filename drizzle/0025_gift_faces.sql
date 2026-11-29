CREATE TABLE "gift_faces" (
	"chain_id" integer NOT NULL,
	"account" text NOT NULL,
	"face" text NOT NULL,
	"note_id" text NOT NULL,
	"at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "gift_faces_chain_id_account_face_pk" PRIMARY KEY("chain_id","account","face")
);
