CREATE TABLE "access_log" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text,
	"about_id" text,
	"actor_id" text NOT NULL,
	"actor_name" text NOT NULL,
	"action" text NOT NULL,
	"said" text NOT NULL,
	"at" timestamp with time zone DEFAULT now() NOT NULL,
	"seen_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "guardians" (
	"adult_id" text NOT NULL,
	"child_id" text NOT NULL,
	"via" text NOT NULL,
	"shares" jsonb,
	"consent" jsonb,
	"linked_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "guardians_adult_id_child_id_pk" PRIMARY KEY("adult_id","child_id")
);
--> statement-breakpoint
CREATE TABLE "invite_codes" (
	"id" text PRIMARY KEY NOT NULL,
	"kind" text NOT NULL,
	"code_hash" text NOT NULL,
	"school_id" text,
	"child_id" text,
	"grant" jsonb NOT NULL,
	"created_by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"used_at" timestamp with time zone,
	CONSTRAINT "invite_codes_code_hash_unique" UNIQUE("code_hash")
);
--> statement-breakpoint
CREATE TABLE "school_classes" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"level" text NOT NULL,
	"arm" text DEFAULT '' NOT NULL,
	"class_teacher_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "school_classes_in_school" UNIQUE("school_id","id")
);
--> statement-breakpoint
CREATE TABLE "school_staff" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"profile_id" text,
	"name" text NOT NULL,
	"admin" boolean DEFAULT false NOT NULL,
	"joined_at" timestamp with time zone DEFAULT now() NOT NULL,
	"left_at" timestamp with time zone,
	CONSTRAINT "school_staff_in_school" UNIQUE("school_id","id")
);
--> statement-breakpoint
CREATE TABLE "school_students" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"class_id" text,
	"name" text NOT NULL,
	"admission_no" text,
	"profile_id" text,
	"made_by_school" boolean DEFAULT false NOT NULL,
	"agreed_at" timestamp with time zone,
	"left_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "school_students_in_school" UNIQUE("school_id","id")
);
--> statement-breakpoint
CREATE TABLE "school_teaching" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"class_id" text NOT NULL,
	"subject_key" text NOT NULL,
	"staff_id" text,
	"room_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "school_teaching_room_id_unique" UNIQUE("room_id")
);
--> statement-breakpoint
CREATE TABLE "schools" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"country" text NOT NULL,
	"region" text NOT NULL,
	"town" text NOT NULL,
	"phone" text NOT NULL,
	"status" text DEFAULT 'waiting' NOT NULL,
	"subjects" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"calendar" jsonb,
	"logo" text,
	"setup" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"decided_at" timestamp with time zone,
	"decided_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "auth_users" ADD COLUMN "temporary_password" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "access_log" ADD CONSTRAINT "access_log_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invite_codes" ADD CONSTRAINT "invite_codes_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "school_classes" ADD CONSTRAINT "school_classes_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "school_classes" ADD CONSTRAINT "school_classes_teacher_fk" FOREIGN KEY ("school_id","class_teacher_id") REFERENCES "public"."school_staff"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "school_staff" ADD CONSTRAINT "school_staff_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "school_students" ADD CONSTRAINT "school_students_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "school_students" ADD CONSTRAINT "school_students_class_fk" FOREIGN KEY ("school_id","class_id") REFERENCES "public"."school_classes"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "school_teaching" ADD CONSTRAINT "school_teaching_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "school_teaching" ADD CONSTRAINT "school_teaching_class_fk" FOREIGN KEY ("school_id","class_id") REFERENCES "public"."school_classes"("school_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "school_teaching" ADD CONSTRAINT "school_teaching_staff_fk" FOREIGN KEY ("school_id","staff_id") REFERENCES "public"."school_staff"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "access_log_school_idx" ON "access_log" USING btree ("school_id","at");--> statement-breakpoint
CREATE INDEX "access_log_about_idx" ON "access_log" USING btree ("about_id","at");--> statement-breakpoint
CREATE INDEX "guardians_child_idx" ON "guardians" USING btree ("child_id");--> statement-breakpoint
CREATE INDEX "invite_codes_school_idx" ON "invite_codes" USING btree ("school_id","kind");--> statement-breakpoint
CREATE INDEX "invite_codes_child_idx" ON "invite_codes" USING btree ("child_id");--> statement-breakpoint
CREATE INDEX "invite_codes_expires_idx" ON "invite_codes" USING btree ("expires_at");--> statement-breakpoint
CREATE UNIQUE INDEX "school_classes_name" ON "school_classes" USING btree ("school_id","level",lower("arm"));--> statement-breakpoint
CREATE UNIQUE INDEX "school_staff_person" ON "school_staff" USING btree ("school_id","profile_id");--> statement-breakpoint
CREATE INDEX "school_staff_profile_idx" ON "school_staff" USING btree ("profile_id");--> statement-breakpoint
CREATE UNIQUE INDEX "school_students_person" ON "school_students" USING btree ("school_id","profile_id");--> statement-breakpoint
CREATE UNIQUE INDEX "school_students_admission" ON "school_students" USING btree ("school_id",lower("admission_no"));--> statement-breakpoint
CREATE INDEX "school_students_class_idx" ON "school_students" USING btree ("class_id");--> statement-breakpoint
CREATE INDEX "school_students_profile_idx" ON "school_students" USING btree ("profile_id");--> statement-breakpoint
CREATE UNIQUE INDEX "school_teaching_once" ON "school_teaching" USING btree ("class_id","subject_key");--> statement-breakpoint
CREATE INDEX "school_teaching_staff_idx" ON "school_teaching" USING btree ("staff_id");--> statement-breakpoint
CREATE INDEX "schools_status_idx" ON "schools" USING btree ("status","created_at");