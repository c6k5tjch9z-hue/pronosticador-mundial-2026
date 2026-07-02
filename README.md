# Pronosticador Mundial 2026 con APIs

Proyecto listo para subir a Vercel.

## Qué incluye
- Frontend Next.js.
- Backend `/api/analyze` para ocultar las API keys.
- Integración preparada con API-Football y The Odds API.
- Modo demo si todavía no has añadido claves.
- Filtros por mercado, confianza, cuota y selección/jugador.

## Cómo publicarlo fácil
1. Crea un repositorio en GitHub.
2. Sube todos estos archivos.
3. Entra en Vercel.
4. Pulsa Add New Project.
5. Importa el repositorio.
6. En Settings > Environment Variables añade:
   - API_FOOTBALL_KEY
   - ODDS_API_KEY
   - ODDS_SPORT_KEY = soccer_fifa_world_cup
   - ODDS_REGION = eu
   - ODDS_MARKETS = h2h,totals,btts
7. Pulsa Deploy.

## Importante
Esta app no inventa datos. Si faltan claves, cuotas o estadísticas, muestra aviso y evita recomendar líneas como reales.
