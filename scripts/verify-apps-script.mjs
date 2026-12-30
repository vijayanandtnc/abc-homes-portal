const EXEC_URL = process.env.APPS_SCRIPT_EXEC_URL;
if (!EXEC_URL) {
  console.error('Set APPS_SCRIPT_EXEC_URL first.');
  process.exit(1);
}

// 1. Read snapshot
const snapRes = await fetch(`${EXEC_URL}?action=snapshot`);
const snapText = await snapRes.text();
let snap;
try {
  snap = JSON.parse(snapText);
} catch {
  console.error('Snapshot did not return JSON (check Web App access = Anyone):', snapText.slice(0, 300));
  process.exit(1);
}
console.log('GET snapshot ok:', snap.ok, 'listings:', snap.listings?.length ?? 0);

// 2. Guard check (expects { ok: false } if server-side guard is deployed)
const guardRes = await fetch(EXEC_URL, {
  method: 'POST',
  headers: { 'Content-Type': 'text/plain;charset=utf-8' },
  body: JSON.stringify({ action: 'syncAll', listings: [] })
});
const guardText = await guardRes.text();
console.log('Unguarded syncAll response:', guardText);
