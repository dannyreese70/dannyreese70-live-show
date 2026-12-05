-- Track unpaid-sponsorship reminder emails. Safe to retry.
ALTER TABLE sponsors ADD COLUMN reminder_count INTEGER DEFAULT 0;
ALTER TABLE sponsors ADD COLUMN last_reminder_ms INTEGER;
