'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const draft=require('../catalogs/2026-5.json');
const M=require('../docs/exam-model.js'),S=require('../docs/exam-scope.js');

test('The approved fifth catalogue contains all 53 first- and second-year units',()=>{
  const counts={english:[4,4],math:[5,3],science:[6,7],social:[8,8],japanese:[4,4]};
  let total=0;
  assert.equal(draft.year,2026);assert.equal(draft.round,5);
  assert.deepEqual(S.grades(draft),['1','2']);
  for(const id of M.ids)for(const [i,g] of ['1','2'].entries()){
    const units=draft.subjects[id].units[g];
    assert.equal(units.length,counts[id][i]);total+=units.length;
    assert.deepEqual(units.map(u=>u[0]),'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.slice(0,units.length).split(''));
    assert(units.every(u=>u[1]&&u[4]));
    assert.equal(draft.selectionCounts[g][id],2);
    assert.equal((draft.common[g]?.[id]||[]).length,0);
  }
  assert.equal(total,53);
  assert.match(draft.subjects.math.units[1][1][1],/定規・コンパス持参/);
  assert.equal(draft.subjects.japanese.units[2][3][4],'さなる式　P152～155,158～161,177,178');
});

test('The deployed format excludes third year without copying fourth-round choices',()=>{
  assert.equal(S.thirdGradeState(draft),'empty');
  const wire=M.normalize(S.forStorage(draft));
  assert.deepEqual(M.errors(wire),[]);
  assert.equal(S.thirdGradeState(wire),'excluded');
  assert.deepEqual(S.grades(wire),['1','2']);
  for(const id of M.ids)for(const g of ['1','2'])assert.deepEqual(wire.subjects[id].units[g],draft.subjects[id].units[g]);
  assert(!Object.hasOwn(wire,'records'));
});
