CREATE TABLE "school_notice_reads" (
	"school_id" text NOT NULL,
	"notice_id" text NOT NULL,
	"profile_id" text NOT NULL,
	"read_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "school_notice_reads_notice_id_profile_id_pk" PRIMARY KEY("notice_id","profile_id")
);
--> statement-breakpoint
CREATE TABLE "school_notices" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"title" text NOT NULL,
	"body" text NOT NULL,
	"audience" jsonb NOT NULL,
	"by_name" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"withdrawn_at" timestamp with time zone,
	CONSTRAINT "school_notices_in_school" UNIQUE("school_id","id")
);
--> statement-breakpoint
CREATE TABLE "school_registers" (
	"school_id" text NOT NULL,
	"class_id" text NOT NULL,
	"day" text NOT NULL,
	"marks" jsonb NOT NULL,
	"taken_by" text NOT NULL,
	"taken_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "school_registers_class_id_day_pk" PRIMARY KEY("class_id","day")
);
--> statement-breakpoint
CREATE TABLE "school_report_cards" (
	"school_id" text NOT NULL,
	"sheet_id" text NOT NULL,
	"student_id" text NOT NULL,
	"notes" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"card" jsonb,
	CONSTRAINT "school_report_cards_sheet_id_student_id_pk" PRIMARY KEY("sheet_id","student_id")
);
--> statement-breakpoint
CREATE TABLE "school_result_sheets" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"class_id" text NOT NULL,
	"year" text NOT NULL,
	"term" integer NOT NULL,
	"scheme" jsonb NOT NULL,
	"status" text DEFAULT 'open' NOT NULL,
	"handed_in" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"next_term_starts" text,
	"approved_at" timestamp with time zone,
	"approved_by" text,
	"published_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "school_result_sheets_in_school" UNIQUE("school_id","id")
);
--> statement-breakpoint
CREATE TABLE "school_scores" (
	"school_id" text NOT NULL,
	"sheet_id" text NOT NULL,
	"subject_key" text NOT NULL,
	"student_id" text NOT NULL,
	"marks" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "school_scores_sheet_id_subject_key_student_id_pk" PRIMARY KEY("sheet_id","subject_key","student_id")
);
--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "schemes" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "school_notice_reads" ADD CONSTRAINT "school_notice_reads_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "school_notice_reads" ADD CONSTRAINT "school_notice_reads_notice_fk" FOREIGN KEY ("school_id","notice_id") REFERENCES "public"."school_notices"("school_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "school_notices" ADD CONSTRAINT "school_notices_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "school_registers" ADD CONSTRAINT "school_registers_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "school_registers" ADD CONSTRAINT "school_registers_class_fk" FOREIGN KEY ("school_id","class_id") REFERENCES "public"."school_classes"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "school_report_cards" ADD CONSTRAINT "school_report_cards_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "school_report_cards" ADD CONSTRAINT "school_report_cards_sheet_fk" FOREIGN KEY ("school_id","sheet_id") REFERENCES "public"."school_result_sheets"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "school_report_cards" ADD CONSTRAINT "school_report_cards_student_fk" FOREIGN KEY ("school_id","student_id") REFERENCES "public"."school_students"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "school_result_sheets" ADD CONSTRAINT "school_result_sheets_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "school_result_sheets" ADD CONSTRAINT "school_result_sheets_class_fk" FOREIGN KEY ("school_id","class_id") REFERENCES "public"."school_classes"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "school_scores" ADD CONSTRAINT "school_scores_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "school_scores" ADD CONSTRAINT "school_scores_sheet_fk" FOREIGN KEY ("school_id","sheet_id") REFERENCES "public"."school_result_sheets"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "school_scores" ADD CONSTRAINT "school_scores_student_fk" FOREIGN KEY ("school_id","student_id") REFERENCES "public"."school_students"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "school_notice_reads_profile_idx" ON "school_notice_reads" USING btree ("profile_id");--> statement-breakpoint
CREATE INDEX "school_notices_school_idx" ON "school_notices" USING btree ("school_id","created_at");--> statement-breakpoint
CREATE INDEX "school_registers_day_idx" ON "school_registers" USING btree ("school_id","day");--> statement-breakpoint
CREATE INDEX "school_report_cards_student_idx" ON "school_report_cards" USING btree ("student_id");--> statement-breakpoint
CREATE UNIQUE INDEX "school_result_sheets_once" ON "school_result_sheets" USING btree ("class_id","year","term");--> statement-breakpoint
CREATE INDEX "school_result_sheets_term_idx" ON "school_result_sheets" USING btree ("school_id","year","term");--> statement-breakpoint
CREATE INDEX "school_scores_student_idx" ON "school_scores" USING btree ("student_id");