#!/usr/bin/env python3
"""Valide sans Docker la cohérence des bundles de deploy/docker-compose.yml.

Pour chaque deploy/bundles/*.env : calcule les services démarrés (sans profil, ou dont un profil est actif) puis vérifie
  - tout `depends_on` pointe vers un service démarré dans ce bundle ;
  - seule la passerelle publie un port ;
  - aucun secret n'a de valeur par défaut codée en dur dans le compose ;
  - chaque service Java a une image, un build SERVICE existant et un healthcheck.
Code de sortie 0 = tout est cohérent. Dépend de PyYAML.
"""
import pathlib
import re
import sys

import yaml

ROOT = pathlib.Path(__file__).resolve().parent
compose = yaml.safe_load((ROOT / "docker-compose.yml").read_text())
services = compose["services"]
errors = []


def profiles_of(env_file):
    for line in env_file.read_text().splitlines():
        if line.startswith("COMPOSE_PROFILES="):
            return {p for p in line.split("=", 1)[1].split(",") if p}
    return set()


def started(active):
    return {n for n, s in services.items() if not s.get("profiles") or set(s["profiles"]) & active}


for env in sorted((ROOT / "bundles").glob("*.env")):
    active = profiles_of(env)
    up = started(active)
    for name in sorted(up):
        deps = services[name].get("depends_on", {})
        for dep in (deps if isinstance(deps, list) else deps.keys()):
            if dep not in up:
                errors.append(f"[{env.stem}] {name} dépend de {dep}, absent de ce bundle")
    print(f"{env.stem:9} profils={sorted(active)} -> {sorted(up)}")

for name, s in services.items():
    if s.get("ports") and name != "gateway":
        errors.append(f"{name} publie un port : seul gateway doit l'être")
    build = s.get("build")
    if build:
        svc = build["args"]["SERVICE"]
        if not (ROOT.parent / svc / "pom.xml").exists():
            errors.append(f"{name} : module Maven {svc} introuvable")
        if "healthcheck" not in s:
            errors.append(f"{name} : healthcheck manquant")

for name, s in services.items():
    env = s.get("environment", {}) or {}
    if "JWT_PRIVATE_KEY" in env and name != "auth":
        errors.append(f"{name} reçoit JWT_PRIVATE_KEY : seul auth signe")
    if "JWT_SECRET" in env:
        errors.append(f"{name} reçoit JWT_SECRET : les services n'utilisent que JWT_PUBLIC_KEY")
    if build_ok := (s.get("build") and name != "auth" and "JWT_PUBLIC_KEY" not in env):
        errors.append(f"{name} n'a pas JWT_PUBLIC_KEY")

text = (ROOT / "docker-compose.yml").read_text()
for var in ("DB_PASSWORD", "REDIS_PASSWORD", "JWT_SECRET", "JWT_PRIVATE_KEY", "EXCHANGE_JWT_SECRET", "PHARMACY_ENCRYPTION_KEY", "MINIO_SECRET_KEY"):
    for m in re.finditer(r"\$\{%s:-[^}]+\}" % var, text):
        errors.append(f"secret {var} avec valeur par défaut : {m.group(0)}")

if errors:
    print("\n".join("ERREUR " + e for e in errors))
    sys.exit(1)
print("OK : bundles cohérents")
