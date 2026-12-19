'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const draft=require('../catalogs/2026-5.json');
const provider=import('../subject-service/lib/approved-catalog.mjs');
test('Shared service initial subjects match all 53 approved units and page references',async()=>{
 const {approvedSubject}=await provider;let total=0;
 for(const [id,s] of Object.entries(draft.subjects)){
  const value=approvedSubject('2026-5',id);assert.equal(value.edition,1);assert.equal(value.dirty,false);
  for(const g of ['1','2']){assert.deepEqual(value.published[g],s.units[g].map(u=>[u[0],u[1],u[4]]));total+=value.published[g].length;}
  assert.deepEqual(value.published,value.draft);
 }
 assert.equal(total,53);
});
test('Never reuse the fifth curriculum for previous or future rounds',async()=>{
 const {approvedSubject}=await provider;
 for(const id of ['2026-4','2027-1','2027-5'])assert.equal(approvedSubject(id,'english'),undefined);
 assert.equal(approvedSubject('2026-5','unknown'),undefined);
});
test('Each caller and each draft gets its own independent copy',async()=>{
 const {approvedSubject}=await provider,first=approvedSubject('2026-5','english');
 first.draft[1][0][1]='local change';assert.equal(first.published[1][0][1],'Unit8');
 first.published[1][0][1]='another change';assert.equal(approvedSubject('2026-5','english').published[1][0][1],'Unit8');
});
