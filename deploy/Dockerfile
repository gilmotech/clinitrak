# ============================================================
# CliniTrak — image d'un service (contexte = racine du dépôt)
#   docker build -f deploy/Dockerfile --build-arg SERVICE=auth-service -t clinitrak/auth-service .
# Remplace les Dockerfiles par service, dont le contexte ne pouvait pas inclure le POM parent.
# ============================================================
FROM maven:3.9.11-eclipse-temurin-25 AS builder
ARG SERVICE
WORKDIR /build
COPY . .
RUN test -n "$SERVICE" && mvn -B -q -pl "$SERVICE" -am package -DskipTests

FROM eclipse-temurin:25-jre-alpine AS runtime
ARG SERVICE
LABEL org.opencontainers.image.title="clinitrak-${SERVICE}"
WORKDIR /app
RUN addgroup -S clinitrak && adduser -S clinitrak -G clinitrak \
    && mkdir -p /app/license && chown clinitrak:clinitrak /app/license
USER clinitrak
ENV JAVA_OPTS="-XX:+UseContainerSupport -XX:MaxRAMPercentage=75.0 -XX:+UseG1GC -Djava.security.egd=file:/dev/./urandom"
COPY --from=builder /build/${SERVICE}/target/*.jar app.jar
ENTRYPOINT ["sh", "-c", "exec java $JAVA_OPTS -jar app.jar"]
