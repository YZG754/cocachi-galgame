/* 自定义素材库：文件存 IndexedDB，清单存 localStorage（同步可读，启动时即可登记进素材目录） */
(function(){
'use strict';
var MK='qyw_custom',BK='qyw_brand';
var URLS=Object.create(null);
var NAME_RE=/^(自_|cg_自_)[\u4e00-\u9fa5A-Za-z0-9]{1,24}$|^spr_u[a-z0-9]+_[a-z]{3}_[a-z]{3}$/;
function read(k,d){try{return JSON.parse(localStorage.getItem(k))||d}catch(e){return d}}
function list(){return read(MK,[]).filter(function(a){return a&&NAME_RE.test(a.name)})}
function db(mode,fn){
  return new Promise(function(ok,no){
    var r=indexedDB.open('qyw_custom',1);
    r.onupgradeneeded=function(){r.result.createObjectStore('f')};
    r.onerror=function(){no(r.error)};
    r.onsuccess=function(){
      var t=r.result.transaction('f',mode),q=fn(t.objectStore('f'));
      t.oncomplete=function(){r.result.close();ok(q&&q.result)};
      t.onerror=t.onabort=function(){r.result.close();no(t.error)};
    };
  });
}
function register(a){
  if(a.type==='bg'||a.type==='cg'){
    if(AI_BG_NAMES.indexOf(a.name)<0){AI_BG.push({n:a.name,d:a.desc||a.label});AI_BG_NAMES.push(a.name)}
  }else if(a.type==='bgm'&&AI_BGM_NAMES.indexOf(a.name)<0&&a.name!=='自_点击音'){
    AI_BGM.push({n:a.name,d:a.desc||a.label});AI_BGM_NAMES.push(a.name);
    if(typeof TRK!=='undefined'&&TRK.indexOf(a.name)<0)TRK.push(a.name);
  }
}
/* 入库前把图片转成 WebP 并限制最长边；转完反而更大就保留原图 */
function shrink(blob){
  if(!/^image\/(png|jpe?g|webp)$/.test(blob.type))return Promise.resolve(blob);
  return createImageBitmap(blob).then(function(bm){
    var k=Math.min(1,1920/Math.max(bm.width,bm.height)),c=document.createElement('canvas');
    c.width=Math.round(bm.width*k);c.height=Math.round(bm.height*k);
    c.getContext('2d').drawImage(bm,0,0,c.width,c.height);
    return new Promise(function(ok){c.toBlob(function(b){ok(b&&b.size<blob.size?b:blob)},'image/webp',0.9)});
  }).catch(function(){return blob});
}
function add(meta,raw){
  if(!NAME_RE.test(meta.name))return Promise.reject(new Error('名称不合法'));
  var blob;
  return shrink(raw).then(function(x){blob=x;return db('readwrite',function(s){return s.put(blob,meta.name)})}).then(function(){
    var l=list().filter(function(a){return a.name!==meta.name});l.push(meta);
    localStorage.setItem(MK,JSON.stringify(l));
    URLS[meta.name]=URL.createObjectURL(blob);register(meta);
  });
}
function remove(names){
  localStorage.setItem(MK,JSON.stringify(list().filter(function(a){return names.indexOf(a.name)<0})));
  return db('readwrite',function(s){names.forEach(function(n){s.delete(n)})});
}
function toData(blob){return new Promise(function(ok,no){var r=new FileReader();r.onload=function(){ok(r.result)};r.onerror=no;r.readAsDataURL(blob)})}
function exportPack(){
  return Promise.all(list().map(function(a){
    return db('readonly',function(s){return s.get(a.name)}).then(function(b){return b?toData(b).then(function(d){return Object.assign({data:d},a)}):null});
  })).then(function(x){return {outfits:outfits(),exprs:customExprs(),brand:read(BK,null),assets:x.filter(Boolean)}});
}
function importPack(p){
  if(!p)return Promise.resolve();
  Object.keys(p.outfits||{}).forEach(function(k){addOutfit(k,String(p.outfits[k]).slice(0,8))});
  Object.keys(p.exprs||{}).forEach(function(k){addExpr(k,String(p.exprs[k]).slice(0,8))});
  return (p.assets||[]).reduce(function(chain,a){
    return chain.then(function(){
      /* 只收图片/音频的 data URL */
      if(!a||!/^data:(image\/(png|jpe?g|webp|gif)|audio\/[\w.+-]+);base64,/.test(a.data||''))return;
      return fetch(a.data).then(function(r){return r.blob()}).then(function(b){
        return add({type:a.type,name:a.name,label:String(a.label||''),desc:String(a.desc||'')},b);
      });
    });
  },Promise.resolve()).then(function(){if(p.brand)localStorage.setItem(BK,JSON.stringify(p.brand))});
}
function applyBrand(){
  applyTheme();
  applyFeatures();
  var b=read(BK,null);if(!b)return;
  var t=document.querySelector('.ttl');if(!t)return;
  if(b.title){document.title=b.title;t.querySelector('h1').textContent=b.title}
  if(b.sub)t.querySelector('small').textContent=b.sub;
  if(b.tag)t.querySelector('p').textContent=b.tag;
  if(b.school||b.klass)t.querySelector('small').textContent=b.sub||[b.school,b.klass].filter(Boolean).join(' · ');
  var go=document.getElementById('sGo');if(go&&b.school)go.textContent='进入'+b.school;
}
var XK='qyw_exprs';
var BASE={nrm:'平常',hap:'开心',shy:'害羞',sur:'惊讶',ann:'生气',irr:'烦躁',dis:'嫌弃',cry:'哭',cnf:'疑惑',thk:'思考',daz:'茫然',cur:'好奇'};
function customExprs(){var o=read(XK,{}),r={};Object.keys(o).forEach(function(k){if(/^[a-z]{3}$/.test(k)&&!BASE[k])r[k]=String(o[k]).slice(0,8)});return r}
function addExpr(k,n){
  var o=customExprs();
  if(!/^[a-z]{3}$/.test(k)||!n||BASE[k]||o[k])return false;
  o[k]=n;localStorage.setItem(XK,JSON.stringify(o));return true;
}
var FEATS={swap:'性转（药水与性转版）',lock:'角色禁用（角色锁）',role:'角色扮演',custom:'玩家自定义开局'};
function feature(k){var f=(read(BK,null)||{}).features;return !f||f[k]!==false}
function applyFeatures(){Object.keys(FEATS).forEach(function(k){document.documentElement.classList.toggle('nofeat-'+k,!feature(k))})}
/* 界面主题：颜色和对话框样式，存在游戏信息里 */
var THEME={accent:['强调色','#ff9fbd'],text:['文字颜色','#fffaf5'],panel:['对话框底色','#2b2354']};
function applyTheme(){
  var t=(read(BK,null)||{}).theme,el=document.getElementById('qywTheme');
  if(!el){el=document.createElement('style');el.id='qywTheme';document.head.appendChild(el)}
  var ok=function(c){return /^#[0-9a-f]{6}$/i.test(c)};
  el.textContent=!t?'':(ok(t.accent)?':root{--sakura:'+t.accent+'}':'')+(ok(t.text)?':root{--paper:'+t.text+'}':'')+(ok(t.panel)?':root{--ink2:'+t.panel+'}#box{background:'+t.panel+'e6}':'');
}
/* 独立发布：站点根目录有 game.json 时，首次打开自动装载 */
function loadBundled(){
  if(localStorage.getItem('qyw_game_loaded')||localStorage.getItem('qyw_editor_data'))return;
  fetch('game.json').then(function(r){return r.ok?r.json():null}).then(function(g){
    if(!g)return;
    return window.QYW_CUSTOM.importPack(g.custom).then(function(){
      delete g.custom;localStorage.setItem('qyw_editor_data',JSON.stringify(g));localStorage.setItem('qyw_game_loaded','1');location.reload();
    });
  }).catch(function(){});
}
var OK='qyw_outfits';
function outfits(){var o=read(OK,{}),r={};Object.keys(o).forEach(function(k){if(/^[a-z]{3}$/.test(k)&&['sch','cas','rst','jul','mad'].indexOf(k)<0)r[k]=String(o[k]).slice(0,8)});return r}
function addOutfit(k,n){
  var o=outfits();
  if(!/^[a-z]{3}$/.test(k)||!n||o[k]||['sch','cas','rst','jul','mad'].indexOf(k)>=0)return false;
  o[k]=n;localStorage.setItem(OK,JSON.stringify(o));return true;
}
window.QYW_CUSTOM={
  outfits:outfits,addOutfit:addOutfit,
  THEME:THEME,loadBundled:loadBundled,
  FEATS:FEATS,feature:feature,
  customExprs:customExprs,addExpr:addExpr,exprs:function(){return Object.assign({},BASE,customExprs())},
  has:function(n){return list().some(function(a){return a.name===n})},
  list:list,add:add,remove:remove,exportPack:exportPack,importPack:importPack,
  brand:function(){return read(BK,{})},
  setBrand:function(b){localStorage.setItem(BK,JSON.stringify(b));applyBrand()},
  url:function(u){var m=/^(?:assets\/(?:sprites|bg|cg)|audio)\/(.+)\.(?:webp|mp3)$/.exec(u);return m&&URLS[m[1]]}
};
list().forEach(register);
window.QYW_CUSTOM.ready=Promise.all(list().map(function(a){
  return db('readonly',function(s){return s.get(a.name)}).then(function(b){if(b)URLS[a.name]=URL.createObjectURL(b)}).catch(function(){});
}));
applyBrand();
loadBundled();
document.addEventListener('click',function(e){
  var u=URLS['自_点击音'];
  if(u&&e.target.closest&&e.target.closest('button'))new Audio(u).play().catch(function(){});
},true);
})();
