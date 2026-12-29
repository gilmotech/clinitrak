# Notification Service API

Notifications dans l'application (liste, non-lues, SSE) et e-mails (modèles Thymeleaf `templates/email/`).
Préfixe `/api/v1/notifications` ; socle toujours accessible (non soumis à un module vendable).

| Méthode | Chemin | Rôle | Effet |
|---|---|---|---|
| POST | `/send` | SUPER_ADMIN, ADMIN_TENANT, SERVICE_BATCH, SERVICE_AUTH | Crée la notification, envoie l'e-mail, pousse en SSE (201) |
| GET | `/my` | authentifié | Mes notifications (`page`, `size` ≤ 100) |
| GET | `/unread-count` | authentifié | `{ "count": n }` |
| PATCH | `/{id}/read` · `/read-all` | authentifié | Marquer lue(s) |
| GET | `/stream` | **authentifié** | Flux SSE de l'utilisateur du jeton |

## Règles (audit)

- **Identité de l'utilisateur** (bug bloquant corrigé) : `/my`, `/unread-count`, `/read` et le flux calculaient
  l'identifiant du destinataire en hachant l'**e-mail** du jeton, alors que les services émetteurs (batch, auth)
  adressent l'identifiant réel de l'utilisateur : **aucune notification envoyée par un service n'était lisible**. L'identifiant vient
  maintenant du claim `userId` du JWT ; un jeton sans ce claim (jeton de service) reçoit 403 sur ces routes.
- **Flux SSE** (faille corrigée) : `/stream` était public et prenait `?userId=` : n'importe qui pouvait écouter les
  notifications de n'importe quel utilisateur. Il exige maintenant un jeton et ignore tout paramètre. **Conséquence pour
  le frontend** : `EventSource` ne sait pas envoyer d'en-tête `Authorization` ; utiliser un client SSE par `fetch`
  (ex. `@microsoft/fetch-event-source`) avec le jeton.
- **Tenant d'envoi** : le tenant enregistré est celui du jeton de l'appelant ; seul SUPER_ADMIN peut en désigner un
  autre (403 sinon). Avant, un ADMIN_TENANT pouvait enregistrer n'importe quel tenant.
- **État de l'e-mail** : `emailSent` reflète désormais le résultat réel. Avant, la reprise après échec renvoyait
  « succès » et l'envoi « asynchrone » ne l'était pas (appel interne à la même classe) ; le statut était reporté sur
  la première notification du même sujet. L'envoi est synchrone avec 3 reprises (2 s, 4 s), puis la notification reste
  enregistrée avec `emailSent = false`.
- **Modèles** : `templateName` explicite doit exister et respecter `[a-z0-9-]` (400 sinon). Sans nom, le modèle est
  déduit du type ; un type **sans modèle** (`MEETING_REMINDER`, `TASK_ASSIGNED`) ne produit qu'une notification
  dans l'application.
- Adresses e-mail retirées des journaux ; rôle insuffisant → 403 (avant : 500) ; « tout marquer lu » en une requête ;
  registre SSE thread-safe.

## Chemin ouvert au clic (`targetUrl`)

`NotificationResponse.targetUrl` : chemin interne de l'application (commence par `/`, jamais une URL absolue ni `//` ni `\`), ou absent. Il est fourni à la création par `SendNotificationRequest.targetUrl` (facultatif, 300 caractères au plus, validé). Les jobs de batch-service renseignent `/studies` (rapport annuel), `/billing` (brouillons de factures, export comptable) et `/pharmacy` (alertes de stock).

## Limites connues

- L'e-mail bloque la requête d'envoi pendant les reprises (jusqu'à ~6 s) : un envoi massif devrait passer par une file.
- Le destinataire n'est pas vérifié comme appartenant au tenant de l'appelant (pas d'annuaire ici).
- Pas de préférences utilisateur (désactiver l'e-mail), pas d'historique de remise, pas de modèles `MEETING_REMINDER` /
  `TASK_ASSIGNED`. Le SSE est en mémoire : une seule instance du service.
- Nécessite un serveur SMTP (MailHog en dev) : envoi réel non vérifié ici (pas de Docker).
