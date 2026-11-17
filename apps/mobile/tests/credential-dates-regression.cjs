const assert=require("node:assert/strict"),fs=require("fs"),vm=require("vm"),ts=require("typescript");
const moduleCode=ts.transpileModule(fs.readFileSync("apps/mobile/src/services/credentialDates.ts","utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText;
for(const timezone of ["America/New_York","Africa/Lagos","Pacific/Honolulu"]){
 process.env.TZ=timezone;
 const out={};vm.runInNewContext(moduleCode,{exports:out,Date});
 assert.equal(out.credentialDate(out.credentialFromRecord("2026-11-05T00:00:00Z")),"11/05/2026");
 assert.equal(out.credentialISO(out.credentialFromRecord("2026-11-05T00:00:00Z")),"2026-11-05T00:00:00.000Z");
 assert.equal(out.credentialFromRecord("2026-02-30"),null);
 assert.equal(out.credentialDate(out.credentialFromRecord("2024-02-29")),"02/29/2024");
 assert.equal(out.credentialISO(null),null);
}
console.log("Credential dates passed: MM/DD/YYYY, timezone-stable edits, leap dates and cleared values.");
