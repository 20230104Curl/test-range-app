import {useRef,useState} from 'react';
import {BookOpen, FileLock2, LockKeyhole, RefreshCw} from 'lucide-react';
import {ids, names} from '../lib/shared';
const staffPage='https://20230104curl.github.io/test-range-app/exam-admin.html';
const serviceOrigin='https://mogi-subject-ranges.a-yang.chatgpt.site';
export const href=(key:string)=>staffPage+'#key='+key;
const roles=['admin',...ids];
export const valid=(k:string)=>/^(admin|english|math|science|social|japanese)\.[0-9a-f]{64}$/.test(k);
export function fromUrl(s:string){
 try{
  const u=new URL(s.trim());
  if(![staffPage,serviceOrigin+'/'].includes(u.origin+u.pathname)||u.username||u.password)return '';
  const k=new URLSearchParams(u.hash.slice(1)).get('key')||'';
  return valid(k)?k:'';
 }catch{return ''}
}
export async function readPDF(file:File){
 const fail=()=>new Error('管理者用PDFの6つのリンクを確認できません。お渡しした元のPDFを選択してください。');
 if(!file||!file.size||file.size>36e6)throw fail();
 const bytes=new Uint8Array(await file.arrayBuffer());
 const str=new TextDecoder('latin1').decode(bytes);
 if(!str.startsWith('%PDF-'))throw fail();
 const values:any={};
 for(const match of str.matchAll(/https:\/\/(?:mogi-subject-ranges\.a-yang\.chatgpt\.site\/|20230104curl\.github\.io\/test-range-app\/exam-admin\.html)#key=([a-z]+\.[a-f0-9]{64})(?![a-f0-9])/g)){
   const k=match[1];if(!valid(k))continue;
   const role=k.split('.')[0];if(values[role]&&values[role]!==k)throw fail();values[role]=k;
 }
 if(!roles.every(r=>values[r]))throw fail();
 return values;
}
export async function api(payload:any){
 const controller=new AbortController();
 const reading=['open','catalog','history'].includes(payload.action);
 const timer=setTimeout(()=>controller.abort(),reading?8000:22000);
 try{
  const res=await fetch(serviceOrigin+'/api/round',{method:'POST',body:JSON.stringify(payload),headers:{'Content-Type':'text/plain'},referrerPolicy:'no-referrer',cache:'no-store',credentials:'omit',redirect:'error',signal:controller.signal});
  if(res.status>=500)throw new Error();
  const data=await res.json();
  if(!res.ok||data.error)throw Object.assign(new Error(data.error||'専用リンクを確認してください。'),{confirmed:true,status:res.status});
  if(payload.action==='open'&&(!data.a||!data.role||!payload.key.startsWith(data.role+'.')))throw new Error();
  return data;
 }catch(e:any){
   if(e.confirmed)throw e;
   throw Object.assign(new Error(reading?'共有先に接続できません。':'共有先から完了の返答がありません。接続後に状況を確認してください。'),{offline:true});
 }finally{clearTimeout(timer)}
}
export function Gate({enter,error,busy}:any){
 const [msg,setMsg]=useState(''),file=useRef<HTMLInputElement>(null),url=useRef<HTMLInputElement>(null);
 async function select(e:any){
   const f=e.target.files[0];e.target.value='';if(!f)return;
   setMsg('');
   try{const map=await readPDF(f);enter(map.admin,map)}catch(err:any){setMsg(err.message)}
 }
 function submit(){
   const k=fromUrl(url.current!.value);url.current!.value='';
   if(!k)return setMsg('お渡しした管理者用または教科別の専用リンクを貼り付けてください。');
   setMsg('');enter(k,null)
 }
 return <><header><div className="bar"><div className="brand"><BookOpen/><b>定期テスト模擬</b><span>教職員専用</span></div><nav><a href="campuses.html">校舎一覧</a></nav></div></header>
 <main className="center"><div className="top"><div><small className="eyebrow">出題範囲の登録</small><h1>管理画面を開く</h1></div></div>
 {(error||msg)&&<p className="error" role="alert">{msg||error}</p>}
 {busy?<div className="notice" role="status"><RefreshCw className="spin"/>共有先への接続を確認しています…</div>:<>
 <section className="box"><h2>管理者用PDFをお持ちの方</h2>
 <p>「管理者用・教科別専用リンク」のPDFを選ぶと、5教科の担当者用リンクをまとめて確認できます。</p>
 <input ref={file} type="file" accept=".pdf,application/pdf" hidden onChange={select}/>
 <div className="line"><button className="accent primary" onClick={()=>file.current?.click()}><FileLock2/>管理者用PDFを選択</button></div>
 <p className="tip">PDFはこの端末で読み取ります。ファイル自体は送信しません。管理用の認証情報で共有先に接続し、現在の公開状況を取得します。</p></section>
 <details><summary>専用リンクを貼り付けて開く</summary><div className="line unlock"><input ref={url} type="password" autoComplete="off" spellCheck={false} aria-label="専用リンク" placeholder="管理者用または教科別の専用リンク" onKeyDown={e=>{if(e.key==='Enter')submit()}}/><button className="accent" onClick={submit}><LockKeyhole/>開く</button></div><small>担当者は自分の教科のリンクを使ってください。管理者用PDFは共有しないでください。</small></details>
 <p className="muted">共有先に接続できない場合も、PDFから教科別のリンクをコピーできます。公開状況の確認や変更には接続が必要です。</p></>}</main></>
}
const enc=new TextEncoder();
const storageName=(role:string,exam:string)=>'mogi.v1.'+exam+'.'+role;
async function cryptoKey(k:string){
 const h=await crypto.subtle.digest('SHA-256',enc.encode('mogi-device-draft-v1|'+k));
 return crypto.subtle.importKey('raw',h,{name:'AES-GCM'},false,['encrypt','decrypt']);
}
export async function localDraft(k:string,exam:string,value?:any){
 const name=storageName(k.split('.')[0],exam);
 const c=await cryptoKey(k);
 if(value){
   const iv=crypto.getRandomValues(new Uint8Array(12));
   const data=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:enc.encode(name)},c,enc.encode(JSON.stringify(value)));
   localStorage.setItem(name,JSON.stringify([Array.from(iv),Array.from(new Uint8Array(data))]));return;
 }
 const row=localStorage.getItem(name);if(!row)return null;
 const [iv,data]=JSON.parse(row);
 const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:new Uint8Array(iv),additionalData:enc.encode(name)},c,new Uint8Array(data));
 return JSON.parse(new TextDecoder().decode(plain));
}
