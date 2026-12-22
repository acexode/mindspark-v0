CREATE TABLE "boards" (
	"profile_id" text NOT NULL,
	"id" text NOT NULL,
	"data" jsonb NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "boards_profile_id_id_pk" PRIMARY KEY("profile_id","id")
);
