import source from './approved-2026-5.json' with {type:'json'};

// The approved initial curriculum is used only before a subject's first edit.
// Existing published versions and drafts always remain authoritative in D1.
export function approvedSubject(round,subject){
  if(round!=='2026-5'||!Object.hasOwn(source.subjects,subject))return undefined;
  const rows=Object.fromEntries(['1','2'].map(g=>[g,source.subjects[subject].units[g].map(u=>[u[0],u[1],u[4]])]));
  return {draft:structuredClone(rows),published:structuredClone(rows),edition:1,dirty:false,editor:'確定版範囲表から登録'};
}
