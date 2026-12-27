// Bot table: npm run balance. The bot releases every ticket at once and dresses the tool in time.
import { createSim, step, release, dress, report, CONTRACTS } from '../src/engine.ts';
const all = { flow: true, kanban: true, jidoka: true, smed: true, poka: true, tpm: true, cell: true, heijunka: true };
const tools = { push: {}, ...Object.fromEntries(Object.keys(all).map(k => [k, { [k]: true }])), 'flow+kanban': { flow: true, kanban: true }, 'smed+heijunka': { smed: true, heijunka: true }, 'four': { flow: true, jidoka: true, smed: true, poka: true }, all };
CONTRACTS.forEach((c, i) => {
  const rows: Record<string, any> = {};
  for (const [k, t] of Object.entries(tools)) {
    const rs = Array.from({ length: 40 }, (_, seed) => {
      const s = createSim({ contract: i, seed: seed + 1, tools: t });
      while (!s.over) { s.orders.forEach(o => release(s, o.id)); if (s.st.lathe.wear > 58) dress(s); step(s); }
      return report(s);
    });
    const a = (f: (r: any) => number, d = 0) => +(rs.reduce((n, r) => n + f(r), 0) / rs.length).toFixed(d);
    rows[k] = { profit: a(r => r.profit), lead: a(r => r.lead ?? 0), wip: a(r => r.avgWip, 1), onTime: a(r => r.onTime * 100), rty: a(r => r.rty * 100), pce: a(r => (r.pce ?? 0) * 100), shipped: a(r => r.shipped, 1), of: rs[0].demand, stars: a(r => r.stars.filter(Boolean).length, 1) };
  }
  console.log(c.name, 'target', c.target); console.table(rows);
});
