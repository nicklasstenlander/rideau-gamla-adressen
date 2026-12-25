# rideau-gamla-adressen

Håller den gamla adressen `https://biljetter.sollentunadansochscenskola.se`
vid liv sedan Rideau flyttat till `https://rideau.nu`. Bara statiska filer,
ingen statistik och inga externa skript.

| Fil i `docs/` | Gör |
|---|---|
| `index.html`, `404.html` | Skickar vidare till `rideau.nu` med samma sökväg, `?`-del och `#`-del. Filerna ska vara identiska |
| `embed.js` | Laddar `https://rideau.nu/embed.js` för sidor med den gamla inbäddningskoden |
| `.well-known/apple-app-site-association` | App-länkar. Ska vara samma fil som i `sds-ticketing-poc/public/.well-known/`. Apple följer inte vidarekopplingar |
| `.nojekyll` | Gör att GitHub Pages publicerar mappen `.well-known` |

## Publicering

Settings → Pages → **Deploy from a branch** → `main`, mappen `/docs`.
Domänen `biljetter.sollentunadansochscenskola.se` läggs in under Custom
domain, men först när Rideaus eget repo har bytt till `rideau.nu`: två
repon kan inte ha samma domän. GitHub lägger då själv till filen
`docs/CNAME`. Hela ordningen och återställningen står i
`sds-ticketing-poc/docs/domain.md`.

## Test

```bash
npm install && npx playwright install chromium
RIDEAU_REPO=../sds-ticketing-poc npm test
```

`RIDEAU_REPO` pekar ut en kopia av `sds-ticketing-poc` som är byggd med
`npm run build`. Testet öppnar de gamla länkarna i en riktig webbläsare.
Båda adresserna svaras lokalt, så inget når internet.
