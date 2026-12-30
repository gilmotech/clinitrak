-- Unicité par tenant (et non globale) : le numéro CE est généré par tenant
-- (2026/0001 pour chaque tenant) et un tenant peut surcharger un modèle global
-- de même code. Les contraintes globales de V1 faisaient échouer le deuxième tenant.

ALTER TABLE ethics_reviews DROP CONSTRAINT IF EXISTS ethics_reviews_ethics_number_key;
ALTER TABLE ethics_reviews
    ADD CONSTRAINT uk_ethics_reviews_tenant_number UNIQUE (tenant_id, ethics_number);

ALTER TABLE correspondence_templates DROP CONSTRAINT IF EXISTS correspondence_templates_template_code_key;
CREATE UNIQUE INDEX uk_templates_tenant_code
    ON correspondence_templates (COALESCE(tenant_id, '00000000-0000-0000-0000-000000000000'::uuid), template_code);
