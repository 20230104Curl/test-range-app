(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.RangeCore = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const SUBJECTS = {english:'英語',math:'数学',japanese:'国語',science:'理科',social:'社会'};
  const EXAM_PERIODS = Object.freeze({yearEnd:'3学期 学年末',term2Final:'2学期 期末',other:'その他のテスト'});
  function todayJst(now) {
    return new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tokyo',year:'numeric',month:'2-digit',day:'2-digit'}).format(now || new Date());
  }
  function yearOf(today) { return Number(today.slice(0,4)) - (Number(today.slice(5,7)) < 4 ? 1 : 0); }
  function validDate(value) {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const d = new Date(value+'T00:00:00Z');
    return !Number.isNaN(d.getTime()) && d.toISOString().slice(0,10) === value;
  }
  function validate(test, publish) {
    const errors=[];
    if (!test || typeof test !== 'object') return ['資料の形式が不正です。'];
    if (typeof test.id !== 'string' || !/^[a-zA-Z0-9_-]{1,100}$/.test(test.id)) errors.push('資料IDが不正です。');
    if (typeof test.school !== 'string' || !test.school.trim() || test.school.length>80) errors.push('学校名を入力してください（80文字以内）。');
    if (![1,2,3].includes(test.grade)) errors.push('学年を選択してください。');
    if (!Number.isInteger(test.year) || test.year<2000 || test.year>2100) errors.push('年度を確認してください。');
    if (typeof test.testName !== 'string' || !test.testName.trim() || test.testName.length>100) errors.push('テスト名を入力してください（100文字以内）。');
    if (!['draft','published'].includes(test.status)) errors.push('登録状態が不正です。');
    if (!Array.isArray(test.issues) || test.issues.length>30 || test.issues.some(s=>typeof s!=='string'||s.length>1000)) errors.push('要確認事項の形式が不正です。');
    const subjects=test.subjects;
    if (!subjects || typeof subjects!=='object' || Array.isArray(subjects) || !Object.keys(subjects).length) errors.push('教科を1つ以上入力してください。');
    else Object.entries(subjects).forEach(([code,s])=>{
      if (!Object.hasOwn(SUBJECTS,code)) {errors.push('対象外の教科があります。');return;}
      if (!s || typeof s!=='object') {errors.push(SUBJECTS[code]+'の内容を確認してください。');return;}
      if (typeof s.range!=='string'||s.range.length>12000||typeof s.points!=='string'||s.points.length>6000) errors.push(SUBJECTS[code]+'の範囲・ポイントを確認してください。');
      if (s.date && !validDate(s.date)) errors.push(SUBJECTS[code]+'の試験日が不正です。');
      if (validDate(s.date) && yearOf(s.date)!==test.year) errors.push(SUBJECTS[code]+'の試験日と年度が一致しません。');
    });
    return errors;
  }
  function scopeText(value) {
    if(typeof value!=='string'||!value.trim()) return '不明';
    return value.replace('※薄い印の除外問題番号は要確認。原本1ページの数学欄を参照。','※印のある除外問題の番号：不明（原本を確認してください）。').replace(/要原本確認|要確認|読み取り不能|読み取れません/g,'不明');
  }
  function displayRange(subject) { return subject.noRange&&!subject.range?.trim()?'原本に範囲の記載なし':scopeText(subject.range); }
  function sortCards(a,b) { return (validDate(a.subject.date)?a.subject.date:'9999').localeCompare(validDate(b.subject.date)?b.subject.date:'9999') || (a.test.kana||a.test.school).localeCompare(b.test.kana||b.test.school,'ja') || a.test.id.localeCompare(b.test.id); }
  function examPeriod(test) {
    const name=test.testName.normalize('NFKC').replace(/\s/g,'').toUpperCase();
    if (/中間|実力|模試|診断/.test(name)) return 'other';
    if (/学年末|年度末|後期期末|3学期/.test(name)) return 'yearEnd';
    if (/2学期/.test(name)) return 'term2Final';
    if (/1学期|前期|後期/.test(name)) return 'other';

    // Some schools number their regular exams without putting the term in the title.
    const numbered=/^(?:第[0-9]+回(?:定期)?(?:テスト|考査)|(?:定期)?(?:テスト|考査)(?:第)?(?:[0-9]+|[IVX]+)回?)$/.test(name);
    if (!numbered) return 'other';
    const months=Object.values(test.subjects)
      .map(subject=>subject.date)
      .filter(validDate)
      .map(date=>Number(date.slice(5,7)));
    if (months.length && months.every(month=>month>=11)) return 'term2Final';
    if (months.length && months.every(month=>month<=3)) return 'yearEnd';
    return 'other';
  }
  function select(tests, opts) {
    const {grade,subject,school='',period='yearEnd',today=todayJst()}=opts;
    if (![1,2,3].includes(grade) || !Object.hasOwn(SUBJECTS,subject)) return [];
    // Legacy draft/published flags remain readable; neither flag is an approval gate.
    const year=yearOf(today);
    return tests.filter(t=>t.year===year&&t.grade===grade&&(!school||t.school===school)&&t.subjects[subject]&&examPeriod(t)===period)
      .map(t=>({test:t,subject:t.subjects[subject]}))
      .sort(sortCards);
  }
  function importData(value) {
    if(!value||value.schemaVersion!==1||!Array.isArray(value.tests)||value.tests.length>500) throw Error('範囲データ（schemaVersion: 1）のJSONファイルを選んでください。');
    const ids=new Set();
    value.tests.forEach(t=>{const errors=validate(t,false);if(errors.length)throw Error(t.school+'：'+errors.join(' '));if(ids.has(t.id))throw Error('同じ資料IDが重複しています。');ids.add(t.id);});
    return JSON.parse(JSON.stringify(value.tests));
  }
  return {SUBJECTS,EXAM_PERIODS,todayJst,yearOf,validDate,validate,scopeText,displayRange,sortCards,examPeriod,select,importData};
});
