-- ============================================================
-- CliniTrak — V2 : champs configurables (JSONB) sur les demandes d'échange (EXCHANGE_REQUEST)
-- Table des définitions (module custom-fields) + valeurs JSONB sur exchange_requests.
-- La table field_definitions est livrée par la bibliothèque custom-fields
-- (classpath:db/changelog/custom-fields/field_definitions.sql, incluse par le master) ;
-- ce fichier ne porte que la colonne de valeurs de l'objet.
-- ============================================================
ALTER TABLE exchange_requests ADD COLUMN IF NOT EXISTS custom_fields JSONB NOT NULL DEFAULT '{}'::jsonb;
CREATE INDEX IF NOT EXISTS idx_exchange_requests_custom_fields ON exchange_requests USING GIN (custom_fields);
