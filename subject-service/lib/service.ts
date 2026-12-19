import {initial,ids,names,keyOf,next,clean,title,mins} from './shared';
import archive from './archive.json';
import campuses from './campuses.json';
import {approvedSubject} from './approved-catalog.mjs';
const google="https://script.google.com/macros/s/AKfycbznM5Nc-bKdkyBGhQpsQVMWo45gSSeHpk2pvbLvo9MFgFep9n4BhUf6BU8xITGkaJPK/exec";
const activeSQL="(SELECT COALESCE(MAX(k),'r:2026-5') FROM scope_entries WHERE k LIKE 'r:%')";
type Db=D1Database;
function fail(error:string,status=400,extra={}) :never{throw Object.assign(new Error(error),{status,extra});}
async function get(db:Db,k:string):Promise<any>{
 const r:any=await db.prepare('SELECT v,revision FROM scope_entries WHERE k=?').bind(k).first();
 return r?{...JSON.parse(r.v),rev:r.revision}:{rev:0};
}
async function subjectState(db:Db,id:string,subject:string){
 const row:any=await db.prepare('SELECT v,revision FROM scope_entries WHERE k=?').bind('s:'+id+':'+subject).first();
 return row?{...JSON.parse(row.v),rev:row.revision}:{...(approvedSubject(id,subject)||{}),rev:0};
}
async function put(db:Db,k:string,v:any,rev:number,current:string,checks:[string,number][]=[]){
 const constraints=checks.map(()=>' AND COALESCE((SELECT revision FROM scope_entries WHERE k=?),0)=?').join('');
 const changed=await db.prepare('INSERT INTO scope_entries(k,v,revision) SELECT ?,?,? WHERE '+activeSQL+'=? AND COALESCE((SELECT revision FROM scope_entries WHERE k=?),0)=?'+constraints+' ON CONFLICT(k) DO UPDATE SET v=excluded.v, revision=excluded.revision')
   .bind(k,JSON.stringify(v),rev+1,'r:'+current,k,rev,...checks.flat()).run();
 if(changed.meta.changes!==1)fail('他の画面で変更されました。入力内容を控えて再読み込みしてください。',409);
}
async function scopeKey(secret:string,id:string,rev:number){
 const te=new TextEncoder(),key=await crypto.subtle.importKey('raw',te.encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign']);
 const hash=await crypto.subtle.sign('HMAC',key,te.encode('range-v1|'+id+'|'+rev));
 return id+'.'+Array.from(new Uint8Array(hash)).map(x=>x.toString(16).padStart(2,'0')).join('');
}
async function catalog(db:Db,a:any){
 const id=keyOf(a),exam:any={...a,id,title:title(a),subjects:{},common:{},selectionCounts:{},versions:{},dates:{}};
 for(const g of ['1','2','3']){exam.common[g]={};exam.selectionCounts[g]={};}
 const rows=await db.prepare('SELECT k,v FROM scope_entries WHERE k LIKE ?').bind('s:'+id+':%').all<{k:string,v:string}>();
 for(const s of ids){
   const raw=rows.results.find(r=>r.k==='s:'+id+':'+s);
   const data=raw?JSON.parse(raw.v):(approvedSubject(id,s)||{});
   const pub=data.published;
   const units:any={'1':[],'2':[],'3':[]};exam.subjects[s]={name:names[s],units,published:!!pub,minutes:mins[s]};
   exam.versions[s]=data.edition||0;exam.dates[s]=data.date||null;
   for(const g of a.grades){
     const rows=pub?.[g]||[];
     const full=rows.map(([c,n,p]:string[])=>[c,n,'','',p]);
     exam.common[g][s]=full.filter((u:string[])=>u[0]==='共通');
     units[g]=full.filter((u:string[])=>u[0]!=='共通');
     exam.selectionCounts[g][s]=2-exam.common[g][s].length;
   }
 }
 exam.version=id+'-'+Object.values(exam.versions).join('.');
 return exam;
}
async function active(db:Db){
 const r:any=await db.prepare('SELECT v FROM scope_entries WHERE k LIKE \'r:%\' ORDER BY k DESC LIMIT 1').first();
 return r?JSON.parse(r.v):initial;
}
async function previous(db:Db){
 const all=await db.prepare("SELECT v FROM scope_entries WHERE k LIKE 'r:%' ORDER BY k DESC").all<{v:string}>();
 return [...all.results.map(x=>JSON.parse(x.v)),initial,{year:2026,round:4,grades:['1','2','3']}];
}
async function campusAccess(user:string,token:string,readOnly=false){
 if((!readOnly&&!token)||typeof token!=='string'||token.length>4096)fail('校舎の編集パスワードを入力してください。',403);
 // School membership and credentials stay in Drive; use its current catalogue
 // so archiving the fourth round never breaks school access or campus login.
 const catalogResponse=await fetch(google,{method:'POST',headers:{'Content-Type':'text/plain;charset=utf-8'},body:JSON.stringify({action:'catalog'}),redirect:'follow'});
 if(!catalogResponse.ok)fail('校舎の設定を確認できませんでした。',503);
 const catalog:any=await catalogResponse.json();
 if(catalog.status!==200||typeof catalog.exam?.id!=='string')fail('校舎の設定を確認できませんでした。',503);
 const res=await fetch(google,{method:'POST',headers:{'Content-Type':'text/plain;charset=utf-8'},body:JSON.stringify({action:'state',campus:user,exam:catalog.exam.id,token}),redirect:'follow'});
 if(!res.ok)fail('校舎の認証を確認できませんでした。',503);
 const x:any=await res.json();
 if(x.status!==200||(!readOnly&&!x.canEdit))fail('校舎の編集権限を再確認してください。',403);
 return x.data?.schools||[];
}
function recordKey(s:string,g:string,sub:string){return s+':'+g+(sub==='social'?'':':'+sub);}
function recordsOf(raw:any,exam:any){
 const records:any={};
 for(const [k,r] of Object.entries<any>(raw||{})){
   const [,g,s='social']=k.split(':');
   if(exam.grades.includes(g)&&exam.versions[s]&&exam.versions[s]===r.edition)records[k]=r.record;
 }
 return records;
}
function validateRecord(exam:any,g:string,s:string,record:any){
 if(!ids.includes(s)||!exam.grades.includes(g)||!exam.subjects[s].published)fail('未公開または対象外の教科・学年です。');
 const count=exam.selectionCounts[g][s],allowed=exam.subjects[s].units[g].map((u:any)=>u[0]);
 const {kind,codes,text}=record||{};
 if(!Array.isArray(codes)||new Set(codes).size!==codes.length||codes.some(c=>!allowed.includes(c)))fail('選択した単元を確認してください。');
 if(kind==='alternate'&&codes.length<count&&typeof text==='string'&&text.trim()&&text.length<=500)return {kind,codes,text:text.trim()};
 if(kind==='units'&&codes.length===count)return {kind,codes};
 fail('単元の選択数を確認してください。');
}
async function campus(db:Db,a:any,b:any){
 const c=b.campus,id=keyOf(a);
 if(!Object.hasOwn(campuses,c))fail('校舎を選んでください。');
 const schoolKey='m:'+c, recKey='c:'+id+':'+c;
 const [master,r,exam]=await Promise.all([get(db,schoolKey),get(db,recKey),catalog(db,a)]);
 const records=recordsOf(r.items,exam);
 if(b.action==='state'){
    const schools=master.schools||await campusAccess(c,'',true);
    return {data:{schools,records},revision:master.rev,examVersion:exam.version};
 }
 const base=await campusAccess(c,b.token),schools=master.schools||base;
 if(b.action==='save'){
    const list=b.data?.schools;
    if(!Array.isArray(list)||!list.length||list.length>500)fail('中学校一覧を確認してください。');
    const seen=new Set();
    const normalized=list.map((s:any)=>{
      if(!s||typeof s.id!=='string'||s.id.length>100||!s.id||s.id.includes(':')||seen.has(s.id)||typeof s.name!=='string'||!s.name.trim()||s.name.length>80||!Array.isArray(s.grades)||s.grades.some((g:number)=>![1,2,3].includes(g)))fail('中学校と在籍学年を確認してください。');
      seen.add(s.id);return {id:s.id,name:s.name,grades:s.grades};
    });
    if(schools.some((s:any)=>!seen.has(s.id))||b.revision!==master.rev)fail('中学校の設定が変更されました。再読み込みしてください。',409);
    await put(db,schoolKey,{schools:normalized},master.rev,id);
    return {revision:master.rev+1};
 }
 const g=String(b.grade);
 if(!a.grades.includes(g)||!schools.some((s:any)=>s.id===b.school&&(s.grades||[1,2,3]).includes(Number(g))))fail('中学校と学年を確認してください。');
 if(!Array.isArray(b.changes)||!b.changes.length||b.changes.length>5)fail('変更した教科を選んでください。');
 const items=r.items||{},checks:[string,number][]=[[schoolKey,master.rev]];
 for(const change of b.changes){
    const sub=change.subject,k=recordKey(b.school,g,sub);
    const rec=validateRecord(exam,g,sub,change.record);
    const seen=await subjectState(db,id,sub);
    if(b.versions?.[sub]!==exam.versions[sub]||seen.edition!==exam.versions[sub])fail('教科の範囲が更新されました。再読み込みしてください。',409,{code:'EXAM_CHANGED'});
    checks.push(['s:'+id+':'+sub,seen.rev]);
    const orig=records[k]??null,expect=change.expected??null;
    if(JSON.stringify(orig)!==JSON.stringify(expect))fail('同じ範囲が他の画面で変更されました。',409,{code:'RANGE_CONFLICT',data:{schools,records},revision:master.rev,subjects:[sub]});
    items[k]={edition:seen.edition,record:rec};
 }
 await put(db,recKey,{items},r.rev,id,checks);
 return {data:{schools,records:recordsOf(items,exam)},revision:master.rev};
}
export async function service(db:Db,secret:string,b:any){
 const a=await active(db),id=keyOf(a);
 if(b.action==='catalog')return {exam:await catalog(db,a)};
 if(b.action!=='history'&&b.exam&&b.exam!==id)fail('次の回が始まっています。再読み込みしてください。',409,{code:'EXAM_CHANGED'});
 if(['state','save','save-ranges'].includes(b.action))return campus(db,a,b);
 const role=String(b.key||'').split('.')[0];
 if(!secret||![...ids,'admin'].includes(role))fail('教科担当者の専用リンクから開いてください。',403);
 const auth=await get(db,'auth:'+role);
 if(await scopeKey(secret,role,auth.rev)!==b.key)fail('リンクが無効です。新しい担当者用リンクを確認してください。',403);
 if(b.action==='history'){
   const rounds=await previous(db),selected=rounds.find(x=>keyOf(x)===b.exam)||a;
   const past:any=keyOf(selected)==='2026-4'?{...archive,...selected}:await catalog(db,selected);
   if(role==='admin')return {rounds,exam:past};
   if(!ids.includes(role)||keyOf(selected)===id)fail('前回の登録を確認してください。',403);
   const rows:any={};
   for(const g of selected.grades)rows[g]=[...(past.common?.[g]?.[role]||[]),...past.subjects[role].units[g]];
   return {grades:selected.grades,rows};
 }
 if(role==='admin'){
    if(b.action==='start'){
      if(b.exam!==id||!['12','123'].includes(b.grades))fail('対象学年を選んでください。');
      const n={...next(a),grades:b.grades.split('')};
      await put(db,'r:'+keyOf(n),n,0,id);return {started:keyOf(n)};
    }
    if(b.action==='rotate'){
      if(!ids.includes(b.subject))fail('教科を確認してください。');
      const k='auth:'+b.subject,token=await get(db,k);
      await put(db,k,{},token.rev,id);
    }else if(b.action!=='open')fail('操作を確認してください。',403);
    const editors=await Promise.all(ids.map(async s=>{
       const [state,code]=await Promise.all([subjectState(db,id,s),get(db,'auth:'+s)]);
       return {id:s,key:await scopeKey(secret,s,code.rev),published:!!state.published,dirty:!!state.dirty,updated:state.updated||null,editor:state.editor||'',date:state.date||null};
    }));
    return {editors,role,a};
 }
 const k='s:'+id+':'+role,current=await subjectState(db,id,role);
 if(b.action==='open')return {a,role,current,previousId:keyOf((await previous(db))[1])};
 if(!['draft','publish'].includes(b.action)||b.exam!==id)fail('操作を確認してください。',403);
 if(!Number.isInteger(b.rev)||b.rev!==current.rev)fail('他の端末で更新されています。入力を控えてから再読み込みしてください。',409);
 const publish=b.action==='publish';
 let draft;try{draft=clean(b.draft,a,publish)}catch(e:any){fail(e.message);}
 const editor=String(b.editor||'').trim().slice(0,50);
 if(publish&&!editor)fail('担当者名を入力してください。');
 const stamp=new Date().toISOString(),v:any={...current,draft,editor,updated:stamp,dirty:!publish};delete v.rev;
 if(publish){
   if(current.published&&JSON.stringify(current.published)!==JSON.stringify(draft)&&!b.confirmChange)fail('再公開の確認が必要です。');
   const change=!current.published||a.grades.some((g:string)=>JSON.stringify(current.published[g].map((u:any)=>u.slice(0,2)))!==JSON.stringify(draft[g].map((u:any)=>u.slice(0,2))));
   v.edition=(current.edition||0)+(change?1:0);v.published=draft;v.date=stamp;
 }
 await put(db,k,v,current.rev,id,[['auth:'+role,auth.rev]]);
 return {a,role,current:{...v,rev:current.rev+1}};
}
