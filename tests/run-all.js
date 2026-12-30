/* Runs every test file one after another and prints a total. Run: node tests/run-all.js */
const {spawnSync}=require('child_process'),path=require('path');
const files=['security','logic','ops','regression','collections','related'];
let failed=[];
for(const f of files){
  console.log(`\n=== ${f} ===`);
  const r=spawnSync(process.execPath,[path.join(__dirname,f+'.js')],{stdio:'inherit'});
  if(r.status!==0)failed.push(f);
}
console.log(failed.length?`\nFAILED: ${failed.join(', ')}`:'\nAll test files passed ✓');
process.exitCode=failed.length?1:0;
