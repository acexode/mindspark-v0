CREATE TABLE "viva_sessions" (
	"profile_id" text NOT NULL,
	"id" text NOT NULL,
	"data" jsonb NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "viva_sessions_profile_id_id_pk" PRIMARY KEY("profile_id","id")
);
--> statement-breakpoint
CREATE INDEX "viva_sessions_created_idx" ON "viva_sessions" USING btree ("profile_id","created_at");