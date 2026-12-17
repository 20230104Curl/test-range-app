// Preserve campus credentials in the existing login service. Read current
// curriculum and current-round selections from the subject publication API.
(() => {
 const send=window.fetch.bind(window),sessions=new Map();
 const url='https://mogi-subject-ranges.a-yang.chatgpt.site/api/round';
 let catalog;
 window.fetch=async(input,options={})=>{
   if(typeof input!=='string'||!input.startsWith('/api/'))return send(input,options);
   const path=new URL(input,location.origin);
   const action=path.pathname.slice(5),account=['login','password'].includes(action);
   const body=options.body?JSON.parse(options.body):Object.fromEntries(path.searchParams);
   body.action=action;
   const session=sessions.get(body.campus);
   if(['save','save-ranges','password'].includes(action))body.token=session||'';
   if(action==='save-ranges')body.versions=catalog?.versions;
   if(action==='save')body.data={schools:body.data.schools};
   const res=await send(account?window.RANGE_API_URL:url,{
      method:'POST',headers:{'Content-Type':'text/plain;charset=utf-8'},body:JSON.stringify(body),
      cache:'no-store',credentials:'omit',redirect:'follow',referrerPolicy:'no-referrer'
   });
   const result=await res.json();
   if(action==='catalog'&&result.exam&&!catalog)catalog=result.exam;
   if(result.token&&account){sessions.set(body.campus,result.token);delete result.token;}
   if(result.status===403)sessions.delete(body.campus);
   if(action==='state')result.canEdit=Boolean(session);
   if(result.code==='EXAM_CHANGED')window.CurrentExam?.expire();
   if(action==='state'&&catalog&&result.examVersion&&result.examVersion!==catalog.version){
     if(!window.rangeBusy?.())location.reload();
     throw Error('新しい範囲が公開されました。再読み込みしてください。');
   }
   return new Response(JSON.stringify(result),{status:result.status||res.status,headers:{'Content-Type':'application/json'}});
 };
})();
