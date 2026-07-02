import { useState } from 'react';

export default function Home() {
  const [match, setMatch] = useState('España vs Austria');
  const [market, setMarket] = useState('Todos');
  const [minConfidence, setMinConfidence] = useState(60);
  const [minOdds, setMinOdds] = useState(1.3);
  const [query, setQuery] = useState('');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);

  async function analyze() {
    setLoading(true);
    setData(null);

    const res = await fetch('/api/analyze', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ match, market, minConfidence, minOdds, query })
    });

    const json = await res.json();
    setData(json);
    setLoading(false);
  }

  const predictions = data?.predictions || [];

  return (
    <main className="page">
      <header className="header">
        <div>
          <h1>Pronosticador Mundial 2026</h1>
          <p>Analiza cuotas, datos de partido y señales de valor. Conectado a APIs si añades tus claves.</p>
        </div>
        <span className="pill">{data?.mode || 'Listo para APIs'}</span>
      </header>

      <section className="warning">
        <b>Advertencia:</b> Ningún pronóstico es 100% seguro. Esta herramienta sirve como apoyo estadístico y no garantiza beneficios.
      </section>

      <div className="grid">
        <aside className="card">
          <h2>Buscar partido</h2>

          <label>Partido</label>
          <input value={match} onChange={e => setMatch(e.target.value)} />

          <label>Mercado</label>
          <select value={market} onChange={e => setMarket(e.target.value)}>
            <option>Todos</option>
            <option>Resultado final</option>
            <option>Doble oportunidad</option>
            <option>Goles</option>
            <option>Ambos marcan</option>
            <option>Tarjetas</option>
            <option>Córners</option>
            <option>Remates</option>
            <option>Jugador</option>
          </select>

          <label>Confianza mínima</label>
          <input type="number" min="0" max="100" value={minConfidence} onChange={e => setMinConfidence(Number(e.target.value))} />

          <label>Cuota mínima</label>
          <input type="number" step="0.01" value={minOdds} onChange={e => setMinOdds(Number(e.target.value))} />

          <label>Selección / jugador</label>
          <input placeholder="España, Francia, Mbappé..." value={query} onChange={e => setQuery(e.target.value)} />

          <button onClick={analyze} disabled={loading}>{loading ? 'Analizando...' : 'Analizar partido'}</button>

          <div className="info">
            <h3>APIs preparadas</h3>
            <ul>
              <li>API-Football: fixtures, estadísticas, alineaciones, eventos.</li>
              <li>The Odds API: cuotas por región y mercado.</li>
              <li>Modo seguro: si faltan claves o datos, no inventa.</li>
            </ul>
          </div>
        </aside>

        <section className="card">
          <div className="metrics">
            <Metric title="Partido" value={data?.match || match} />
            <Metric title="Líneas válidas" value={predictions.length} />
            <Metric title="Score medio" value={predictions.length ? Math.round(predictions.reduce((a,b)=>a+b.score,0)/predictions.length) : 0} />
            <Metric title="Actualizado" value={data?.updatedAt ? new Date(data.updatedAt).toLocaleString('es-ES') : '-'} />
          </div>

          {data?.notice && <div className="notice">{data.notice}</div>}

          <h2>Mejores líneas</h2>
          <div className="bets">
            {predictions.filter(p => p.score >= 61).slice(0,4).map((p, i) => <BetCard key={i} p={p} />)}
            {data && predictions.filter(p => p.score >= 61).length === 0 && (
              <div className="empty">No hay información suficiente para recomendar esta línea con seguridad.</div>
            )}
          </div>

          <h2>Tabla completa</h2>
          <div className="tableWrap">
            <table>
              <thead>
                <tr>
                  <th>Score</th><th>Mercado</th><th>Línea</th><th>Cuota mín.</th><th>Prob.</th><th>Conf.</th><th>Valor</th><th>Argumento</th><th>Fuentes</th>
                </tr>
              </thead>
              <tbody>
                {predictions.map((p, i) => (
                  <tr key={i}>
                    <td><b>{p.score}</b><br/><span className="tag">{classify(p.score)}</span></td>
                    <td>{p.market}</td>
                    <td>{p.line}</td>
                    <td>{p.minOdds}</td>
                    <td>{p.probability}%</td>
                    <td>{p.confidence}%</td>
                    <td>{p.expectedValue}</td>
                    <td>{p.argument}</td>
                    <td>{p.sources.map(s => <span className="tag" key={s}>{s}</span>)}</td>
                  </tr>
                ))}
                {data && predictions.length === 0 && (
                  <tr><td colSpan="9" className="empty">No hay información suficiente para recomendar esta línea con seguridad.</td></tr>
                )}
              </tbody>
            </table>
          </div>

          <div className="info">
            <h3>Alertas</h3>
            <ul>
              {(data?.alerts || ['Añade tus API keys en Vercel para consultar datos reales.']).map(a => <li key={a}>{a}</li>)}
            </ul>
          </div>
        </section>
      </div>
    </main>
  );
}

function Metric({title, value}) {
  return <div className="metric"><span>{title}</span><strong>{value}</strong></div>;
}

function BetCard({p}) {
  return (
    <article className="bet">
      <span className="score">{p.score}</span>
      <h3>{p.line}</h3>
      <p><b>{p.market}</b> · cuota mínima {p.minOdds} · confianza {p.confidence}%</p>
      <p>{p.argument}</p>
      <div>{p.tags?.map(t => <span className="tag warn" key={t}>{t}</span>)}</div>
    </article>
  );
}

function classify(score) {
  if (score <= 40) return 'Evitar';
  if (score <= 60) return 'Riesgo medio';
  if (score <= 75) return 'Interesante';
  if (score <= 90) return 'Fuerte';
  return 'Muy respaldada';
}
