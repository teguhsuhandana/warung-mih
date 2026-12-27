/**
 * Membaca CSV, TSV, atau Excel .xlsx menjadi baris teks (sheet pertama).
 * XLSX dibaca melalui API browser bawaan, tanpa dependensi tambahan.
 */
export interface Table { rows: string[][]; source: string; }
export async function readTable(file: File): Promise<Table> {
  const ext=file.name.toLowerCase().split(".").pop()??"";
  const buf=new Uint8Array(await file.arrayBuffer());
  if(!buf.length)throw new Error("File kosong.");
  const zip=buf[0]===0x50&&buf[1]===0x4b;
  if(ext==="xls"||(buf[0]===0xd0&&buf[1]===0xcf))throw new Error("Format .xls lama belum didukung. Simpan ulang sebagai .xlsx atau CSV.");
  if(ext==="xlsx"||ext==="xlsm"||zip){if(!zip)throw new Error("File Excel rusak atau bukan .xlsx.");return readXlsx(buf);}
  return readDelimited(decodeText(buf));
}
function decodeText(buf:Uint8Array){if(buf[0]===255&&buf[1]===254)return new TextDecoder("utf-16le").decode(buf.subarray(2));if(buf[0]===254&&buf[1]===255)return new TextDecoder("utf-16be").decode(buf.subarray(2));try{return new TextDecoder("utf-8",{fatal:true}).decode(buf).replace(/^﻿/,"");}catch{return new TextDecoder("windows-1252").decode(buf);}}
function readDelimited(text:string):Table{
 const first=text.split(/\r?\n/).find(x=>x.trim())??"";const count=(c:string)=>first.split(c).length-1;const sep=count("\t")>0?"\t":count(";")>count(",")?";":",";
 const rows:string[][]=[];let row:string[]=[];let cell="";let quoted=false;
 for(let i=0;i<text.length;i++){const ch=text[i];if(quoted){if(ch==='"'){if(text[i+1]==='"'){cell+='"';i++;}else quoted=false;}else cell+=ch;}else if(ch==='"'&&cell==="")quoted=true;else if(ch===sep){row.push(cell);cell="";}else if(ch==="\n"||ch==="\r"){if(ch==="\r"&&text[i+1]==="\n")i++;row.push(cell);rows.push(row);row=[];cell="";}else cell+=ch;}
 if(cell!==""||row.length){row.push(cell);rows.push(row);}return{rows:rows.map(r=>r.map(c=>c.trim())),source:sep==="\t"?"TSV":"CSV"};
}
type Entry={method:number;size:number;offset:number};
function zipEntries(buf:Uint8Array){const dv=new DataView(buf.buffer,buf.byteOffset,buf.byteLength);let eocd=-1;for(let i=buf.length-22;i>=Math.max(0,buf.length-65557);i--){if(dv.getUint32(i,true)===0x06054b50){eocd=i;break;}}if(eocd<0)throw new Error("File Excel rusak.");const total=dv.getUint16(eocd+10,true);let p=dv.getUint32(eocd+16,true);const out=new Map<string,Entry>();const dec=new TextDecoder();for(let n=0;n<total;n++){if(dv.getUint32(p,true)!==0x02014b50)break;const method=dv.getUint16(p+10,true),size=dv.getUint32(p+20,true),nl=dv.getUint16(p+28,true),el=dv.getUint16(p+30,true),cl=dv.getUint16(p+32,true),local=dv.getUint32(p+42,true),name=dec.decode(buf.subarray(p+46,p+46+nl)),ln=dv.getUint16(local+26,true),le=dv.getUint16(local+28,true);out.set(name,{method,size,offset:local+30+ln+le});p+=46+nl+el+cl;}return out;}
async function unzipText(buf:Uint8Array,e:Entry){const raw=buf.slice(e.offset,e.offset+e.size);if(e.method===0)return new TextDecoder().decode(raw);if(e.method!==8)throw new Error("Kompresi Excel tidak didukung.");if(typeof DecompressionStream==="undefined")throw new Error("Browser belum mendukung pembacaan .xlsx. Simpan sebagai CSV.");return new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).text();}
const xml=(s:string)=>new DOMParser().parseFromString(s,"application/xml");const tags=(n:Document|Element,name:string)=>Array.from(n.getElementsByTagNameNS("*",name));const textOf=(el:Element)=>tags(el,"t").filter(t=>t.parentElement?.localName!=="rPh").map(t=>t.textContent??"").join("");
function colIndex(ref:string){let n=0;for(const ch of ref){const c=ch.charCodeAt(0);if(c<65||c>90)break;n=n*26+c-64;}return n-1;}
async function readXlsx(buf:Uint8Array):Promise<Table>{
 const files=zipEntries(buf);const get=async(name:string)=>{const e=files.get(name);return e?unzipText(buf,e):null;};let sheetPath="xl/worksheets/sheet1.xml",sheetName="Sheet1";const wb=await get("xl/workbook.xml"),rels=await get("xl/_rels/workbook.xml.rels");
 if(wb){const first=tags(xml(wb),"sheet")[0];if(first){sheetName=first.getAttribute("name")??sheetName;const rid=first.getAttributeNS("http://schemas.openxmlformats.org/officeDocument/2006/relationships","id")??first.getAttribute("r:id");const rel=rels?tags(xml(rels),"Relationship").find(r=>r.getAttribute("Id")===rid):undefined;const target=rel?.getAttribute("Target");if(target)sheetPath=target.startsWith("/")?target.slice(1):"xl/"+target.replace(/^\.\//,"");}}
 const sheet=await get(sheetPath);if(!sheet)throw new Error("Sheet Excel tidak ditemukan.");const sst=await get("xl/sharedStrings.xml"),strings=sst?tags(xml(sst),"si").map(textOf):[];const rows:string[][]=[];
 for(const r of tags(xml(sheet),"row")){const at=Number(r.getAttribute("r"))-1;while(at>rows.length&&rows.length<100000)rows.push([]);const row:string[]=[];let next=0;for(const c of tags(r,"c")){const ref=c.getAttribute("r"),i=ref?colIndex(ref):next;next=i+1;const t=c.getAttribute("t"),v=tags(c,"v")[0]?.textContent??"";let val:string;if(t==="s")val=strings[Number(v)]??"";else if(t==="inlineStr")val=textOf(c);else if(t==="b")val=v==="1"?"TRUE":"FALSE";else if(t==="str"||t==="e"||v===""||!Number.isFinite(Number(v)))val=v;else val=String(Math.round(Number(v)*100)/100);while(row.length<i)row.push("");row[i]=val.trim();}rows.push(row);}
 return{rows,source:"sheet "+sheetName};
}
