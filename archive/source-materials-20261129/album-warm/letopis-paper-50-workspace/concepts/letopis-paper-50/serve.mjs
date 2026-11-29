import http from "node:http";
import {readFile,stat} from "node:fs/promises";
import path from "node:path";
import {fileURLToPath} from "node:url";
const root = path.dirname(fileURLToPath(import.meta.url));
const port = Number(process.env.PORT || 8797);
const types = {".html":"text/html; charset=utf-8",".css":"text/css; charset=utf-8",".js":"text/javascript; charset=utf-8",".json":"application/json; charset=utf-8",".png":"image/png",".md":"text/plain; charset=utf-8"};
const server = http.createServer(async (req,res) => {
  try {
    const pathname = decodeURIComponent(new URL(req.url,"http://localhost").pathname);
    if(pathname.split("/").some(part => part.startsWith(".") && part !== "")){res.writeHead(403);res.end();return;}
    let target = path.resolve(root,"." + pathname);
    if(target !== root && !target.startsWith(root + path.sep)){res.writeHead(403);res.end();return;}
    if((await stat(target)).isDirectory())target=path.join(target,"index.html");
    const bytes=await readFile(target);res.writeHead(200,{"Content-Type":types[path.extname(target)]||"application/octet-stream","Cache-Control":"no-store","X-Content-Type-Options":"nosniff"});res.end(bytes);
  } catch {res.writeHead(404,{"Content-Type":"text/plain; charset=utf-8"});res.end("Файл не найден");}
});
server.listen(port,"127.0.0.1",()=>console.log("Local: http://127.0.0.1:"+port+"/"));
