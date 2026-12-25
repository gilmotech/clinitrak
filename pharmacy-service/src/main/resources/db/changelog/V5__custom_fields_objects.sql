-- ============================================================
-- CliniTrak — V5_ : champs configurables (JSONB) sur d'autres objets du service
-- ============================================================
ALTER TABLE pharmacy_dispensations ADD COLUMN custom_fields JSONB NOT NULL DEFAULT '{}'::jsonb;
CREATE INDEX idx_pharmacy_dispensations_custom_fields ON pharmacy_dispensations USING GIN (custom_fields);
ALTER TABLE pharmacy_stocks ADD COLUMN custom_fields JSONB NOT NULL DEFAULT '{}'::jsonb;
CREATE INDEX idx_pharmacy_stocks_custom_fields ON pharmacy_stocks USING GIN (custom_fields);
