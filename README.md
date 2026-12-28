# Parler avec Youssef

Partenaire de conversation **à voix haute** en arabe standard (fusha), pour l'app
[L'arabe de Louloute](https://claude.ai/artifact/PQCr1YbGPYt726KYfVvbw4#oral).

Youssef, 40 ans, diplomate à Rabat, parle de la vie quotidienne et de l'actualité du monde arabe,
au niveau choisi (1 à 5). Les corrections s'affichent à l'écran sous chaque phrase, sans couper la
conversation. À la fin de l'appel : bilan (3 erreurs les plus fréquentes + nouveaux mots), repris dans
le mail du lendemain matin.

Page : **https://charlouchou.github.io/arabe-louloute-youssef/**

## Comment ça marche

```
Navigateur (index.html, GitHub Pages)
  │ 1. demande un jeton  ─────────────►  Supabase Edge Function « youssef »
  │                                        • vérifie le plafond du jour (et le code d'accès s'il existe)
  │                                        • lit youssef_config (actualité, mots connus)
  │                                        • crée un jeton temporaire OpenAI Realtime (10 min)
  │ 2. voix ⇄ voix en direct (WebRTC) ──►  OpenAI Realtime (gpt-realtime)
  │ 3. après chaque phrase : analyze ──►  fonction → OpenAI (gpt-5-mini) : traduction / correction
  │    si besoin : search ──────────►  fonction → OpenAI (recherche web) : la presse en direct
  │ 4. save ───────────────────────────►  fonction → table youssef_sessions
Tâche du matin (Claude) : lit youssef_sessions pour le mail, écrit youssef_config
```

La clé OpenAI reste dans les secrets Supabase : elle n'apparaît ni dans ce dépôt ni dans la page.

## Pièces

| Fichier | Rôle |
|---|---|
| `index.html` | Page vocale (aucune dépendance, aucun secret) |
| `supabase/functions/youssef/index.ts` | Fonction serveur : `ping`, `token`, `analyze`, `search`, `save` |
| `supabase/functions/youssef-memoire/index.ts` | Avis sans compte et réécoute phrase par phrase : `avis`, `ouvrir`, `son`, `relire` |
| `supabase/migrations/*.sql` | Tables `youssef_sessions`, `youssef_config`, `youssef_usage` (RLS fermée, accès via la fonction) |

Projet Supabase : `louloute-charlou-maroc` (ref `kbxansshesgqlhncnofg`).

### Secrets de la fonction (Supabase → Edge Functions → Secrets)

| Secret | Obligatoire | Rôle |
|---|---|---|
| `OPENAI_API_KEY` | oui | Clé OpenAI |
| `YOUSSEF_ACCESS_CODE` | non | Si présent, la page demande ce code avant d'appeler |
| `YOUSSEF_MAX_CALLS_PER_DAY` | non | Appels vocaux maximum par jour (défaut 20) |
| `YOUSSEF_MAX_ANALYZE_PER_DAY` | non | Traductions + corrections maximum par jour (défaut 600) |
| `YOUSSEF_MAX_SEARCH_PER_DAY` | non | Recherches dans la presse maximum par jour (défaut 30) |
| `YOUSSEF_SEARCH_MODEL` | non | Force le modèle des recherches |
| `YOUSSEF_REALTIME_MODEL` | non | Force un modèle vocal (sinon : le premier disponible parmi gpt-realtime-2.1, gpt-realtime-2, gpt-realtime) |
| `YOUSSEF_TEXT_MODEL` | non | Force le modèle des traductions et corrections (sinon : le premier disponible d'une liste, voir le code) |
| `YOUSSEF_VOICE` | non | Défaut `cedar` |

## Déployer

```bash
supabase link --project-ref kbxansshesgqlhncnofg
supabase db push
supabase functions deploy youssef --no-verify-jwt
supabase functions deploy youssef-memoire --no-verify-jwt
```

La page est servie par GitHub Pages depuis la branche `main` (racine).

## Garde-fous

- Appel coupé automatiquement après 30 minutes.
- Pas de mot de passe par défaut : la fonction applique des plafonds quotidiens (table `youssef_usage`, heure de Paris) pour protéger le crédit OpenAI. Un code d'accès peut être ajouté à tout moment avec le secret `YOUSSEF_ACCESS_CODE`.
- Origines autorisées (CORS) : GitHub Pages et localhost.
- Pensez à fixer une limite de dépense mensuelle dans les réglages de facturation OpenAI.
- Sons des appels : espace privé `youssef-audio`, lisible seulement avec la clé secrète de l'appel (gardée sur l'appareil) ; les sons de plus de 30 jours sont effacés au démarrage d'un appel suivant.
- Avis : table `youssef_feedback`, lue chaque matin par la tâche « Feedback Louloute ». Tout changement de code passe par l'accord de Charles.
