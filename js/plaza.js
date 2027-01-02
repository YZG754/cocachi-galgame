/* ---- 模型广场：抓取 /models 后卡片展示，搜索/分类筛选，点卡片选当前模型 ---- */
(function(){
'use strict';
var models=[],cat='all',query='';
function kindOf(name){
  var n=String(name||'');
  if(/cosyvoice|tts|speech|MiniMax\/|qwen-audio|voice/i.test(n))return 'voice';
  if(typeof aiModelKindOf==='function'){var k=aiModelKindOf(n);return k==='image'?'image':k==='video'?'other':'text'}
  return /image|dall|flux|stable/i.test(n)?'image':'text';
}
var CAT={text:'💬 聊天',image:'🖼 图片',voice:'🔊 语音',other:'📦 其他'};
function curVal(kind){
  var id=kind==='image'?'aiLibImageModel':kind==='voice'?'qywVoiceModel':'aiLibModel';
  var e=document.getElementById(id);return e?e.value.trim():'';
}
function render(){
  var grid=document.getElementById('plazaGrid');if(!grid)return;
  var list=models.filter(function(m){
    if(cat!=='all'&&kindOf(m)!==cat)return false;
    if(query&&m.toLowerCase().indexOf(query)<0)return false;
    return true;
  });
  grid.innerHTML=list.length?list.map(function(m){
    var k=kindOf(m),sel=curVal(k)===m;
    return '<button type="button" class="plaza-card'+(sel?' on':'')+'" data-model="'+m.replace(/"/g,'&quot;')+'" data-kind="'+k+'">'+
      '<span class="plaza-cat">'+CAT[k]+'</span><b>'+m.replace(/</g,'&lt;')+'</b>'+(sel?'<span class="plaza-sel">★ 当前使用</span>':'<span class="plaza-use">点选使用</span>')+'</button>';
  }).join(''):'<p class="hint">'+(models.length?'没有符合筛选的模型':'还没抓取。填好 Base 和 Key，点「从 API 拉取」或下面「抓取模型广场」')+'</p>';
  grid.querySelectorAll('.plaza-card').forEach(function(card){
    card.onclick=function(){pick(card.dataset.model,card.dataset.kind)};
  });
  var cur=document.getElementById('plazaCur');
  if(cur)cur.innerHTML='当前使用：💬 '+(curVal('text')||'—')+'　🖼 '+(curVal('image')||'—')+'　🔊 '+(curVal('voice')||'—');
  document.querySelectorAll('.plaza-tab').forEach(function(b){b.classList.toggle('on',b.dataset.cat===cat)});
}
function pick(model,kind){
  var id=kind==='image'?'aiLibImageModel':kind==='voice'?'qywVoiceModel':'aiLibModel';
  var e=document.getElementById(id);
  if(e){e.value=model;e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}))}
  var pickId=kind==='image'?'aiLibImagePick':kind==='voice'?'qywVoicePick':'aiLibModelPick';
  var sel=document.getElementById(pickId);if(sel)sel.value=model;
  render();
  var stat=document.getElementById('plazaStat');
  if(stat)stat.textContent='已选'+CAT[kind]+'模型：'+model+(kind==='voice'?'（已保存）':'（点表单「保存」生效）');
}
function fetchPlaza(){
  var base=(document.getElementById('aiLibBase')||{}).value||'';
  var key=(document.getElementById('aiLibKey')||{}).value||'';
  var stat=document.getElementById('plazaStat');
  if(!base.trim()||!key.trim()){if(stat)stat.textContent='先填 API Base 和 API Key';return Promise.resolve([])}
  if(stat)stat.textContent='抓取中…';
  return AI_ENGINE.fetchModels({base:base.trim(),apiKey:key.trim()}).then(function(r){
    models=r.models||[];render();
    if(stat)stat.textContent='抓到 '+models.length+' 个模型，点卡片选当前使用的';
    return models;
  }).catch(function(e){
    if(stat)stat.textContent='抓取失败：'+String(e&&e.message||e)+'，可继续手动填写';
    return [];
  });
}
function buildUI(){
  var form=document.getElementById('aiLibForm');
  if(!form||document.getElementById('plazaBox'))return;
  var box=document.createElement('div');box.id='plazaBox';
  box.innerHTML='<div class="opt"><span>🏛 模型广场</span><div><button class="dbtn" id="plazaFetch" type="button">抓取模型广场</button><span class="ai-stat" id="plazaStat"></span></div></div>'+
    '<div class="opt"><span>搜索</span><div class="aifield"><input type="text" id="plazaSearch" autocomplete="off" placeholder="搜模型名…"></div></div>'+
    '<div class="plaza-tabs">'+[['all','全部'],['text','💬 聊天'],['image','🖼 图片'],['voice','🔊 语音'],['other','📦 其他']].map(function(t){
      return '<button type="button" class="plaza-tab'+(t[0]==='all'?' on':'')+'" data-cat="'+t[0]+'">'+t[1]+'</button>'}).join('')+'</div>'+
    '<div id="plazaGrid" class="plaza-grid"></div>'+
    '<div class="opt"><span>当前使用的模型</span><span id="plazaCur" class="ai-cur"></span></div>';
  var style=document.createElement('style');
  style.textContent='.plaza-tabs{display:flex;gap:6px;flex-wrap:wrap;margin:6px 0}.plaza-tab{padding:6px 12px;border-radius:999px;border:1.5px solid rgba(185,169,255,.7);background:transparent;color:#fff;cursor:pointer;font:14px var(--f-ui)}.plaza-tab.on{background:#8f7bff;color:#fff}.plaza-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:8px;max-height:320px;overflow:auto;padding:2px}.plaza-card{display:flex;flex-direction:column;gap:4px;align-items:flex-start;text-align:left;padding:10px;border-radius:12px;border:1.5px solid rgba(185,169,255,.5);background:rgba(28,22,56,.72);color:#fff;cursor:pointer;font:14px var(--f-ui);word-break:break-all}.plaza-card.on{border-color:#ffd166;background:rgba(90,70,20,.55)}.plaza-cat{font-size:12px;opacity:.8}.plaza-sel{color:#ffd166;font-size:12px}.plaza-use{opacity:.6;font-size:12px}';
  document.head.appendChild(style);
  form.appendChild(box);
  document.getElementById('plazaFetch').onclick=fetchPlaza;
  document.getElementById('plazaSearch').addEventListener('input',function(){query=this.value.trim().toLowerCase();render()});
  box.querySelectorAll('.plaza-tab').forEach(function(b){b.onclick=function(){cat=b.dataset.cat;render()}});
  var libFetch=document.getElementById('aiLibFetch');
  if(libFetch)libFetch.addEventListener('click',function(){setTimeout(fetchPlaza,50)});
  ['aiLibModel','aiLibImageModel'].forEach(function(id){
    var e=document.getElementById(id);if(e)e.addEventListener('input',render);
  });
  render();
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',buildUI);else buildUI();
window.QYW_PLAZA={fetch:fetchPlaza,render:render,pick:pick,setModels:function(m){models=m||[];render()},models:function(){return models.slice()}};
})();
