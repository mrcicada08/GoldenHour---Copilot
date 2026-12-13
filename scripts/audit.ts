/**
 * npm run audit
 *
 * Runs every benchmark scenario through the offline engine and prints a Markdown
 * table (paste it into README → Results). Writes results/offline-audit.md too.
 * No network needed. For the live OSRM comparison, use the Audit tab in the app.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import hospitalsData from '../src/data/hospitals.json' with { type: 'json' };
import { BENCHMARK_SCENARIOS } from '../src/data/scenarios';
import { runOfflineAudit, summarizeOfflineAudit } from '../src/engine/auditEngine';
import type { Hospital } from '../src/types';

const hospitals = hospitalsData as Hospital[];
const rows = runOfflineAudit(BENCHMARK_SCENARIOS, hospitals);
const s = summarizeOfflineAudit(rows);
const unverified = hospitals.filter((h) => !h.verified).length;

const md = [
  `Offline audit · ${new Date().toISOString().slice(0, 10)} · ${hospitals.length} hospitals (${unverified} not yet verified)`,
  '',
  `- Triage rule regression: ${s.triageRegressionPass}/${s.total}`,
  `- Red/Yellow cases: ${s.severeCases}; nearest facility lacked a required capability in ${s.nearestWouldFail}; redirected to a capable hospital in ${s.transfersAvoided}`,
  '',
  '| Case | Cond. | Tier | Nearest facility (km, gap) | GoldenHour pick (ETA, km) |',
  '|---|---|---|---|---|',
  ...rows.map(({ scenario, triage, evaluation: e }) => {
    const n = e.nearestByDistance;
    const gap = n.missingCapabilities.length ? `missing ${n.missingCapabilities.join(', ')}` : 'capable';
    return `| ${scenario.id} | ${scenario.timeOfDay}, ${scenario.networkCondition === 'Online 4G' ? 'online' : 'dead zone'} | ${triage.level} | ${n.hospital.shortName} (${n.estimatedRoadKm}, ${gap}) | ${e.recommended.hospital.shortName} (${e.recommended.travelTimeMin} min, ${e.recommended.estimatedRoadKm}) |`;
  }),
].join('\n');

console.log(md);
mkdirSync('results', { recursive: true });
writeFileSync('results/offline-audit.md', md + '\n');
console.log('\nSaved results/offline-audit.md');
