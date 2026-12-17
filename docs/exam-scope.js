'use strict';
// One policy for the catalogue, student, teacher, administration and roll-call pages.
(function(root){
  const subjects=['english','math','science','social','japanese'];
  const noExam='対象外（中３は実施しません）';
  const minutes={english:30,math:30,science:20,social:20,japanese:25};
  function isFinal(e){
    const match=/^(\d{4})-([1-5])(?:$|\D)/.exec(e?.id||'');
    return Number(e?.year??match?.[1])===2026 && Number(e?.round??match?.[2])===5;
  }
  function grades(e){if(Array.isArray(e?.grades)&&e.grades.length)return e.grades;return isFinal(e)?['1','2']:['1','2','3'];}
  function label(e){return isFinal(e)?'2026年度 第５回 定期テスト模擬｜３学期 学年末':e.title;}
  // Keep the deployed three-slot Drive format. This administrative status is
  // never a campus choice. Do not copy or discard any third-year curriculum.
  function thirdGradeState(e){
    const units=subjects.map(id=>e.subjects[id].units['3']||[]);
    if(subjects.some(id=>e.common?.['3']?.[id]?.length))return 'conflict';
    if(units.every(list=>!list.length))return 'empty';
    if(units.every((list,i)=>list.length===1 && list[0][0]==='A' &&
      list[0][1]===noExam && list[0].slice(2).every(v=>v==='') &&
      e.selectionCounts?.['3']?.[subjects[i]]===1))return 'excluded';
    return 'conflict';
  }
  function prepareDraft(raw){
    const e=structuredClone(raw);
    if(isFinal(e)&&thirdGradeState(e)==='excluded'){
      for(const id of subjects)e.subjects[id].units['3']=[];
      delete e.selectionCounts['3'];
    }
    return e;
  }
  function issue(e){
    return isFinal(e)&&thirdGradeState(e)==='conflict'?
      '中３の入力が残っています。内容を保護するため保存を停止しました。年度と回数を確認してください。':'';
  }
  function forStorage(raw){
    const e=structuredClone(raw);
    if(!isFinal(e))return e;
    if(issue(e))throw Error(issue(e));
    e.selectionCounts['3']={};
    for(const id of subjects){
      e.subjects[id].units['3']=[['A',noExam,'','','']];
      e.selectionCounts['3'][id]=1;
    }
    return e;
  }
  function restrict(e){
    if(grades(e).includes('3'))return;
    for(const button of document.querySelectorAll('[data-grade="3"]'))button.remove();
    document.documentElement.classList.add('year-end');
    if(isFinal(e))e.title=label(e);
  }
  const api={isFinal,grades,minutes,label,thirdGradeState,prepareDraft,issue,forStorage,restrict};
  if(typeof module==='object'&&module.exports)module.exports=api;else root.ExamScope=api;
})(typeof window==='object'?window:globalThis);
