import {createRoot} from 'react-dom/client';
import {api,Gate,href,valid,localDraft,fromUrl} from './access';
import {initial} from '../lib/shared';
import {useState,useEffect} from 'react';
import {BookOpen,Clipboard,ClipboardCheck,Plus,Trash2,Printer,LockKeyhole,History,Save,Check,Eye,RefreshCw,Globe,ChevronDown} from 'lucide-react';
import {names,mins,ids,letters,keyOf,title,next,clean} from '../lib/shared';
const home='https://20230104curl.github.io/test-range-app/';
const when=(s:string)=>s?new Date(s).toLocaleString('ja-JP',{timeZone:'Asia/Tokyo',month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'}):'';
const blank=(i:number)=>[letters[i],'',''];
const page=(u:string[])=>u[4]||[u[2],u[3]?'P'+u[3]:''].filter(Boolean).join(' ');
function show(e:any,g:string,id:string){
 return [...(e.common?.[g]?.[id]||[]),...e.subjects[id].units[g]].map((r:string[])=>[r[0],r[1],page(r)]);
}
function Units({rows}:{rows:string[][]}){
 return <ul className="units">{rows.map(([code,n,p],i)=><li key={i}><strong>{code}</strong><div>{n}{p&&<small>{p}</small>}</div></li>)}</ul>
}
function readPaste(s:string){
 const dest:string[][]=[];
 for(const line of s.trim().split(/\r?\n/)){
  const cols=line.split('\t').map(t=>t.trim());
  if(!line.trim()||['記号','単元名'].includes(cols[0]))continue;
  const code=cols[0].normalize('NFKC').toUpperCase();
  const auto=letters[dest.filter(x=>x[0]!=='共通').length];
  if(/^(共通|[A-Z])$/.test(code)&&cols.length>=2)dest.push([code,cols[1],cols.slice(2).join('　')]);
  else dest.push([auto,cols[0],cols.slice(1).join('　')]);
 }
 if(!dest.length||dest.length>27)throw Error('１行１単元で貼り付けてください。');
 return dest;
}
export default function Screen(){
 const [key,setKey]=useState(''),[me,setMe]=useState<any>(),[all,setAll]=useState<any>(),[grade,setGrade]=useState('1');
 const [dirty,mark]=useState(false),[busy,setBusy]=useState(false),[draft,setDraft]=useState<any>({}),[name,setName]=useState('');
 const [note,say]=useState(''),[error,warn]=useState(''),[mode,setMode]=useState('edit'),[pasted,setPasted]=useState('');
 const [ng,setNg]=useState('123'),[copied,setCopied]=useState(''),[modal,setModal]=useState(''),[old,setOld]=useState<any>();
 const [ready,setReady]=useState(false),[offline,off]=useState(false),[device,remember]=useState<any>(null);
 const [cache,hold]=useState<any>(null),[limited,limit]=useState(false);
 function apply(data:any){
   setMe(data);if(!data.current){setNg(next(data.a).grades.join(''));return;}
   setName(data.current.editor||'');
   const d=data.current.draft||{};
   setDraft(Object.fromEntries(data.a.grades.map((g:string)=>[g,d[g]?.length?d[g]:[0,1,2,3].map(blank)])));mark(false);
 }
 async function open(k:string,map:any=null){
   if(!valid(k)){warn('専用リンクを確認してください。');setReady(true);return}
   setKey(k);hold(map);warn('');say('');setBusy(true);off(false);limit(false);setReady(false);
   let data:any;
   const scope=k.split('.')[0];
   try{
     try{data=await api({action:'open',key:k})}
     catch(e:any){
       if(!e.offline)throw e;
       if(scope==='admin'&&!map)throw Error('共有先に接続できません。管理者用PDFを選択すると教科別リンクを取り出せます。');
       off(true);limit(true);
       data=scope==='admin'?{role:scope,editors:ids.map(id=>({id,key:map[id]})),a:initial}:{role:scope,current:{rev:0},a:initial};
     }
     apply(data);
     if(data.current){
       try{remember(await localDraft(k,keyOf(data.a)))}catch{remember(null)}
     }
     if(data.previousId)setOld(await api({action:'history',key:k,exam:data.previousId}));
     if(data.role==='admin'&&data.a!==initial)setAll(await api({action:'history',key:k}));
   }catch(e:any){warn(e.message);if(!data)setKey('');}
   finally{setReady(true);setBusy(false)}
 }
 useEffect(()=>{
   const k=fromUrl(location.href);
   if(location.hash)history.replaceState(null,'',location.pathname);
   if(k)open(k);else setReady(true);
   const reset=()=>location.reload();window.addEventListener('hashchange',reset);
   return()=>window.removeEventListener('hashchange',reset);
 },[]);
 useEffect(()=>{const leave=(e:BeforeUnloadEvent)=>{if(dirty||pasted){e.preventDefault();e.returnValue=''}};window.addEventListener('beforeunload',leave);return()=>window.removeEventListener('beforeunload',leave)},[dirty,pasted]);
 const role=me?.role,a=me?.a||all?.exam;
 const admin=role==='admin',editing=!!role&&!admin;
 const changed=()=>{mark(true);say('');warn('');setMode('edit')};
 function update(rows:string[][]){setDraft({...draft,[grade]:rows});changed()}
 function choose(g:string){if(pasted.trim())return warn('貼り付けた単元を取り込むか、貼り付け欄を空にしてください。');setGrade(g);warn('');}
 function content(){
   const data:any={};for(const g of a.grades)data[g]=draft[g].filter((r:string[])=>r[1].trim()||r[2].trim());
   return data;
 }
 function validate(){
   if(pasted.trim())throw Error('貼り付けた単元を先に取り込んでください。');
   if(!name.trim())throw Error('担当者名を入力してください。');
   return clean(content(),a,true)
 }
 function showPreview(){
   try{validate();warn('');setMode('preview');scrollTo(0,0)}catch(e:any){warn(e.message)}
 }
 async function op(action:string,subject?:string){
   if(busy||offline||limited)return;
   setBusy(true);warn('');say('');setModal('');
   try{
    if(pasted.trim())throw Error('貼り付けた単元を取り込んでください。');
    const extras=editing?{draft:action==='publish'?validate():clean(content(),a,false),rev:me.current.rev,editor:name,confirmChange:true}:{subject,grades:ng};
    const data=await api({action,key,exam:keyOf(a),...extras});
    if(action==='start'){setGrade('1');setAll(null);await open(key,cache);return;}
    apply(data);setMode('edit');say(({draft:'下書きを保存しました。公開内容は変わりません。',publish:names[role]+'の範囲を公開しました。',rotate:'専用リンクを再発行しました。以前のリンクは使えません。'} as any)[action]);
   }catch(e:any){warn(e.message);if(e.offline)off(true)}
   finally{setBusy(false)}
 }
 async function changeRound(v:string){setBusy(true);try{const d=await api({action:'history',exam:v,key});setAll(d);if(!d.exam.grades.includes(grade))setGrade('1')}catch(e:any){warn(e.message)}finally{setBusy(false)}}
 function paste(){
   try{const r=readPaste(pasted);clean({[grade]:r},{grades:[grade]},false);
     if(content()[grade].length&&!confirm('中'+grade+'の入力を貼り付けた内容に置き換えますか？'))return;
     update(r);setPasted('');
   }catch(e:any){warn(e.message)}
 }
 const copy=async(entry:any)=>{try{await navigator.clipboard.writeText(href(entry.key));setCopied(entry.id);setTimeout(()=>setCopied(''),2400)}catch{prompt('この教科の担当者だけに共有してください。',href(entry.key))}};
 async function saveHere(){
   if(pasted.trim())return warn('貼り付けた単元を先に取り込んでください。');
   setBusy(true);
   try{
     const data={draft:content(),name,at:new Date().toISOString()};
     await localDraft(key,keyOf(a),data);
     remember(data);mark(false);warn('');say('この端末に保存しました。共有先には未反映です。');
     return true;
   }catch{warn('端末に保存できません。入力内容を別に控えてください。');return false}
   finally{setBusy(false)}
 }
 function restore(){
   if(!device)return;
   if((dirty||pasted||a.grades.some((g:string)=>content()[g].length))&&!confirm('画面の入力を、端末に保存した下書きに置き換えますか？　共有中の内容は変わりません。'))return;
   setPasted('');setName(device.name||'');setDraft(Object.fromEntries(a.grades.map((g:string)=>[g,device.draft[g]?.length?device.draft[g]:[0,1,2,3].map(blank)])));changed();
   say('端末の下書きを読み込みました。内容を確認してから共有先に保存・公開してください。');
 }
 async function retry(){
   if(editing&&(dirty||pasted)&&!await saveHere())return;
   setGrade('1');setMode('edit');setAll(null);setMe(null);setOld(null);remember(null);setModal('');await open(key,cache)
 }
 if(!ready||!me)return <Gate enter={open} busy={!ready||busy} error={error}/>;
 const listed=all?ids.filter(id=>all.exam.subjects[id].published!==false).length:0;
 return <>
 <header><div className="bar"><div className="brand"><BookOpen size={24}/><b>定期テスト模擬</b><span>{admin?'担当者管理':editing?'教科担当者用':'範囲表'}</span></div><nav>{key&&<a href="ranges.html" target="_blank" rel="noreferrer">公開中の範囲表</a>}<a href={home+'campuses.html'}>校舎一覧</a></nav></div></header>
 <main>
 <div className="statusline noprint"><div className="line"><span className={offline?'muted':'online'}>{offline?'共有先に未接続':'共有先に接続中'}</span>{!offline&&<button className="quiet" disabled={busy} onClick={retry}><RefreshCw/>最新の状態を確認</button>}</div><a href="exam-admin.html">画面を閉じる</a></div>
 {offline&&<div className="offline" role="status"><p><b>共有先に接続できません。</b> {admin?(limited?'PDFにある5教科のリンクを利用できます。再発行後は以前のリンクが使えない場合があります。公開状況の確認と変更には接続が必要です。':'リンクの再発行や実施回の変更は、共有先に再接続してから行ってください。'):'この端末で下書きを作成できます。共有保存と公開は接続後に行ってください。再接続後は「端末の下書きを開く」で内容を確認できます。'}</p><button disabled={busy} onClick={retry}><RefreshCw/>再接続</button></div>}
 {editing&&device&&<div className="localState noprint">この端末の下書き　{when(device.at)}<button disabled={busy} onClick={restore}>端末の下書きを開く</button></div>}
 {error&&<p className="error" role="alert">{error}</p>}{note&&<p className="good" role="status">{note}</p>}
 {a&&<div className="top"><div><small className="eyebrow">{limited&&admin?'管理者保管用PDF':title(admin&&all?all.exam:a)}</small><h1>{admin?(limited?'管理画面　教科別リンク':'管理者用　範囲表と公開状況'):editing?names[role]+'の出題範囲':all&&keyOf(a)!==keyOf(all.rounds[0])?'過去の範囲表':'出題範囲一覧'}</h1></div>
 {all&&<div className="line noprint">{admin&&<label className="sel"><History/><select aria-label="実施回" value={keyOf(all.exam)} disabled={busy} onChange={e=>changeRound(e.target.value)}>{all.rounds.map((x:any,i:number)=><option key={keyOf(x)} value={keyOf(x)}>{x.year}年度 第{x.round}回 {i===0?'（最新）':''}</option>)}</select><ChevronDown/></label>}<button onClick={()=>window.print()}><Printer/>印刷</button></div>}
 {editing&&<span className="meta">{mins[role]}分　／　50点 × ２単元</span>}
 </div>}
 {all&&<>
 {admin&&<h2>{title(all.exam)}　{keyOf(all.exam)!==keyOf(a)&&"［過去の範囲・管理者用］"}</h2>}<div className="divide"><div className="tabs">{all.exam.grades.map((g:string)=><button key={g} aria-pressed={grade===g} onClick={()=>setGrade(g)}>中{g}</button>)}</div><b>{listed} / 5 教科公開</b></div>
 <div className="grid">{ids.map(id=>{const rr=show(all.exam,grade,id);return <section key={id}><h2>{names[id]}<small>{all.exam.subjects[id].minutes?all.exam.subjects[id].minutes+'分':''}</small></h2>{rr.length?<><p className="detail">{all.exam.common?.[grade]?.[id]?.length?'共通 ＋ ':''}{all.exam.selectionCounts?.[grade]?.[id]||2}題選択</p><Units rows={rr}/></>:<p className="empty">準備中</p>}</section>})}</div></>}
 {admin&&<>
 <h2 className="mdh">担当者用リンク{!limited&&"　／　"+title(a)}</h2><p className="desc">各教科の担当者に、その教科のリンクだけを渡してください。ご自身の担当教科は「開く」から入力できます。</p>
 <section className="list">{me.editors.map((e:any)=><div key={e.id} className="person"><h2>{names[e.id]}</h2><div>{limited?<span className="muted">公開状況は未確認</span>:<><b className={e.published?'ok':''}>{e.dirty?(e.published?'公開中・修正あり':'下書き'):e.published?'公開済み':'未入力'}</b><small>{e.editor} {when(e.updated)}</small></>}</div><div className="line"><button className="accent" onClick={()=>copy(e)}>{copied===e.id?<><ClipboardCheck/>コピー済み</>:<><Clipboard/>専用リンクをコピー</>}</button><a className="btn" target="_blank" rel="noreferrer" href={href(e.key)}>開く</a><button className="quiet" disabled={busy||offline} onClick={()=>setModal(e.id)}><RefreshCw/>再発行</button></div></div>)}</section>
 {!offline&&<details className="box"><summary>次の回を開始する</summary><p>{title(next(a))}を新しい初期表示にします。現在の範囲表は過去の回として保存されます。各教科のリンクはそのまま使えます。</p>
 <div className="line"><label className="sel"><select value={ng} aria-label="対象学年" onChange={e=>setNg(e.target.value)}><option value="123">中１・中２・中３</option><option value="12">中１・中２</option></select><ChevronDown/></label><button onClick={()=>setModal('start')} disabled={busy}>開始内容を確認</button></div></details>}
 </>}
 {editing&&<>
 <div className="notice"><LockKeyhole/><span>{me.current.published?'公開済みです。修正は再公開するまで反映されません。':'このリンクで編集できるのは'+names[role]+'のみです。下書きは生徒に表示されません。'}</span></div>
 <fieldset disabled={busy}>
 {mode==='edit'?<>
 <div className="editorHead"><div className="tabs">{a.grades.map((g:string)=><button key={g} aria-pressed={g===grade} onClick={()=>choose(g)}>中{g}<small>{content()[g].length}単元</small></button>)}</div>
 <label>担当者名 <input value={name} onChange={e=>{setName(e.target.value);changed()}} placeholder="氏名" maxLength={50}/></label></div>
 <section className="box">
 <div className="divide"><h2>中{grade}　{names[role]}</h2><span>共通を含めて２単元</span></div>
 {old&&old.grades.includes(grade)&&<details><summary>前回の単元・教材ページを参照</summary><Units rows={old.rows[grade].map((r:string[])=>[r[0],r[1],page(r)])}/></details>}
 <details><summary>Excelからまとめて入力</summary><p>「単元名・教材ページ」の２列、または「記号・単元名・教材ページ」の３列を貼り付けてください。</p><textarea rows={5} value={pasted} onChange={e=>setPasted(e.target.value)} placeholder="表のセルをコピーして貼り付け"/><button onClick={paste}>中{grade}に取り込む</button></details>
 <div className="entry sub"><b>記号</b><b>単元名</b><b>教材・ページ</b></div>
 {draft[grade].map((r:string[],i:number)=><div key={i} className="entry">
 {r.map((v,j)=><input key={j} aria-label={i+1+'行目 '+['記号','単元名','教材・ページ'][j]} value={v} maxLength={[2,500,300][j]} placeholder={['A','単元名を入力','教材名・ページ'][j]} onChange={e=>update(draft[grade].map((rr:string[],ix:number)=>ix!==i?rr:rr.map((q,jx)=>jx===j?e.target.value:q)))}/>)}
 <button className="quiet" aria-label={i+1+'行目を削除'} onClick={()=>{if((r[1]||r[2])&&!confirm('この行を削除しますか？'))return;update(draft[grade].filter((_:any,j:number)=>i!==j))}}><Trash2/></button></div>)}
 <button className="add" disabled={draft[grade].length>=27} onClick={()=>{const free=letters.split('').find(l=>!draft[grade].some((r:string[])=>r[0].toUpperCase()===l));update([...draft[grade],[free||'共通','','']])}}><Plus/>単元を追加</button>
 <small>記号はA～Zを使用します。全校共通の単元がある場合は記号を「共通」とします。空白の行は保存されません。</small>
 </section></>:<>
 <h2>公開前の確認　／　{names[role]}　{ name }</h2><div className="preview">{a.grades.map((g:string)=><section key={g} className="box"><h2>中{g}</h2><Units rows={clean(content(),a,true)[g]}/></section>)}</div>
 <p>「確定・公開」で、上の全学年の{names[role]}が生徒・校舎向けの範囲表に表示されます。</p>
 {me.current.published&&<p className="error">記号や単元名を変更して再公開すると、この教科は各校舎で再選択が必要になります。教材ページだけの修正では選択は維持されます。</p>}
 </>}
 <div className="foot">{error?<span role="alert">{error}</span>:<span>{busy?'処理中…':dirty?'未保存の変更があります':note||when(me.current.updated)}</span>}<div className="line">{mode==='edit'?<><button onClick={saveHere} className="local-save"><Save/>端末に保存</button>{!offline&&<button onClick={()=>op('draft')}><Save/>下書き保存</button>}<button className="accent" onClick={showPreview}><Eye/>公開前に確認</button></>:<><button onClick={()=>setMode('edit')}>修正する</button><button className="accent" disabled={offline} onClick={()=>setModal('publish')}><Globe/>{offline?'未接続・公開不可':'確定・公開'}</button></>}</div></div>
 </fieldset></>}
 {modal&&<div className="veil"><section className="box" role="dialog" aria-modal="true"><h2>{modal==='start'?title(next(a)):modal==='publish'?names[role]+'を公開':names[modal]+'の専用リンクを再発行'}</h2>
 <p>{modal==='start'?'対象は'+ng.split('').map(g=>'中'+g).join('・')+'。今の回は閲覧専用になり、全校舎の画面が新しい回に切り替わります。':modal==='publish'?'確認した内容を今すぐ公開します。他教科には影響しません。':'これまでのリンクは無効になります。登録済みの内容は残ります。'}</p>
 <div className="line"><button autoFocus onClick={()=>setModal('')}>戻る</button><button className="accent" onClick={()=>modal==='start'||modal==='publish'?op(modal):op('rotate',modal)}><Check/>{modal==='start'?'次の回を開始':modal==='publish'?'公開する':'再発行する'}</button></div>
 </section></div>}
 </main></>
}

createRoot(document.getElementById('root')!).render(<Screen/>);
