-- Location and service area for show sponsors. Safe to retry: each ADD is a no-op if the column exists (applied one-at-a-time from ensureSponsorTable / wrangler).
ALTER TABLE sponsors ADD COLUMN business_location TEXT;
ALTER TABLE sponsors ADD COLUMN service_area TEXT;
ALTER TABLE sponsors ADD COLUMN is_online INTEGER DEFAULT 0;
