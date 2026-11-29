import assert from "node:assert/strict";
import {readFile,readdir,stat,writeFile,mkdir} from "node:fs/promises";
import {createHash} from "node:crypto";
import vm from "node:vm";
import path from "node:path";
import {fileURLToPath} from "node:url";
const root=path.dirname(fileURLToPath(import.meta.url));
const read=name=>readFile(path.join(root,name),"utf8");
const manifest=JSON.parse(await read("manifest.json"));
const checks=[];
function check(name,condition){assert.ok(condition,name);checks.push(name);}
check("50 generated concepts",manifest.generated===50&&manifest.entries.length===50&&manifest.entries.every(item=>item.status==="generated"));
check("Exact 01-50 sequence",manifest.entries.every((item,index)=>item.number===index+1));
check("First series has 30 concepts",manifest.entries.filter(item=>item.batch===1).length===30);
check("Second series has 20 concepts",manifest.entries.filter(item=>item.batch===2).length===20);
check("Monochrome and neutral concepts form majority",manifest.entries.filter(item=>item.family==="mono").length>25);
const originals=(await readdir(path.join(root,"originals"))).sort();
check("Exactly 50 PNG files and no transfer files",originals.length===50&&originals.every(file=>/^\d{2}\.png$/.test(file)));
const hashes=new Set();
for(const item of manifest.entries){
 const bytes=await readFile(path.join(root,"originals",item.file));
 const hash=createHash("sha256").update(bytes).digest("hex");
 assert.equal(hash,item.sha256,"SHA "+item.file);
 assert.equal(bytes.length,item.bytes,"Size "+item.file);
 assert.equal(bytes.readUInt32BE(16),item.width,"Width "+item.file);
 assert.equal(bytes.readUInt32BE(20),item.height,"Height "+item.file);
 assert.ok(item.height>item.width,"Portrait "+item.file);
 assert.ok(item.decodedBytes>item.width*item.height,"Decoded pixel stream "+item.file);
 hashes.add(hash);
}
check("All 50 PNGs match recorded dimensions and SHA-256",hashes.size===50);
const context={window:{}};vm.runInNewContext(await read("concepts.js"),context);
check("Gallery data matches manifest",JSON.stringify(context.window.PAPER_CONCEPTS)===JSON.stringify(manifest.entries));
const html=await read("index.html");
const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(match=>match[1]);
check("Unique HTML IDs",new Set(ids).size===ids.length);
const gallery=await read("gallery.js");
for(const match of gallery.matchAll(/\$\("([^"]+)"\)/g)) assert.ok(ids.includes(match[1]),"Missing element "+match[1]);
check("All gallery element references exist",true);
for(const match of html.matchAll(/\b(?:href|src)="([^"]+)"/g)){
 const value=match[1];
 if(value==="#"||value.startsWith("#")){if(value.length>1)assert.ok(ids.includes(value.slice(1)),"Missing anchor "+value);continue;}
 assert.ok(!/^https?:/.test(value),"External dependency "+value);
 assert.ok((await stat(path.join(root,value))).isFile(),"Missing resource "+value);
}
check("Static resources and anchors resolve locally",true);
const textFiles=(await readdir(root)).filter(name=>/\.(html|css|js|mjs|md|json)$/.test(name));
for(const file of textFiles){
 const content=await read(file);
 assert.ok(!/[\u2013\u2014]/u.test(content),"Long dash in "+file);
 assert.ok(!/[A-Z]:[\\/]/.test(content),"Personal absolute path in "+file);
}
check("No long dashes or personal absolute paths in source files",true);
const sizes=manifest.entries.reduce((sum,item)=>sum+item.bytes,0);
const result={date:"2026-11-29",checkedAtUtc:new Date().toISOString(),scope:"File integrity, local resource references and JavaScript data consistency. No browser automation.",status:"PASS",checks,images:50,uniqueImages:hashes.size,series:[30,20],monochromeAndNeutral:manifest.entries.filter(item=>item.family==="mono").length,mutedAccent:manifest.entries.filter(item=>item.family==="accent").length,imageBytes:sizes,browser:"NOT RUN: local preview permission declined",sourceHashes:{}};
for(const file of ["index.html","styles.css","gallery.js","concepts.js","manifest.json","update-manifest.mjs","verify.mjs"]){result.sourceHashes[file]=createHash("sha256").update(await read(file)).digest("hex");}
await mkdir(path.join(root,"qa"),{recursive:true});await writeFile(path.join(root,"qa","file-checks.json"),JSON.stringify(result,null,2)+"\n");
console.log(JSON.stringify({status:result.status,checks:checks.length,images:50,series:result.series,monochromeAndNeutral:result.monochromeAndNeutral,mutedAccent:result.mutedAccent,imageBytes:sizes,browser:result.browser}));
