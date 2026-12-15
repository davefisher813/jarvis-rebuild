// Runs one check, alone, in its own thread, so a check that hangs is stopped by the gate's clock and a check that throws cannot take the
// gate with it. Proves the check alive first (every planted fault refused, every clean case passed), then measures the real book.
import { workerData, parentPort } from "node:worker_threads";

const { file } = workerData;
const t0 = Date.now();
const res = { file, faults: [], cleans: [], targets: [], error: null };
try {
  const check = (await import(file)).default;
  res.id = check.id;
  res.what = check.what;
  if (typeof check.measure !== "function" || typeof check.targets !== "function") throw new Error("a check exports measure and targets");
  if (!check.faults?.length || !check.cleans?.length) throw new Error("a check carries at least one planted fault and one clean case");
  for (const f of check.faults) res.faults.push((await check.measure(f)).length);
  for (const c of check.cleans) res.cleans.push(await check.measure(c));
  for (const t of await check.targets()) res.targets.push({ id: t.id, findings: await check.measure(t.input) });
} catch (e) {
  res.error = String(e?.stack ?? e);
}
res.ms = Date.now() - t0;
parentPort.postMessage(res);
