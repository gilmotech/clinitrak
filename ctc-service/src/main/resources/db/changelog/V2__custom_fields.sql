-- ============================================================
-- CliniTrak — V2 : champs configurables (chantier 5)
-- Table des définitions (module custom-fields) + valeurs JSONB sur le dossier CTC d'une étude.
-- La table field_definitions est livrée par la bibliothèque custom-fields
-- (classpath:db/changelog/custom-fields/field_definitions.sql, incluse par le master) ;
-- ce fichier ne porte que la colonne de valeurs de l'objet.
-- ============================================================
ALTER TABLE ctc_sponsor_studies ADD COLUMN IF NOT EXISTS custom_fields JSONB NOT NULL DEFAULT '{}'::jsonb;
CREATE INDEX IF NOT EXISTS idx_ctc_sponsor_studies_custom_fields ON ctc_sponsor_studies USING GIN (custom_fields);
