# Suivre une campagne publicitaire

Publicité → visite du site → clic sur un bouton de store → installation.

## L'adresse d'une publicité Facebook

Pointer la publicité vers la page de l'appli, avec trois paramètres :

```
https://www.ludiven-studio.fr/petanque-game/?utm_source=facebook&utm_medium=paid&utm_campaign=pg-2026-12-noel
```

- `utm_source` : la plateforme (`facebook`, `instagram`, `tiktok`).
- `utm_medium` : `paid` pour une publicité payée, `social` pour une publication.
- `utm_campaign` : un nom court, en minuscules, sans espace ni accent, unique par campagne : `<appli>-<année>-<mois>-<thème>`
  (`pg-2026-12-noel`). 40 caractères au plus : Apple coupe au-delà.

Dans le gestionnaire de publicités, ces paramètres vont dans « Paramètres d'URL » de la publicité ; on peut y
écrire `utm_campaign={{campaign.name}}` si les noms de campagne suivent la règle ci-dessus.

## Ce que fait le site

- Il garde les `utm_` le temps de la visite (onglet ouvert), même si le visiteur change de page.
- Il les met dans les liens des stores des applis du studio :
  - Google Play : `&referrer=utm_source%3Dfacebook%26…` (sans campagne : `utm_source=site`) ;
  - App Store : `pt=<identifiant fournisseur>&ct=<campagne>`, dès que `APPLE_PROVIDER_ID` est rempli dans
    `src/lib/storeCampaign.ts`.
- Il compte chaque clic sur un bouton de store : l'événement Umami `store_click` (store, appli, langue, page,
  `utm_source`, `utm_campaign`), sur le site Umami de ludiven-studio.fr.

## Où lire les résultats

- Clics des posts (LinkedIn, Facebook, Instagram, TikTok, YouTube) et appuis sur un store ensuite, post par post :
  `/admin/campagnes/`, partie « Posts sur les réseaux ». Une publicité payée achetée sur un réseau doit être inscrite
  dans `CAMPAIGNS` (`supabase/functions/_shared/campaigns.mjs`), sinon elle y compte comme un post.
- Visites par campagne et clics : Umami, site ludiven-studio.fr, onglet UTM, puis l'événement `store_click`.
- Installations Android par campagne : Play Console › l'appli › Statistiques › Acquisition des utilisateurs, par
  « Campagnes UTM » (Google ne compte que les liens portant `referrer`).
- Installations iOS par campagne : App Store Connect › Apps › l'appli › App Analytics › Acquisition › Campagnes.

## L'identifiant fournisseur d'Apple

App Store Connect › Apps › une appli › App Analytics › Acquisition › Campagnes › « Générer un lien de campagne » :
le lien généré contient `pt=<nombre>`. Ce nombre, le même pour toutes les applis du studio, va dans
`APPLE_PROVIDER_ID`. Il n'est pas secret.
