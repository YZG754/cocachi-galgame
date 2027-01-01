/* 自定义素材库：文件存 IndexedDB，清单存 localStorage（同步可读，启动时即可登记进素材目录） */
(function(){
'use strict';
var MK='qyw_custom',BK='qyw_brand';
var URLS=Object.create(null);
var NAME_RE=/^(自_|cg_自_)[\u4e00-\u9fa5A-Za-z0-9]{1,24}$|^spr_u[a-z0-9]+_(sch|cas)_[a-z]{3}$/;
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
  }else if(a.type==='bgm'&&AI_BGM_NAMES.indexOf(a.name)<0){
    AI_BGM.push({n:a.name,d:a.desc||a.label});AI_BGM_NAMES.push(a.name);
    if(typeof TRK!=='undefined'&&TRK.indexOf(a.name)<0)TRK.push(a.name);
  }
}
function add(meta,blob){
  if(!NAME_RE.test(meta.name))return Promise.reject(new Error('名称不合法'));
  return db('readwrite',function(s){return s.put(blob,meta.name)}).then(function(){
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
  })).then(function(x){return {brand:read(BK,null),assets:x.filter(Boolean)}});
}
function importPack(p){
  if(!p)return Promise.resolve();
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
  var b=read(BK,null);if(!b)return;
  var t=document.querySelector('.ttl');if(!t)return;
  if(b.title){document.title=b.title;t.querySelector('h1').textContent=b.title}
  if(b.sub)t.querySelector('small').textContent=b.sub;
  if(b.tag)t.querySelector('p').textContent=b.tag;
}
window.QYW_CUSTOM={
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
})();
