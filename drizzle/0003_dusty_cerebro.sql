ALTER TABLE "recognitions" ADD COLUMN "kind" text DEFAULT 'recognition' NOT NULL;--> statement-breakpoint
ALTER TABLE "recognitions" ADD COLUMN "period" text DEFAULT '' NOT NULL;