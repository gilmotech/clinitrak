# Batch Service

Jobs planifiés (Spring Batch). **Tous désactivés par défaut** ; chacun s'active par variable d'environnement
(`BATCH_JOB_NIGHTLY_REMINDER`, `BATCH_JOB_WEEKLY_REPORT`, `BATCH_JOB_BILLING_DUE`). Les jobs travaillent
**tenant par tenant** : liste des tenants et de leurs modules via auth-service, jeton de service par tenant
(`SERVICE_CLIENT_SECRET`), destinataires par rôle via auth-service ; un tenant sans le module concerné est ignoré.
Un tenant en erreur n'arrête pas les autres, mais le job se termine alors **en échec** (visible dans
`GET /api/v1/batch/jobs/history`), de même si auth-service est indisponible.

| Job | Cron | Module | Effet |
|---|---|---|---|
| `nightlyReminderJob` | 02:00 chaque nuit | `ETHICS` | Rappels de rapports annuels (J-60, J-30, échéance dépassée) aux secrétaires du comité (`ROLE_CE_SECRETARY`) |
| `weeklyReportJob` | lundi 06:00 | `PHARMACY` | Alertes de stock aux pharmaciens (`ROLE_PHARMACIST`) |
| `billingDueJob` | chaque jour 04:00 | `BILLING` + `CTC` | Crée les **brouillons** des échéances de facturation dues (voir ci-dessous) |
| `exportScheduleJob` | chaque jour 04:30 | `BILLING` | Exécute les **envois d'export planifiés** dus (`BATCH_JOB_EXPORT_SCHEDULE`, activé dans le bundle `full`) : par tenant, appelle `POST /api/v1/billing/export-schedules/run-due` avec le jeton de service ; billing décide de ce qui est dû (jamais deux envois réussis le même mois). Un tenant ou un envoi en échec n'arrête pas les autres mais fait échouer le job, et prévient par e-mail (`BILLING_EXPORT_FAILED`, motif court) les utilisateurs du rôle comptable choisi dans les paramètres de facturation — le **même rôle** que pour les brouillons d'échéances ; sans rôle configuré, aucun e-mail. Déclenchement manuel : `exportScheduleJob`. |

## Échéances de facturation (`billingDueJob`)

Remplace l'ancien `monthlyBillingJob` (jamais implémenté). Pour chaque tenant qui a `BILLING` **et** `CTC` : jeton de service du tenant,
`GET /api/v1/ctc/financial-contracts/billable` (contrats `ACTIVE` avec échéancier daté), puis pour chacun
`POST /api/v1/billing/invoices/from-contract/{id}/due` qui crée les brouillons des échéances dues et pas encore facturées.

- **Jamais d'émission automatique** : seuls des brouillons sont créés, à relire puis émettre par la comptabilité.
- Idempotent (échéance déjà couverte = ignorée, index unique en base) : relancer le job est sans risque.
- Un contrat ou un tenant en erreur n'arrête pas les autres, le job se termine en échec (visible dans l'historique).
- **E-mail configurable par le métier** : si des brouillons ont été créés pour un tenant, le job lit ses paramètres de facturation
  (`GET /api/v1/billing/settings`, champ `draftNotificationRole`) et envoie un e-mail (notification-service, type `BILLING_DRAFTS_CREATED`,
  modèle `billing-drafts-created`) à **chaque utilisateur actif du rôle choisi** : `ROLE_CTC_COFI`, `ROLE_CTC_PM` ou `ROLE_ADMIN_TENANT`
  (liste des brouillons : client, montant TTC, 20 lignes maximum puis un résumé). **Par défaut aucun rôle : aucun e-mail.** Le choix se fait
  dans l'écran « Paramètres » de la facturation. Rôle choisi sans utilisateur, ou envoi impossible à tous : le job échoue (visible), les
  brouillons existent quand même. Une boîte partagée (compta@…) n'est pas gérée : notification-service exige un utilisateur destinataire.
- Nouveaux réglages : `CTC_SERVICE_URL`, `BILLING_SERVICE_URL`, `BATCH_JOB_BILLING_DUE` (activé dans le bundle `full`). Le client
  de service `batch-service` doit avoir `ROLE_SERVICE_BATCH` (déjà requis par les autres jobs) ; ctc-service et billing-service
  l'acceptent sur ces deux endpoints.

## Rappels de rapports annuels

Batch ne décide de rien : ethics-service calcule les rappels et batch les envoie.
1. `GET /api/v1/ethics/annual-reports/reminders` (jeton de service du tenant) → rappels non encore envoyés :
   J-60 (échéance dans 31–60 jours), J-30 (0–30 jours), J-0 (dépassée), chacun une seule fois. Un rappel manqué
   (service arrêté) est rattrapé dès que le rapport entre dans la fenêtre suivante.
2. Envoi via notification-service (modèle `annual-report-due`).
3. `POST /api/v1/ethics/annual-reports/{id}/reminders/{J-60|J-30|J-0}` : accusé d'envoi — **seulement si au moins
   un destinataire a reçu le message** ; sinon le rappel sera retenté la nuit suivante et le job échoue (aussi
   quand le tenant n'a aucun secrétaire).
4. ethics-service passe lui-même en `OVERDUE`, chaque jour à 8 h et pour tous les tenants, les rapports `PENDING`
   dont l'échéance est dépassée (`POST /annual-reports/check-due` le déclenche à la demande).

Corrigé : l'ancien traitement n'envoyait rien (simple journal) et ne passait en retard que les rapports dont le
rappel J-60 n'avait pas été marqué — donc presque jamais.

## Configuration

`ETHICS_SERVICE_URL` (ajouté aux compose et à `fix-deploy.sh`), `PHARMACY_SERVICE_URL`, `NOTIFICATION_SERVICE_URL`,
`AUTH_SERVICE_URL`, `SERVICE_CLIENT_SECRET` (jeton de service ; le client `batch-service` doit être déclaré côté
auth-service avec `ROLE_SERVICE_BATCH`).

## Limites connues

- Les destinataires sont les secrétaires du comité : les **investigateurs** des études ne sont pas prévenus
  (leur e-mail n'est pas connu d'ethics-service). Décision métier à prendre.
- `scripts/systemd/clinitrak-*.service` contient des ports périmés (ex. `PHARMACY_SERVICE_URL=...:8086`, le port
  d'exchange) ; le déploiement de production passe par `fix-deploy.sh` qui est correct. À aligner (devops).
- L'envoi réel dépend de notification-service et du SMTP : non vérifié ici (pas de Docker).
