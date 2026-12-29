package be.clinitrak.auth.mapper;

import be.clinitrak.auth.domain.entity.AppModule;
import be.clinitrak.auth.domain.entity.TenantModule;
import be.clinitrak.auth.dto.ModuleResponse;
import be.clinitrak.auth.dto.TenantModuleResponse;
import org.mapstruct.Mapper;
import org.mapstruct.Mapping;

/** Mapper MapStruct des modules et droits. */
@Mapper(componentModel = "spring")
public interface ModuleMapper {

    /**
     * @param module entité catalogue
     * @return DTO du module
     */
    ModuleResponse toResponse(AppModule module);

    /**
     * @param entitlement droit du tenant
     * @param moduleName  nom d'affichage du module
     * @param effective   utilisable aujourd'hui
     * @return DTO du droit
     */
    @Mapping(target = "moduleCode", source = "entitlement.moduleCode")
    @Mapping(target = "active", source = "entitlement.active")
    @Mapping(target = "startDate", source = "entitlement.startDate")
    @Mapping(target = "endDate", source = "entitlement.endDate")
    @Mapping(target = "options", source = "entitlement.options")
    TenantModuleResponse toResponse(TenantModule entitlement, String moduleName, boolean effective);
}
