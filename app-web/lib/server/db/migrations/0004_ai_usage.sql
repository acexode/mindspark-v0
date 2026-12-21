CREATE TABLE "ai_reply_cache" (
	"key" text PRIMARY KEY NOT NULL,
	"feature" text NOT NULL,
	"prompt_version" text NOT NULL,
	"source" text NOT NULL,
	"reply" text NOT NULL,
	"hits" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ai_usage" (
	"day" text NOT NULL,
	"profile_id" text NOT NULL,
	"feature" text NOT NULL,
	"calls" integer DEFAULT 0 NOT NULL,
	"input_tokens" bigint DEFAULT 0 NOT NULL,
	"output_tokens" bigint DEFAULT 0 NOT NULL,
	"cost_micros" bigint DEFAULT 0 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ai_usage_day_profile_id_feature_pk" PRIMARY KEY("day","profile_id","feature")
);
--> statement-breakpoint
CREATE INDEX "ai_reply_cache_created_idx" ON "ai_reply_cache" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "ai_usage_day_idx" ON "ai_usage" USING btree ("day");