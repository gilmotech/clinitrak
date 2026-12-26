-- ============================================================
-- CliniTrak — V4 : champs configurables (chantier 5)
-- Table des définitions (module custom-fields) + valeurs JSONB sur l'avis éthique.
-- La table field_definitions est livrée par la bibliothèque custom-fields
-- (classpath:db/changelog/custom-fields/field_definitions.sql, incluse par le master) ;
-- ce fichier ne porte que la colonne de valeurs de l'objet.
-- ============================================================
ALTER TABLE ethics_reviews ADD COLUMN IF NOT EXISTS custom_fields JSONB NOT NULL DEFAULT '{}'::jsonb;
CREATE INDEX IF NOT EXISTS idx_ethics_reviews_custom_fields ON ethics_reviews USING GIN (custom_fields);
