-- ============================================================
-- CliniTrak — Document Service — V2 : isolation par tenant
-- Avant cette version aucun document n'était rattaché à un tenant : tout utilisateur authentifié pouvait lister,
-- télécharger ou supprimer les documents de n'importe quel établissement.
-- Les documents existants restent à tenant_id NULL : ils deviennent INVISIBLES jusqu'à rattachement explicite, p.ex.
--   UPDATE documents SET tenant_id = '<uuid du tenant propriétaire>' WHERE tenant_id IS NULL;
-- (non fait automatiquement : deviner le tenant exposerait des documents à un mauvais établissement).
-- ============================================================
ALTER TABLE documents ADD COLUMN tenant_id VARCHAR(64);
CREATE INDEX idx_documents_tenant ON documents(tenant_id, study_id);
