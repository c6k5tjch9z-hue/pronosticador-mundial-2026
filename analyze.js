const API_FOOTBALL_BASE = 'https://v3.football.api-sports.io';
const ODDS_BASE = 'https://api.the-odds-api.com/v4';

const DEMO = [
  {
    market: 'Doble oportunidad',
    line: 'Favorito o empate',
    minOdds: 1.35,
    probability: 76,
    confidence: 82,
    expectedValue: '+4.8%',
    score: 84,
    tags: ['demo', 'conservadora'],
    argument: 'Línea conservadora. En modo real se valida con cuotas, forma reciente, fixture, once probable y estadísticas.',
    sources: ['Demo']
  },
  {
    market: 'Goles',
    line: 'Menos de 3.5 goles',
    minOdds: 1.45,
    probability: 72,
    confidence: 78,
    expectedValue: '+3.1%',
    score: 79,
    tags: ['demo', 'eliminatoria'],
    argument: 'Mercado prudente para eliminatoria. Se penaliza por prórroga, rotaciones y cambios tácticos.',
    sources: ['Demo']
  },
  {
    market: 'Tarjetas',
    line: 'Más de 2.5 tarjetas',
    minOdds: 1.55,
    probability: 65,
    confidence: 69,
    expectedValue: '+2.4%',
    score: 70,
    tags: ['demo'],
    argument: 'Requiere confirmar árbitro y media histórica antes de considerarse apuesta real.',
    sources: ['Demo']
  }
];

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Método no permitido' });

  const { match, market = 'Todos', minConfidence = 0, minOdds = 0, query = '' } = req.body || {};
  const teams = parseMatch(match || '');

  const hasFootballKey = Boolean(process.env.API_FOOTBALL_KEY);
  const hasOddsKey = Boolean(process.env.ODDS_API_KEY);

  let apiFootballData = null;
  let oddsData = null;
  let alerts = [];

  try {
    if (hasFootballKey && teams.home && teams.away) {
      apiFootballData = await getApiFootballContext(teams.home, teams.away);
    } else {
      alerts.push('Falta API_FOOTBALL_KEY o el partido no está bien escrito.');
    }
  } catch (e) {
    alerts.push('API-Football no devolvió datos suficientes: ' + e.message);
  }

  try {
    if (hasOddsKey) {
      oddsData = await getOddsApiContext();
    } else {
      alerts.push('Falta ODDS_API_KEY para consultar cuotas reales.');
    }
  } catch (e) {
    alerts.push('The Odds API no devolvió cuotas suficientes: ' + e.message);
  }

  let predictions;
  let mode;
  let notice;

  if (apiFootballData || oddsData) {
    predictions = buildPredictions({ teams, apiFootballData, oddsData });
    mode = 'APIs conectadas';
    notice = predictions.length
      ? 'Datos consultados mediante APIs. Revisa siempre fuentes, cuotas y alineaciones antes de apostar.'
      : 'No hay información suficiente para recomendar esta línea con seguridad.';
  } else {
    predictions = DEMO;
    mode = 'Modo demo';
    notice = 'No hay API keys conectadas todavía. La app funciona con datos demo y no debe usarse para apostar.';
  }

  predictions = applyFilters(predictions, { market, minConfidence, minOdds, query });

  res.status(200).json({
    match,
    mode,
    notice,
    teams,
    updatedAt: new Date().toISOString(),
    alerts,
    rawCoverage: {
      apiFootball: Boolean(apiFootballData),
      odds: Boolean(oddsData)
    },
    predictions
  });
}

function parseMatch(match) {
  const normalized = match.replace(/\s+v\s+/i, ' vs ').replace(/\s+contra\s+/i, ' vs ');
  const parts = normalized.split(/vs|-/i).map(x => x.trim()).filter(Boolean);
  return { home: parts[0] || '', away: parts[1] || '' };
}

async function getApiFootballContext(homeName, awayName) {
  const headers = { 'x-apisports-key': process.env.API_FOOTBALL_KEY };
  const [homeTeam, awayTeam] = await Promise.all([
    searchTeam(homeName, headers),
    searchTeam(awayName, headers)
  ]);

  if (!homeTeam || !awayTeam) throw new Error('no se encontraron los equipos');

  const season = process.env.WORLD_CUP_SEASON || '2026';
  const league = process.env.API_FOOTBALL_WORLD_CUP_LEAGUE_ID || '';

  let url = `${API_FOOTBALL_BASE}/fixtures?season=${season}&team=${homeTeam.team.id}`;
  if (league) url += `&league=${league}`;

  const fixturesRes = await fetch(url, { headers });
  const fixturesJson = await fixturesRes.json();

  const fixtures = fixturesJson.response || [];
  const candidate = fixtures.find(f =>
    [f.teams.home.id, f.teams.away.id].includes(homeTeam.team.id) &&
    [f.teams.home.id, f.teams.away.id].includes(awayTeam.team.id)
  );

  let stats = null;
  let lineups = null;

  if (candidate?.fixture?.id) {
    const [statsRes, lineupsRes] = await Promise.all([
      fetch(`${API_FOOTBALL_BASE}/fixtures/statistics?fixture=${candidate.fixture.id}`, { headers }),
      fetch(`${API_FOOTBALL_BASE}/fixtures/lineups?fixture=${candidate.fixture.id}`, { headers })
    ]);
    stats = await statsRes.json();
    lineups = await lineupsRes.json();
  }

  return { homeTeam, awayTeam, fixture: candidate || null, stats, lineups };
}

async function searchTeam(name, headers) {
  const res = await fetch(`${API_FOOTBALL_BASE}/teams?search=${encodeURIComponent(name)}`, { headers });
  const json = await res.json();
  return json.response?.[0] || null;
}

async function getOddsApiContext() {
  const sport = process.env.ODDS_SPORT_KEY || 'soccer_fifa_world_cup';
  const region = process.env.ODDS_REGION || 'eu';
  const markets = process.env.ODDS_MARKETS || 'h2h,totals,btts';
  const url = `${ODDS_BASE}/sports/${sport}/odds?apiKey=${process.env.ODDS_API_KEY}&regions=${region}&markets=${markets}&oddsFormat=decimal`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`status ${res.status}`);
  return await res.json();
}

function buildPredictions({ teams, apiFootballData, oddsData }) {
  const picks = [];

  const oddsMatch = findOddsMatch(teams, oddsData);
  const bestH2H = extractBestH2H(oddsMatch);

  if (bestH2H) {
    const implied = Math.round((1 / bestH2H.price) * 100);
    const probability = Math.min(88, implied + 8);
    const confidence = oddsMatch?.bookmakers?.length >= 3 ? 76 : 62;
    const score = Math.round((probability * 0.45) + (confidence * 0.45) + 8);

    picks.push({
      market: 'Resultado final',
      line: `${bestH2H.name} gana`,
      minOdds: Number(bestH2H.price.toFixed(2)),
      probability,
      confidence,
      expectedValue: probability > implied ? `+${(probability - implied).toFixed(1)}%` : '0%',
      score,
      tags: ['cuotas reales', 'mercado'],
      argument: 'Selección basada en la mejor cuota disponible y probabilidad implícita. Necesita contraste con bajas, once y contexto táctico.',
      sources: ['The Odds API']
    });
  }

  if (apiFootballData?.fixture) {
    picks.push({
      market: 'Doble oportunidad',
      line: `${teams.home || 'Equipo local'} o empate`,
      minOdds: 1.35,
      probability: 70,
      confidence: 68,
      expectedValue: '+1.5%',
      score: 68,
      tags: ['fixture confirmado'],
      argument: 'El partido existe en API-Football. La línea se mantiene conservadora hasta disponer de más estadísticas y cuotas comparadas.',
      sources: ['API-Football']
    });
  }

  return picks.sort((a,b) => b.score - a.score);
}

function findOddsMatch(teams, oddsData) {
  if (!Array.isArray(oddsData)) return null;
  const h = normalize(teams.home);
  const a = normalize(teams.away);

  return oddsData.find(game => {
    const home = normalize(game.home_team);
    const away = normalize(game.away_team);
    const teamsTxt = `${home} ${away}`;
    return teamsTxt.includes(h) && teamsTxt.includes(a);
  });
}

function extractBestH2H(game) {
  if (!game?.bookmakers) return null;
  const outcomes = [];

  for (const bookmaker of game.bookmakers) {
    const h2h = bookmaker.markets?.find(m => m.key === 'h2h');
    if (h2h?.outcomes) outcomes.push(...h2h.outcomes);
  }

  if (!outcomes.length) return null;
  return outcomes.sort((a,b) => b.price - a.price)[0];
}

function normalize(s = '') {
  return s.toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9 ]/g, '')
    .trim();
}

function applyFilters(predictions, { market, minConfidence, minOdds, query }) {
  const q = String(query || '').toLowerCase();

  return predictions.filter(p => {
    const marketOk = market === 'Todos' || p.market === market;
    const confidenceOk = Number(p.confidence) >= Number(minConfidence);
    const oddsOk = Number(p.minOdds) >= Number(minOdds);
    const queryOk = !q || `${p.market} ${p.line} ${p.tags?.join(' ')}`.toLowerCase().includes(q);
    return marketOk && confidenceOk && oddsOk && queryOk;
  });
}
