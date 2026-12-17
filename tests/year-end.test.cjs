'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const S=require('../docs/exam-scope.js'), M=require('../docs/exam-model.js');
const draft=()=>M.blank({id:'2026-4'});
test('Only the 2026 school year final has ten panels',()=>{
  assert.deepEqual(S.grades(draft()),['1','2']);
  assert.deepEqual(S.grades({id:'2026-5'}),['1','2']);
  for(const id of ['2026-4','2027-1','2027-5']){
    assert.deepEqual(S.grades({id}),['1','2','3']);
  }
});
test('Round trip through the three-slot format, without mutating the draft',()=>{
  const d=draft();
  for(const id of M.ids)for(const g of S.grades(d))
    d.subjects[id].units[g]=M.parse('A\t範囲１\t教材 P1～3\nB\t範囲２\t教材 P4～7').units;
  const wire=S.forStorage(d);
  assert.equal(S.thirdGradeState(wire),'excluded');
  assert.equal(S.thirdGradeState(d),'empty');
  assert.deepEqual(M.errors(wire),[]);
  assert.deepEqual(S.prepareDraft(wire),d);
  const saved=M.normalize(wire);
  assert.deepEqual(S.grades(saved),['1','2']);
  assert.deepEqual(S.prepareDraft(saved).subjects,d.subjects);
  saved.subjects.math.units['1'].pop();
  assert.notEqual(M.errors(saved).length,0);
});
test('Do not overwrite an existing third-year subject or common unit',()=>{
  const d=draft();d.subjects.math.units[3]=[['A','相似','','','']];
  assert.throws(()=>S.forStorage(d),/中３/);
  const b=draft();b.common[3]={english:[['共通','共通英語','','','']]};
  assert.throws(()=>S.forStorage(b),/中３/);
  d.round=4;assert.deepEqual(S.forStorage(d),d);
});
