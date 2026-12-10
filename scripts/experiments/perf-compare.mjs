// v1.3 experiments: prints two perf-probe.mjs outputs side by side, stop by stop.
// Usage: node scripts/experiments/perf-compare.mjs <before.json> <after.json>
import { readFileSync } from 'node:fs';

const [a, b] = process.argv.slice(2).map((f) => JSON.parse(readFileSync(f, 'utf8')));
const max = (d, k) => Math.max(...d.rows.map((r) => r[k]));
console.log(
  `== ${a.label} (${a.tier}): first load ${a.firstLoadKB} -> ${b.firstLoadKB} KB, full walk ${a.fullWalkKB} -> ${b.fullWalkKB} KB`,
);
console.log(
  'stop'.padEnd(16) + 'calls'.padStart(12) + 'triangles'.padStart(18) + 'texture MB'.padStart(16),
);
a.rows.forEach((ra, i) => {
  const rb = b.rows[i];
  console.log(
    ra.id.padEnd(16) +
      `${ra.calls} -> ${rb.calls}`.padStart(12) +
      `${ra.tris} -> ${rb.tris}`.padStart(18) +
      `${ra.texMB} -> ${rb.texMB}`.padStart(16),
  );
});
console.log(
  `worst stop: calls ${max(a, 'calls')} -> ${max(b, 'calls')}, triangles ${max(a, 'tris')} -> ${max(b, 'tris')}, texture ${max(a, 'texMB')} -> ${max(b, 'texMB')} MB`,
);
