-- Experts du comité, affectations aux avis, participants aux réunions, documents des avis,
-- et lien point d'ordre du jour -> avis.

CREATE TABLE committee_members (
    id               UUID         NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
    tenant_id        UUID         NOT NULL,
    user_id          UUID,
    full_name        VARCHAR(255) NOT NULL,
    email            VARCHAR(255),
    specialty        VARCHAR(255),
    member_role      VARCHAR(30)  NOT NULL DEFAULT 'MEMBER',
    active           BOOLEAN      NOT NULL DEFAULT TRUE,
    created_at       TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    updated_at       TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    created_by       VARCHAR(255),
    updated_by       VARCHAR(255),
    deleted          BOOLEAN     NOT NULL DEFAULT FALSE,
    version          BIGINT
);
CREATE INDEX idx_cm_tenant ON committee_members (tenant_id);
CREATE TRIGGER update_committee_members_updated_at BEFORE UPDATE ON committee_members
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TABLE review_assignments (
    id               UUID        NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
    tenant_id        UUID        NOT NULL,
    review_id        UUID        NOT NULL,
    member_id        UUID        NOT NULL,
    assignment_role  VARCHAR(30) NOT NULL,
    created_at       TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    updated_at       TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    created_by       VARCHAR(255),
    updated_by       VARCHAR(255),
    deleted          BOOLEAN     NOT NULL DEFAULT FALSE,
    version          BIGINT,
    CONSTRAINT fk_ra_review FOREIGN KEY (review_id) REFERENCES ethics_reviews (id),
    CONSTRAINT fk_ra_member FOREIGN KEY (member_id) REFERENCES committee_members (id),
    CONSTRAINT uk_ra_review_member UNIQUE (review_id, member_id)
);
CREATE INDEX idx_ra_tenant ON review_assignments (tenant_id);
CREATE INDEX idx_ra_review ON review_assignments (review_id);
CREATE TRIGGER update_review_assignments_updated_at BEFORE UPDATE ON review_assignments
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TABLE meeting_participants (
    id               UUID        NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
    tenant_id        UUID        NOT NULL,
    meeting_id       UUID        NOT NULL,
    member_id        UUID        NOT NULL,
    present          BOOLEAN,
    created_at       TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    updated_at       TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    created_by       VARCHAR(255),
    updated_by       VARCHAR(255),
    deleted          BOOLEAN     NOT NULL DEFAULT FALSE,
    version          BIGINT,
    CONSTRAINT fk_mp_meeting FOREIGN KEY (meeting_id) REFERENCES meetings (id),
    CONSTRAINT fk_mp_member FOREIGN KEY (member_id) REFERENCES committee_members (id),
    CONSTRAINT uk_mp_meeting_member UNIQUE (meeting_id, member_id)
);
CREATE INDEX idx_mp_tenant ON meeting_participants (tenant_id);
CREATE INDEX idx_mp_meeting ON meeting_participants (meeting_id);
CREATE TRIGGER update_meeting_participants_updated_at BEFORE UPDATE ON meeting_participants
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- Références vers des documents stockés dans document-service (pas de copie ici).
CREATE TABLE review_documents (
    id               UUID         NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
    tenant_id        UUID         NOT NULL,
    review_id        UUID         NOT NULL,
    document_id      UUID         NOT NULL,
    document_kind    VARCHAR(30)  NOT NULL,
    title            VARCHAR(255) NOT NULL,
    created_at       TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    updated_at       TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    created_by       VARCHAR(255),
    updated_by       VARCHAR(255),
    deleted          BOOLEAN     NOT NULL DEFAULT FALSE,
    version          BIGINT,
    CONSTRAINT fk_rd_review FOREIGN KEY (review_id) REFERENCES ethics_reviews (id),
    CONSTRAINT uk_rd_review_document UNIQUE (review_id, document_id)
);
CREATE INDEX idx_rd_tenant ON review_documents (tenant_id);
CREATE INDEX idx_rd_review ON review_documents (review_id);
CREATE TRIGGER update_review_documents_updated_at BEFORE UPDATE ON review_documents
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

ALTER TABLE meeting_agenda_items ADD COLUMN review_id UUID;
ALTER TABLE meeting_agenda_items
    ADD CONSTRAINT fk_mai_review FOREIGN KEY (review_id) REFERENCES ethics_reviews (id);
CREATE INDEX idx_mai_review ON meeting_agenda_items (review_id);
