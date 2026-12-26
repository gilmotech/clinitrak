-- ============================================================
-- CliniTrak — V4_ : champs configurables (JSONB) sur d'autres objets du service
-- ============================================================
ALTER TABLE ctc_financial_contracts ADD COLUMN custom_fields JSONB NOT NULL DEFAULT '{}'::jsonb;
CREATE INDEX idx_ctc_financial_contracts_custom_fields ON ctc_financial_contracts USING GIN (custom_fields);
ALTER TABLE ctc_desk_requests ADD COLUMN custom_fields JSONB NOT NULL DEFAULT '{}'::jsonb;
CREATE INDEX idx_ctc_desk_requests_custom_fields ON ctc_desk_requests USING GIN (custom_fields);
ALTER TABLE ctc_monitoring_visits ADD COLUMN custom_fields JSONB NOT NULL DEFAULT '{}'::jsonb;
CREATE INDEX idx_ctc_monitoring_visits_custom_fields ON ctc_monitoring_visits USING GIN (custom_fields);
ALTER TABLE ctc_quality_events ADD COLUMN custom_fields JSONB NOT NULL DEFAULT '{}'::jsonb;
CREATE INDEX idx_ctc_quality_events_custom_fields ON ctc_quality_events USING GIN (custom_fields);
ALTER TABLE ctc_statistics_requests ADD COLUMN custom_fields JSONB NOT NULL DEFAULT '{}'::jsonb;
CREATE INDEX idx_ctc_statistics_requests_custom_fields ON ctc_statistics_requests USING GIN (custom_fields);
