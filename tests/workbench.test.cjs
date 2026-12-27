const fs=require('fs'),assert=require('node:assert/strict'),path=require('path'),{JSDOM}=require('jsdom');
const dir=path.join(__dirname,'../addon/content');
const original=fs.readFileSync(path.join(dir,'workbench.xhtml'),'utf8');
const markup=original.replace(/<\?xml[^>]*\?>/,'').replace(/<window[^>]*>/,'<html><body>').replace(/<\/window>/,'</body></html>').replace(/html:/g,'').replace(/<script[^>]*\/>/g,'').replace(/<(select|div|textarea|p|span|h[12])([^>]*?)\/>/g,'<$1$2></$1>').replace(/<link[^>]*\/>/g,'');
const dom=new JSDOM(markup,{runScripts:'outside-only',url:'https://test.invalid'});
const w=dom.window;
const style=w.document.createElement("style");style.textContent=fs.readFileSync(path.join(dir,"workbench.css"),"utf8");w.document.head.appendChild(style);
w.confirm=()=>{throw Error("unexpected modal confirmation")};
let current='<h1>Demo</h1><h2>Research</h2><h3>Findings</h3><blockquote>Report findings.</blockquote>';
let source='template original',saved=[],requests=[];
const cfg={endpoint:'https://example.com/v1/chat/completions',approvedEndpoint:'https://example.com/v1/chat/completions',model:'test-model',approvedModel:'test-model',language:'简体中文',chunkSize:70000,context:'private context',template:'[item]Demo',fillRecall:false};
w.arguments=[{config:cfg,getSettings:()=>cfg,
 settingsOnly:false,item:{title:'Demo',id:1},attachments:[{id:2,label:'demo.pdf'}],defaultAttachment:2,
 templates:()=>['[item]Demo','[item]第二份名称非常长的精读模板'],secret:async()=>({key:'',remembered:false}),saveSettings:()=>{},storeSecret:async()=>{},clearSecret:async()=>{},
 render:async(key)=>{assert.equal(key,'[item]Demo');return {html:current,src:source}},fulltext:async()=>({text:'paper '.repeat(800),pages:3}),
 saveNote:async(k,s,h)=>{assert.equal(s,source);saved.push(h);return {title:'Demo'};}
}];
w.fetch=async(url,options)=>{
  const body=JSON.parse(options.body);requests.push(body);
  let content='evidence from segment';
  if(body.messages[0]?.content?.includes('返回一个且仅一个 JSON')) {
    const fields=JSON.parse(body.messages[1].content).fields;
    content=JSON.stringify(Object.fromEntries(fields.map(f=>[f.id,'tested answer\n- another point'])));
  }
  return {ok:true,json:async()=>({choices:[{message:{content},finish_reason:'stop'}],usage:{prompt_tokens:900,completion_tokens:120}})};
};
w.eval(fs.readFileSync(path.join(dir,'core.js'),'utf8'));
w.eval(fs.readFileSync(path.join(dir,'workbench.js'),'utf8'));
const wait=async(cond)=>{for(let i=0;i<100;i++){if(cond())return;await new Promise(r=>setTimeout(r,10));}throw new Error('timeout: '+w.document.getElementById('globalStatus').textContent);};
(async()=>{
 await wait(()=>w.document.querySelectorAll('#templateChoices input[type=radio]').length===2);
 const choices=w.document.querySelectorAll('#templateChoices input');
 assert.equal(choices[0].checked,true);
 // Ensure general full-width input styling does not consume the template-name column.
 const radioStyle=w.getComputedStyle(choices[0]);
 assert.equal(radioStyle.width,'16px');assert.equal(radioStyle.maxWidth,'16px');
 assert.equal(radioStyle.padding,'0px');
 const rowStyle=w.getComputedStyle(choices[0].parentElement);
 assert.equal(rowStyle.display,'grid');assert.match(rowStyle.gridTemplateColumns,/^18px minmax\(0(?:px)?,\s*1fr\)$/);
 assert.equal(w.getComputedStyle(w.document.getElementById('model')).width,'100%');
 assert.equal(w.document.getElementById('settingsPanel').hidden,true);
 assert.match(w.document.querySelectorAll('.template-choice')[1].textContent,/第二份名称非常长的精读模板/);
 choices[1].click();assert.equal(choices[1].checked,true);assert.equal(choices[0].checked,false);
 w.document.getElementById('refresh').click();await wait(()=>w.document.querySelector('#templateChoices input:checked').value==='[item]第二份名称非常长的精读模板');
 w.document.querySelector('#templateChoices input').click();
 w.document.getElementById('inspect').click();await wait(()=>w.document.getElementById('fields').textContent.includes('Findings'));
 // Simulate template edit between initial analysis and generation, with no plugin change.
 current+='<h3>New field</h3><blockquote>New prompt.</blockquote>';source='template edited';
 w.document.getElementById('generate').click();await wait(()=>!w.document.getElementById('saveNote').disabled);
 assert.equal(w.document.querySelectorAll('#preview textarea').length,2);
 assert.match(w.document.getElementById('globalStatus').textContent,/输入 900、输出 120 tokens/);
 assert.equal(requests.length,1); // 4800 chars: one direct request, not evidence + consolidation
 const direct=JSON.parse(requests[0].messages[1].content);assert.equal(direct.paper_text_or_evidence,'paper '.repeat(800));assert.equal(direct.research_context,'');
 assert.equal(saved.length,0); // preview before commit
 assert.equal(w.document.querySelector('#preview textarea').value,'- tested answer\n- another point');
 w.document.querySelector('#preview textarea').value='user edited answer\n* edited second';
 w.document.getElementById('saveNote').click();await wait(()=>saved.length===1);
 assert.match(saved[0],/<ul><li><p>user edited answer<\/p><\/li><li><p>edited second<\/p><\/li><\/ul>/);assert.match(saved[0],/New field/);assert.match(saved[0],/AI 辅助阅读草稿/);
 await wait(()=>!w.document.getElementById('generate').disabled);w.document.getElementById('saveNote').click();assert.equal(saved.length,1);
 cfg.chunkSize=4000;requests=[];
 w.document.getElementById('confirmBackground').checked=true;
 w.document.getElementById('generate').click();await wait(()=>!w.document.getElementById('saveNote').disabled);
 assert.equal(requests.length,3);assert.equal(JSON.parse(requests[2].messages[1].content).research_context,'private context');
 cfg.approvedModel='other';requests=[];
 w.document.getElementById('generate').click();await wait(()=>w.document.getElementById('globalStatus').textContent.includes('确认 AI 数据发送'));
 assert.equal(requests.length,0);
 console.log('PASS: mocked dialog, live template re-read, full text chunking, editable preview, explicit once-only child-note save.');
 dom.window.close();
})().catch(e=>{console.error(e);dom.window.close();process.exitCode=1;});
