const fs=require('fs'),path=require('path'),assert=require('node:assert/strict'),vm=require('node:vm');
const root=path.join(__dirname,'../addon'),registered=[],unregistered=[];
const sandbox={Zotero:{initializationPromise:Promise.resolve(),MenuManager:{registerMenu(menu){registered.push(menu);return menu.menuID;},unregisterMenu(id){unregistered.push(id);}}},
 Components:{classes:{"@mozilla.org/addons/addon-manager-startup;1":{getService(){return{registerChrome(){return{destruct(){}}}}}}},interfaces:{amIAddonManagerStartup:{}}},
 Services:{io:{newURI(s){return s;}}}};
vm.createContext(sandbox);vm.runInContext(fs.readFileSync(path.join(root,'bootstrap.js'),'utf8'),sandbox);
(async()=>{
 await sandbox.startup({rootURI:'file:///test/'});
 assert.equal(registered.length,2);
 for(const m of registered){
  const menu=m.menus[0];
  assert.equal(menu.icon,'chrome://aireadingnotes/content/icon.svg');
  const asset=menu.icon.replace('chrome://aireadingnotes/content/','content/');
  assert.match(fs.readFileSync(path.join(root,asset),'utf8'),/viewBox="0 0 16 16"/);
  const context={menuElem:{},items:[{isRegularItem:()=>true}],setVisible(v){this.visible=v}};
  menu.onShowing(null,context);assert.match(context.menuElem.label,/AI/);
  if(m.target==='main/library/item')assert.equal(context.visible,true);
 }
 await sandbox.shutdown({},0);assert.equal(unregistered.length,2);
 console.log('PASS: startup registers menu icons and retains menu labels; shutdown unregisters both menus.');
})().catch(e=>{console.error(e);process.exitCode=1});
