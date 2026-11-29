import {readFile,writeFile,mkdir} from "node:fs/promises";
import path from "node:path";
import {fileURLToPath} from "node:url";
import {createHash} from "node:crypto";
import {inflateSync} from "node:zlib";
const root=path.dirname(fileURLToPath(import.meta.url));
const source=JSON.parse(await readFile(path.join(root,"prompts.json"),"utf8"));
const hashes=new Set();
for(const item of source.entries) {
  let bytes;
  try {bytes=await readFile(path.join(root,"originals",item.file));}catch{item.status="planned";continue;}
  if(!bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])))throw new Error("Invalid PNG "+item.file);
  const width=bytes.readUInt32BE(16),height=bytes.readUInt32BE(20);
  const idat=[];let ended=false;
  for(let p=8;p+12<=bytes.length;){const len=bytes.readUInt32BE(p);const type=bytes.toString("ascii",p+4,p+8);if(p+len+12>bytes.length)throw new Error("Truncated PNG "+item.file);if(type==="IDAT")idat.push(bytes.subarray(p+8,p+8+len));if(type==="IEND"){ended=true;break;}p+=len+12;}
  if(!ended || !idat.length)throw new Error("Incomplete PNG "+item.file);
  const raw=inflateSync(Buffer.concat(idat));
  const sha256=createHash("sha256").update(bytes).digest("hex");
  if(hashes.has(sha256))throw new Error("Duplicate PNG "+item.file);
  hashes.add(sha256);
  Object.assign(item,{status:"generated",width,height,bytes:bytes.length,sha256,decodedBytes:raw.length});
}
const entries=source.entries.map(({prompt,artDirection,...item})=>item);
await writeFile(path.join(root,"manifest.json"),JSON.stringify({date:source.date,generator:source.generator,base:source.base,status:"Статичные концепции для выбора оформления",generated:hashes.size,total:50,entries},null,2)+"\n");
await writeFile(path.join(root,"concepts.js"),"window.PAPER_CONCEPTS = "+JSON.stringify(entries,null,2)+";\n");
console.log(JSON.stringify({generated:hashes.size,total:50,unique:hashes.size}));
