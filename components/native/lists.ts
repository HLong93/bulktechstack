import Papa from 'papaparse';
export type Sheet={name:string;fields:string[];rows:string[][];column:number};
export function parseList(text:string,name:string):Sheet|null {
 const {data,errors}=Papa.parse<string[]>(text.replace(/^\uFEFF/,''),{skipEmptyLines:true,delimitersToGuess:[',',';','\t']});
 if(errors.some(e=>e.type==='Quotes')||data.length<2||text.includes('\0'))return null;
 const [fields,...rows]=data;
 if(fields.every(x=>!x.trim())||rows.some(row=>row.length!==fields.length))return null;
 return {name,fields,rows,column:fields.findIndex(x=>/^(domain|website|site|url|host|company (domain|website))$/i.test(x.trim()))};
}
export function pasted(text:string):Sheet {
 const rows=text.split(/[\r\n\u2028\u2029]+/).map(x=>x.trim()).filter(Boolean).map(x=>[x]);
 return {name:'',column:0,fields:['Domain'],rows};
}
export function host(value:string){
 const raw=value.trim().replace(/^https?:\/\//i,'').split(/[/?#]/)[0];
 if(!raw||/[@:\s\\%]/.test(raw))return '';
 try {
 const h=new URL('https://'+raw).hostname.replace(/\.$/,'');
 if(h.length>253||!/^([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(h)||/\.(localhost|internal|home|lan|local|test|invalid|onion|arpa|example)$/.test(h))return '';
 return h;
 }catch{return ''}
}
export function prepare(sheet:Sheet){
 const hosts=sheet.rows.map(row=>host(row[sheet.column]||''));
 const counts=new Map<string,number>();
 for(const h of hosts)if(h)counts.set(h,(counts.get(h)||0)+1);
 return {hosts,counts,unique:Array.from(counts.keys())};
}
export function download(rows:string[][],name='preview.csv'){
 const csv=Papa.unparse(rows,{escapeFormulae:/^([\t\r\n]|\s*[=+@-])/});
 const link=document.createElement('a');
 link.href=URL.createObjectURL(new Blob(['\uFEFF',csv],{type:'text/csv;charset=utf-8'}));link.download=name;
 try{link.click()}finally{setTimeout(()=>URL.revokeObjectURL(link.href),60000)}
}
