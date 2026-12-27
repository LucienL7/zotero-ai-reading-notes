var chromeHandle, menuIDs = [], openWindows = new Set(), active = true;
const ID = "ai-reading-notes@local.invalid";
const MENU_ICON = "chrome://aireadingnotes/content/icon.svg";
const PREF = "extensions.aiReadingNotes.";
const SECRET_ORIGIN = "https://ai-reading-notes.invalid";
const sessionSecrets = new Map();
function install() {}
function uninstall() {}
function settings() {
  let defaults = {endpoint:"", model:"", language:"简体中文", context:"", chunkSize:70000, template:"", fillRecall:false, approvedEndpoint:"", approvedModel:"", modelContext:0, settingsVersion:0};
  for (const k of Object.keys(defaults)) {
    const v = Zotero.Prefs.get(PREF+k,true);
    if (v !== undefined && v !== null && typeof v === typeof defaults[k]) defaults[k]=v;
  }
  if (defaults.settingsVersion<2 && defaults.chunkSize===22000) defaults.chunkSize=70000;
  return defaults;
}
function saveSettings(cfg) {
  for (const k of ["endpoint","model","language","context","chunkSize","template","fillRecall","approvedEndpoint","approvedModel","modelContext","settingsVersion"])
    if (typeof cfg[k] === typeof settings()[k]) Zotero.Prefs.set(PREF+k,cfg[k],true);
}
async function secret(endpoint) {
  if (sessionSecrets.has(endpoint)) return sessionSecrets.get(endpoint);
  try {
    const logins=await Services.logins.searchLoginsAsync({origin:SECRET_ORIGIN,httpRealm:endpoint});
    return {key:logins[0]?.password || "",remembered:!!logins.length};
  } catch { return {key:"",remembered:false}; }
}
async function storeSecret(endpoint,key,remember) {
  sessionSecrets.set(endpoint,{key,remembered:false});
  const logins=await Services.logins.searchLoginsAsync({origin:SECRET_ORIGIN,httpRealm:endpoint});
  if (remember && key && logins.length===1 && logins[0].password===key) {
    sessionSecrets.set(endpoint,{key,remembered:true});return;
  }
  for (const login of logins) await Services.logins.removeLoginAsync(login);
  if(remember && key) {
    const login=Components.classes["@mozilla.org/login-manager/loginInfo;1"].createInstance(Components.interfaces.nsILoginInfo);
    login.init(SECRET_ORIGIN,null,endpoint,"api-key",key,"","");
    await Services.logins.addLoginAsync(login);
    sessionSecrets.set(endpoint,{key,remembered:true});
  }
}
async function clearSecret(endpoint) {
  sessionSecrets.delete(endpoint);
  const logins=await Services.logins.searchLoginsAsync({origin:SECRET_ORIGIN,httpRealm:endpoint});
  for(const login of logins) await Services.logins.removeLoginAsync(login);
}
function bn() {
  const api=Zotero.BetterNotes?.api?.template;
  if(!api?.getTemplateKeys || !api?.runItemTemplate || !api?.getTemplateText) throw Error("找不到 Better Notes 模板接口。请确认 Better Notes 已启用，并重启 Zotero 后重试。");
  return api;
}
function templates() {
  return bn().getTemplateKeys().filter(k => /^\[item\]/i.test(k));
}
function parentItem(item) {
  if(item?.isRegularItem()) return item;
  if(item?.isAttachment() && item.parentID) return Zotero.Items.get(item.parentID);
  return null;
}
async function openWorkbench(win, selected, settingsOnly=false) {
  try {
    if (!active) return;
    const parent=settingsOnly ? null : parentItem(selected);
    if(!settingsOnly && !parent?.isRegularItem()) throw Error("请选择一篇文献条目或其 PDF 附件。");
    if(!settingsOnly && !Zotero.Libraries.get(parent.libraryID)?.editable) throw Error("当前文献所在文献库不可编辑。");
    const parentID=parent?.id;
    const pdfs=parent ? Zotero.Items.get(parent.getAttachments()).filter(a=>a?.isPDFAttachment()) : [];
    const best=parent ? await parent.getBestAttachment() : null;
    const cfg=settings();
    const bridge={
      config:cfg, settingsOnly,
      item: parent ? {id:parent.id,title:parent.getField("title"),doi:parent.getField("DOI"),abstract:parent.getField("abstractNote")} : null,
      attachments:pdfs.map(a=>({id:a.id,label:a.getFilename() || a.getField("title") || "PDF "+a.id})),
      defaultAttachment: selected?.isAttachment() && selected.isPDFAttachment() ? selected.id : (best?.isPDFAttachment() ? best.id : pdfs[0]?.id),
      templates, saveSettings, secret, storeSecret, clearSecret, getSettings:settings,
      openSettings:()=>openWorkbench(win,null,true),
      saveReadingPrefs:(template,fillRecall)=>saveSettings({template,fillRecall}),
      async render(key) {
        const api=bn();
        if(!templates().includes(key)) throw Error("所选模板已删除或重命名，请刷新列表。");
        const src=api.getTemplateText(key);
        if(!src) throw Error("模板为空。");
        if(/\/\/\s*@use-refresh\b/.test(src)) throw Error("该模板启用了自动刷新，刷新可能覆盖 AI 内容。请先另存一个不含 @use-refresh 的模板。");
        const html=await api.runItemTemplate(key,{itemIds:[parentID],dryRun:true});
        if(!html || /Template Preview Error:/i.test(html)) throw Error("Better Notes 无法预览该模板，请在 Better Notes 中先验证模板可运行。");
        if (api.getTemplateText(key)!==src) throw Error("模板在渲染时被修改，请重新识别。");
        return {html,src};
      },
      async fulltext(id) {
        if(!pdfs.some(a=>a.id===Number(id))) throw Error("请选择当前文献的 PDF 附件。");
        const att=await Zotero.Items.getAsync(Number(id));
        if(!att || att.parentID!==parentID || !(await att.getFilePathAsync())) throw Error("PDF 文件尚未下载到本机，请先打开/下载 PDF。");
        let result;
        try {
          result=await Zotero.PDFWorker.getFullText(att.id,null,true);
        } catch { throw Error("PDF 全文提取失败。可能是加密、文件缺失或格式异常。请先确认 PDF 可以正常打开。"); }
        const body=String(result?.text || "").trim();
        if(body.length<150) throw Error("PDF 中没有足够可提取的文本，可能是扫描版。请先 OCR，插件不会只凭摘要生成全文笔记。");
        return {text:body,pages:result?.totalPages || result?.extractedPages || null};
      },
      async saveNote(key,source,html) {
        if(!active) throw Error("插件已关闭，请重新打开。");
        if(bn().getTemplateText(key)!==source) throw Error("模板已在预览期间修改，请点击重新识别后再生成。");
        const item=await Zotero.Items.getAsync(parentID);
        if(!item || item.deleted || !Zotero.Libraries.get(item.libraryID)?.editable) throw Error("文献已删除或文献库不可编辑。");
        const note=new Zotero.Item("note"); note.libraryID=item.libraryID; note.parentID=item.id;
        note.setNote(html); note.addTag("AI 阅读笔记");
        const id=await note.saveTx();
        const saved=await Zotero.Items.getAsync(id);
        if(!saved || saved.parentID!==item.id || !saved.getNote()) throw Error("保存后核验失败，请先检查当前文献下是否已有笔记，避免重复保存。");
        return {id,title:saved.getNoteTitle()};
      }
    };
    const dlg=win.openDialog("chrome://aireadingnotes/content/workbench.xhtml", "_blank",
      "chrome,dialog=no,resizable,centerscreen,width=880,height=780",bridge);
    openWindows.add(dlg);dlg.addEventListener("unload",()=>openWindows.delete(dlg),{once:true});
  } catch(e) {win.alert("AI 阅读笔记："+e.message);}
}
async function startup({rootURI},reason) {
  active=true;
  await Zotero.initializationPromise;
  const registrar=Components.classes["@mozilla.org/addons/addon-manager-startup;1"].getService(Components.interfaces.amIAddonManagerStartup);
  chromeHandle=registrar.registerChrome(Services.io.newURI(rootURI+"manifest.json"),[["content","aireadingnotes",rootURI+"content/"]]);
  menuIDs.push(Zotero.MenuManager.registerMenu({
    menuID:"ai-reading-note",pluginID:ID,target:"main/library/item",
    menus:[{menuType:"menuitem",icon:MENU_ICON,
      onShowing:(e,c)=>{c.menuElem.label="AI 生成阅读笔记…";c.setVisible(c.items?.length===1 && !!parentItem(c.items[0]));},
      onCommand:(e,c)=>{if(c.items?.length===1) openWorkbench(c.menuElem.ownerDocument.defaultView,c.items[0]);}
    }]
  }));
  menuIDs.push(Zotero.MenuManager.registerMenu({
    menuID:"ai-reading-settings",pluginID:ID,target:"main/menubar/tools",
    menus:[{menuType:"menuitem",icon:MENU_ICON,onShowing:(e,c)=>{c.menuElem.label="AI 阅读笔记设置…";},
      onCommand:(e,c)=>openWorkbench(c.menuElem.ownerDocument.defaultView,null,true)}]
  }));
}
async function shutdown(data,reason) {
  active=false;
  for(const w of openWindows) {try{w.close();}catch{}}
  openWindows.clear(); sessionSecrets.clear();
  for(const id of menuIDs) {try{Zotero.MenuManager.unregisterMenu(id);}catch{}}
  menuIDs=[];
  if (chromeHandle) {chromeHandle.destruct();chromeHandle=null;}
}
