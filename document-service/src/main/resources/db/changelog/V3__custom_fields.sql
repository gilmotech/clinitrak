-- ============================================================
-- CliniTrak — V3_ : champs configurables (JSONB) sur d'autres objets du service
-- ============================================================
-- La table field_definitions est livrée par la bibliothèque custom-fields
-- (classpath:db/changelog/custom-fields/field_definitions.sql, incluse par le master) ;
-- ce fichier ne porte que la colonne de valeurs de l'objet.
-- ============================================================
ALTER TABLE documents ADD COLUMN IF NOT EXISTS custom_fields JSONB NOT NULL DEFAULT '{}'::jsonb;
CREATE INDEX IF NOT EXISTS idx_documents_custom_fields ON documents USING GIN (custom_fields);
