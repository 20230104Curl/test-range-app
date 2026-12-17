export const names:Record<string,string>={english:'英語',math:'数学',science:'理科',social:'社会',japanese:'国語'};
export const ids=Object.keys(names);
export const mins:Record<string,number>={english:30,math:30,science:20,social:20,japanese:25};
export const initial={year:2026,round:5,grades:['1','2']};
export const keyOf=(a:any)=>a.year+'-'+a.round;
export const title=(a:any)=>a.year+'年度　第'+a.round+'回 定期テスト模擬'+(a.round===5?'　学年末':'');
export const next=(a:any)=>({year:a.year+(a.round===5?1:0),round:a.round===5?1:a.round+1,grades:a.round===4?['1','2']:['1','2','3']});
export const letters='ABCDEFGHIJKLMNOPQRSTUVWXYZ';
export const codeAt=(i:number)=>letters[i];
export function clean(p:any,meta:any,publish:boolean){
  const out:any={};
  for(const g of meta.grades){
    if(!Array.isArray(p?.[g])||p[g].length>27)throw Error('中'+g+'の行数を確認してください。');
    const codes=new Set();
    out[g]=p[g].map((row:any)=>{
      if(!Array.isArray(row)||row.length!==3||row.some((x:any)=>typeof x!=='string'))throw Error('入力形式を確認してください。');
      const [raw,name,page]=row.map((x:string)=>x.trim());
      const code=raw.normalize('NFKC').toUpperCase();
      if(!/^(?:共通|[A-Z])$/.test(code)||codes.has(code))throw Error('中'+g+'の記号が重複しているか、A～Z・共通以外の文字です。');
      codes.add(code);
      if(name.length>500||page.length>300)throw Error('単元名は500字、教材・ページは300字以内で入力してください。');
      if(publish&&!name)throw Error('中'+g+'の'+code+'に単元名を入力してください。');
      return [code,name,page];
    });
    if(publish&&codes.size<2)throw Error('中'+g+'の単元を２つ以上入力してください。');
    if(publish)out[g].sort((a:string[],b:string[])=>(a[0]==='共通'?-1:b[0]==='共通'?1:a[0].localeCompare(b[0])));
  }
  return out;
}
