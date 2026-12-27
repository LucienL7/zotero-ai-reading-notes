/* Template analysis and safe insertion, no network or Zotero globals. */
var AINoteCore = (() => {
  const clean = s => String(s ?? "").replace(/\s+/g," ").trim();
  const meta = s => /^(?:[^\p{L}\p{N}]*)(?:meta\s*data|bibliographic|文献(?:信息|元数据)|基本信息|元数据|bibliography)(?:\b|[（(：:]|$)/iu.test(s);
  const recall = s => /active\s*recall|合上文章|凭记忆|主动回忆/i.test(s);
  const labelText = s => /^(?:[→↓]\s*)?[^：:\n]{1,100}[：:]$|^\d{1,2}[.、]$/.test(clean(s)) && !/^https?:/i.test(clean(s));
  function textLines(p) {
    const nodes = [...p.childNodes];
    const texts = nodes.filter(n => n.nodeType === 3 && clean(n.textContent));
    if (!texts.length || nodes.some(n => n.nodeType === 1 && n.tagName !== "BR")) return [];
    if (!texts.every(n => labelText(n.textContent) || /^[↓→]$/.test(clean(n.textContent)))) return [];
    return texts.filter(n => labelText(n.textContent));
  }
  function inspect(html, options = {}) {
    const doc = new DOMParser().parseFromString(html, "text/html");
    const slots = [], warnings = [];
    let groups = [], section = null, current = null, lastHeading = null;
    function start(name, kind, node, parent) {
      const group = {name, kind, node, parent, quotes:[], ps:[], cells:[], children:[], other:[]};
      if (parent) parent.children.push(group);
      groups.push(group); current = group; return group;
    }
    const nodes = [...doc.body.querySelectorAll("h1,h2,h3,h4,h5,blockquote,p,b,strong,td,ul,ol,pre")];
    for (const n of nodes) {
      const tag = n.tagName, txt = clean(n.textContent);
      if (n.closest("blockquote") && tag !== "BLOCKQUOTE") continue;
      if (tag === "BLOCKQUOTE" && n.parentElement?.closest("blockquote")) continue;
      if (n.closest("table")) {
        if (tag === "TD" && current && !meta(section?.name || current.name) && !txt && !n.querySelector("img,a")) {
          const row = n.parentElement;
          const label = clean(row.querySelector("th,td")?.textContent);
          if (label && row.firstElementChild !== n) current.cells.push({node:n, label});
        }
        continue;
      }
      if (tag === "H1") { section = current = lastHeading = null; continue; }
      if (tag === "H2") { section = start(txt,"h2",n,null); lastHeading = section; continue; }
      if (["H3","H4","H5"].includes(tag)) {
        if (!section) { section = start("", "root", n, null); }
        const level = Number(tag.slice(1));
        let parent = lastHeading || section;
        while (parent && parent.kind !== "root" && parent.kind !== "h2" && Number(parent.kind.slice(1)) >= level) parent = parent.parent;
        lastHeading = start(txt,tag.toLowerCase(),n,parent || section);
        continue;
      }
      if (!current) continue;
      if ((tag === "B" || tag === "STRONG") && labelText(txt) && !n.closest("h1,h2,h3,h4,h5")) {
        const p = n.closest("p");
        // Only a standalone label (not a label in an existing populated paragraph).
        if (p && clean(p.textContent) !== txt) continue;
        start(txt,"label",p || n,lastHeading || section); continue;
      }
      if (tag === "BLOCKQUOTE") current.quotes.push(n);
      else if (tag === "P" && !n.querySelector("b,strong") && !n.closest("li")) current.ps.push(n);
      else if (["UL","OL","PRE"].includes(tag) && txt) current.other.push(n);
    }
    function path(g) {
      const out=[]; for(let x=g;x;x=x.parent) if(x.name) out.unshift(x.name);
      return out.join(" / ");
    }
    function guidance(g) {
      const out=[]; for(let x=g;x;x=x.parent) for (const q of x.quotes) if(clean(q.textContent)) out.unshift(clean(q.textContent));
      return out.join("\n").slice(0,12000);
    }
    function add(g, node, kind, sublabel="") {
      slots.push({id:"S"+(slots.length+1),section:path(g),label:sublabel,
        guidance:guidance(g),kind,node});
    }
    for (const g of groups) {
      if (g.children.length || g.kind === "root" || meta(g.name) || meta(g.parent?.name || "")) continue;
      if (!options.fillRecall && recall(path(g))) continue;
      if (!g.name) continue;
      const before = slots.length;
      for (const p of g.ps) {
        const labels = textLines(p);
        if (labels.length) for (const n of labels) add(g,n,"inline",clean(n.textContent));
        else if (!clean(p.textContent) && !p.querySelector("img,a,table") && !g.ps.some(x => textLines(x).length)) {
          // One empty placeholder per section is enough, avoid formatting spacers.
          if (!slots.some(s => s.section === path(g))) add(g,p,"empty");
        }
      }
      for (const c of g.cells) add(g,c.node,"cell",c.label);
      if (slots.length !== before) continue;
      if (g.other.length || g.ps.some(p => clean(p.textContent))) {
        warnings.push("已保留已有内容，未推断填充位置："+path(g)); continue;
      }
      if (g.quotes.length) add(g,g.quotes.at(-1),"after");
      else if (g.kind !== "label" && g.node) {
        // A leaf heading with no body is also a valid blank section.
        let anchor = g.node;
        if (anchor.parentElement?.tagName === "SPAN" && !clean(anchor.parentElement.textContent.replace(anchor.textContent,""))) anchor=anchor.parentElement;
        add(g,anchor,"after");
      } else if (g.kind === "label") add(g,g.node,"after");
    }
    return { doc, slots, warnings };
  }
  function fields(plan) {
    return plan.slots.map(({id,section,label,guidance}) => ({id,section,label,guidance}));
  }
  // Normalize every nonempty line to a literal hyphen-prefixed reading note.
  // Keep numerical measurements, citations, and punctuation intact.
  function bulletText(value) {
    return String(value ?? "").split(/\r\n|\n|\r/).map(line => line.trim())
      .map(line => line.replace(/^(?:(?:[-*+–—](?:\s+|$)|[•●▪◦]\s*|\d+[.)]\s+|\d+、\s*)+)/u, "").trim())
      .filter(Boolean).map(line => "- " + line).join("\n");
  }
  function fill(plan, answers, provenance) {
    const {doc} = plan;
    function list(value, styleSource=null) {
      const ul=doc.createElement("ul");
      for (const line of bulletText(value).split("\n").filter(Boolean)) {
        const li=doc.createElement("li"), p=styleSource?.tagName==="P"?styleSource.cloneNode(false):doc.createElement("p");
        p.removeAttribute("id");
        p.textContent=line.slice(2);
        li.appendChild(p);ul.appendChild(li);
      }
      return ul;
    }
    for (const s of plan.slots) {
      const value=bulletText(answers[s.id]);
      if (!value) continue;
      if (s.kind === "inline") {
        // Keep label paragraphs separate from the real list. Move remaining
        // template nodes (including other labels) into a new paragraph.
        const anchor=s.node.parentNode, tail=anchor.cloneNode(false);
        tail.removeAttribute("id");
        while(s.node.nextSibling)tail.appendChild(s.node.nextSibling);
        while(tail.firstChild&&(tail.firstChild.nodeName==="BR"||tail.firstChild.nodeType===3&&!clean(tail.firstChild.textContent)))tail.firstChild.remove();
        const ul=list(value,anchor);
        anchor.after(ul);
        if(tail.childNodes.length)ul.after(tail);
      } else if (s.kind==="empty") {
        s.node.replaceWith(list(value,s.node));
      } else if(s.kind==="cell") {
        s.node.replaceChildren(list(value));
      } else s.node.after(list(value));
    }
    if (provenance) {
      const p=doc.createElement("p"), em=doc.createElement("i");
      em.textContent=provenance; p.appendChild(em);
      const heading=[...doc.body.querySelectorAll("h2")].find(h=>meta(clean(h.textContent)));
      if(heading){
        let anchor=heading;
        // Better Notes often wraps headings in a standalone span. Walk out
        // of heading-only wrappers so that the following table is included.
        while(anchor.parentElement && anchor.parentElement!==doc.body && clean(anchor.parentElement.textContent)===clean(heading.textContent) && !anchor.parentElement.querySelector("table,img,a"))anchor=anchor.parentElement;
        // Preserve the entire metadata block, before the next note section.
        while(anchor.nextElementSibling && !anchor.nextElementSibling.matches("h1,h2,h3,h4,h5") && !anchor.nextElementSibling.querySelector("h1,h2,h3,h4,h5"))anchor=anchor.nextElementSibling;
        anchor.after(p);
      }else{
        const h=doc.body.querySelector("h1");if(h)h.after(p);else doc.body.prepend(p);
      }
    }
    return doc.body.innerHTML;
  }
  function endpoint(input) {
    const raw=String(input||"").trim();
    if (!raw) throw Error("请输入 API 地址。");
    let u; try {u=new URL(raw);} catch {throw Error("API 地址无效。");}
    if (u.username || u.password || u.hash || u.search) throw Error("API 地址不能含账号、密码、查询参数或锚点。");
    if (u.protocol!=="https:" && !(u.protocol==="http:" && ["localhost","127.0.0.1","[::1]"].includes(u.hostname))) throw Error("远程 API 必须使用 HTTPS；本地模型允许 localhost。");
    const path=u.pathname.replace(/\/+$/,"");
    u.pathname=path.endsWith("/chat/completions")?path:(path || "/v1")+"/chat/completions";
    return u.href;
  }
  function modelsEndpoint(input) {
    const u=new URL(endpoint(input));
    u.pathname=u.pathname.replace(/\/chat\/completions$/, "/models");
    // DeepSeek documents its models endpoint at the origin root.
    if(u.hostname==="api.deepseek.com"&&u.pathname==="/v1/models")u.pathname="/models";
    return u.href;
  }
  function parseModels(json) {
    if(!Array.isArray(json?.data))throw Error("服务未返回兼容的模型列表，可手动输入模型 ID。");
    const seen=new Set(), models=[];
    for(const m of json.data) {
      if(typeof m?.id!=="string"||!m.id.trim()||seen.has(m.id))continue;
      seen.add(m.id);models.push({id:m.id,name:typeof m.name==="string"?m.name:"",
        context:Number.isSafeInteger(m.context_window)&&m.context_window>0?m.context_window:0});
    }
    if(!models.length)throw Error("这个 API 未返回可用模型，可手动输入模型 ID。");
    return models.sort((a,b)=>a.id.localeCompare(b.id));
  }
  function parseAnswers(text, slots) {
    let str=String(text||"").trim().replace(/^\s*```(?:json)?\s*|\s*```\s*$/gi,"").trim();
    let obj;try {obj=JSON.parse(str);} catch{throw Error("模型没有返回完整 JSON，请更换支持指令/JSON 的模型或重试。");}
    if (!obj || typeof obj!=="object" || Array.isArray(obj)) throw Error("模型回复结构不正确。");
    let out=Object.create(null);
    for (const s of slots) {
      if (!Object.hasOwn(obj,s.id) || typeof obj[s.id] !== "string") throw Error("模型回复缺少字段 "+s.id+"（"+s.section+"），未保存。");
      out[s.id]=bulletText(obj[s.id].trim().slice(0,20000));
    }
    return out;
  }
  function chunk(text, size=20000) {
    const out=[]; let i=0;
    while(i<text.length) {
      let end=Math.min(i+size,text.length);
      if(end<text.length) {const breakAt=text.lastIndexOf("\n",end);if(breakAt>i+size*.75)end=breakAt+1;}
      out.push(text.slice(i,end));i=end;
    }
    return out;
  }
  return {inspect,fields,fill,endpoint,parseAnswers,chunk,bulletText,modelsEndpoint,parseModels};
})();
