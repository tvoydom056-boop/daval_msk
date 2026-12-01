import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
const sourceRoot=process.cwd();
const targetRoot=path.join(sourceRoot,'output/publish-20261129/repository');
const target=path.join(targetRoot,'assets/design-studies');
const sets=[
 ['design-studies-2026-11-28','Развороты семейных альбомов'],
 ['occasion-sites-2026-11-28','Сайты-подарки для пяти поводов'],
 ['calm-travel-2026-11-28','Спокойные сайты о путешествиях'],
 ['occasion-styles-2026-11-29','Новые стилистики сайтов-подарков'],
 ['bright-five-2026-11-29','Пять ярких сайтов'],
 ['povod-soft-five-2026-11-29','Пять мягких бумажных сайтов'],
 ['letopis-paper-three-2026-11-29','Три бумажных концепта Летописи'],
];
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const clean=value=>{
 if(typeof value==='string')return value.replace(/[\u2013\u2014]/g,'-')
  .replace(/C:[\\/]Users[\\/]daatva[\\/]Desktop[\\/]tmka[\\/]/gi,'')
  .replace(/output[\\/]album-warm[\\/]/g,'assets/design-studies/')
  .replace(/C:[\\/]Users[\\/][^\s"<>|]+/gi,'external-user-reference')
  .replace(/(^|[\s"'(])\/(?:Users|home)\/[^\s"<>|]+/g,'$1external-user-reference')
  .replace(/https:\/\/chatgpt\.com\/(?:library|share)[^\s"<>|]*/gi,'external-user-reference');
 if(Array.isArray(value))return value.map(clean);
 if(value&&typeof value==='object')return Object.fromEntries(Object.entries(value).map(([k,v])=>[clean(k),clean(v)]));
 return value;
};
fs.mkdirSync(target,{recursive:true});
const catalog={schemaVersion:1,date:'2026-11-29',status:'Статичные исследования для выбора дизайна. Интерфейс на PNG не подтверждает реализацию сайта.',origin:'Созданы ранее через OpenAI imagegen для проекта; пользовательские референсы могут содержать фотоматериалы. Это дизайн-исследования, не клиентские заказы или отзывы.',referencePolicy:'Промпты сохранены. Личные абсолютные пути удалены; внешние референсы отмечены external-user-reference и в репозиторий отдельно не добавляются.',sets:[]};
const copied=[];
for(const [id,title] of sets){
 const source=path.join(sourceRoot,'output/album-warm',id);
 const dest=path.join(target,id);fs.mkdirSync(dest,{recursive:true});
 const names=fs.readdirSync(source).sort();
 const metadata=names.filter(n=>/^(?:PROMPTS.*|manifest)\.json$/i.test(n));
 const noteFiles=names.filter(n=>/^README.*\.md$/i.test(n));
 const objects=[];
 const visit=value=>{if(value&&typeof value==='object'){if(value.file&&/\.png$/i.test(value.file))objects.push(value);for(const v of Object.values(value))visit(v);}};
 for(const file of metadata){const value=JSON.parse(fs.readFileSync(path.join(source,file),'utf8').replace(/^\uFEFF/,''));visit(value);fs.writeFileSync(path.join(dest,file),JSON.stringify(clean(value),null,2)+'\n');}
 for(const file of noteFiles){fs.writeFileSync(path.join(dest,file==='README.md'?'NOTES.md':file),clean(fs.readFileSync(path.join(source,file),'utf8')));}
 const entries=[];
 for(const file of names.filter(n=>/\.png$/i.test(n))){
  const bytes=fs.readFileSync(path.join(source,file));
  if(bytes.subarray(0,8).toString('hex')!=='89504e470d0a1a0a')throw new Error(`Invalid PNG: ${id}/${file}`);
  const info=objects.find(o=>path.basename(o.file)===file)||{};
  fs.writeFileSync(path.join(dest,file),bytes);
  const entry={id:file.replace(/\.png$/i,''),title:info.title||file.replace(/^\d+-/,'').replace(/\.png$/,'').replaceAll('-',' '),file:`${id}/${file}`,width:bytes.readUInt32BE(16),height:bytes.readUInt32BE(20),bytes:bytes.length,sha256:hash(bytes),source:`output/album-warm/${id}/${file}`};
  entries.push(entry);copied.push(entry);
 }
 const readme=`# ${title}\n\nСтатичные PNG для выбора стилистики. Нарисованные кнопки и плееры не являются работающим интерфейсом. Исходники перенесены без изменения байтов; размеры и SHA-256 записаны в [общем каталоге](../catalog.json).\n\nПромпты: ${metadata.filter(n=>/^PROMPTS/i.test(n)).map(n=>`[${n}](${n})`).join(', ')||'в исходной серии отдельных файлов промптов нет'}. Метаданные внешних референсов очищены от личных путей.\n\n| Изображение | Размер |\n| --- | --- |\n${entries.map(e=>`| [${e.title}](${path.basename(e.file)}) | ${e.width}x${e.height} |`).join('\n')}\n`;
 fs.writeFileSync(path.join(dest,'README.md'),readme);
 catalog.sets.push({id,title,directory:id,metadata,notes:noteFiles.map(n=>n==='README.md'?'NOTES.md':n),entries});
}
fs.writeFileSync(path.join(target,'catalog.json'),JSON.stringify(catalog,null,2)+'\n');
fs.writeFileSync(path.join(target,'README.md'),`# Дизайн-исследования\n\n${copied.length} исходных PNG из семи серий, сохранённых при подготовке Git от 29.11.2026. Это варианты для выбора дизайна; они не назначают новую основную версию сайтов. [Каталог](catalog.json) содержит относительные пути, происхождение, размеры и SHA-256.\n\n| Серия | PNG |\n| --- | --- |\n${catalog.sets.map(s=>`| [${s.title}](${s.id}/README.md) | ${s.entries.length} |`).join('\n')}\n\nОригинальные промпты и заметки перенесены вместе с сериями. Их исторические описания локальных проверок не подтверждают новый запуск. Личные абсолютные пути заменены относительными ссылками либо external-user-reference; внешние пользовательские референсы отдельно не публикуются. Дизайн-исследования могут сохранять фрагменты фото из референсов, поэтому их нельзя выдавать за заказы, отзывы или полностью вымышленные клиентские истории.\n\nГотовые интерактивные версии находятся в [concepts](../../concepts/), библиотека отдельных деталей - в [album-sprites](../album-sprites/README.md), связная демонстрационная история - в [stories/mothers-recipe](../stories/mothers-recipe/story.json). Новые изображения сначала ищем в этих каталогах и переиспользуем по ID.\n`);
fs.writeFileSync(path.join(sourceRoot,'output/publish-20261129/design-copy.json'),JSON.stringify({capturedAt:new Date().toISOString(),entries:copied},null,2)+'\n');
console.log(JSON.stringify({sets:catalog.sets.map(s=>({id:s.id,images:s.entries.length})),png:copied.length,bytes:copied.reduce((s,e)=>s+e.bytes,0)}));
