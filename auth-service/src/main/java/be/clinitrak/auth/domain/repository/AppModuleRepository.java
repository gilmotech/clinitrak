package be.clinitrak.auth.domain.repository;

import be.clinitrak.auth.domain.entity.AppModule;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

/** Repository JPA du catalogue de modules. */
@Repository
public interface AppModuleRepository extends JpaRepository<AppModule, UUID> {

    /** @return tous les modules, triés pour l'affichage */
    List<AppModule> findAllByOrderByDisplayOrderAscCodeAsc();

    /**
     * Recherche un module par code.
     *
     * @param code code du module
     * @return le module s'il existe
     */
    Optional<AppModule> findByCode(String code);
}
