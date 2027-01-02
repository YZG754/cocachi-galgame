/* 一键生成立绘：生图 → 浏览器内色键抠图 → 入素材库 */
(function(){
'use strict';
var CUS=window.QYW_CUSTOM,H,box,items=[],queue=[],failed=[],done=0,total=0,paused=false,running=false,epoch=0;
var HINT={nrm:'表情平静自然',hap:'开心地微笑',shy:'害羞脸红',sur:'惊讶睁大眼睛',ann:'生气皱眉'};
var PICK=['nrm','hap','shy','sur','ann'];
function $(s){return box.querySelector(s)}
function h(t){return String(t).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/"/g,'&quot;')}
function exprs(){return PICK.concat(Object.keys(CUS.customExprs()))}
function ename(e){return CUS.exprs()[e]||e}
function human(err){
  var m=String(err&&err.message||err),c=(/返回 (\d{3})/.exec(m)||[])[1];
  if(c==='401'||c==='403')return 'API Key 无效或没有图片权限，请到设置里检查';
  if(c==='402'||c==='429')return '请求太频繁或额度用完了，稍后再试';
  if(c==='404')return '接口地址或模型名不对，请检查图片 API 设置';
  if(c)return (+c>=500?'生图服务出错了':'生图请求被拒绝')+'（'+c+'）';
  if(/abort|timeout/i.test(m))return '等太久没有结果，已放弃';
  if(/fetch|network|load/i.test(m))return '连不上生图服务（网络问题，或对方不允许网页直接访问）';
  return /[\u4e00-\u9fa5]/.test(m)?m:'生成失败，请重试';
}
function describe(look,e){
  return 'galgame 立绘风格，日系动画插画，单人，正面半身像（腰部以上），人物居中完整不裁头。外貌：'+look+'。'+(HINT[e]||ename(e)+'的表情')+'。';
}
function withBg(t){
  return t+' 背景是'+($('#gBg').value==='green'?'纯绿色 #00FF00':'纯白色')+'单色平涂，无场景，无道具，无阴影，无文字，无水印。';
}
function fetchImage(text,wide,ref){
  var cfg=typeof aiCfgGet==='function'?aiCfgGet('img'):{};
  var p;
  if(cfg.apiKey&&cfg.base){
    var plain=function(){return AI_ENGINE.callImage(text,cfg).then(function(r){return r.url})};
    p=wide?AI_ENGINE.callImage(text,cfg,null,'1792x1024').then(function(r){return r.url}).catch(plain):ref?edit(cfg,text,ref).catch(plain):plain();
  }
  else p=Promise.resolve('https://image.pollinations.ai/prompt/'+encodeURIComponent(text)+'?width='+(wide?1280:768)+'&height='+(wide?720:1024)+'&nologo=true&seed='+Math.floor(Math.random()*1e9));
  return p.then(function(u){return fetch(u,AbortSignal.timeout?{signal:AbortSignal.timeout(180000)}:{})}).then(function(r){
    if(!r.ok)throw new Error('返回 '+r.status);
    return r.blob();
  }).then(function(b){if(b.type.indexOf('image/')!==0)throw new Error('服务返回的不是图片');return b});
}
/* 图生图：带上常态图作参考，脸型发色更一致；接口不支持时退回文生图 */
function edit(cfg,text,ref){
  var f=new FormData();f.append('model',cfg.model);f.append('prompt','保持参考图里人物的长相、发型和服装不变。'+text);f.append('image',ref,'ref.png');
  return fetch(cfg.base.replace(/\/$/,'')+'/images/edits',{method:'POST',headers:{Authorization:'Bearer '+cfg.apiKey},body:f,signal:AbortSignal.timeout(180000)})
    .then(function(r){if(!r.ok)throw new Error('返回 '+r.status);return r.json()})
    .then(function(j){var d=j.data[0];return d.url||'data:image/png;base64,'+d.b64_json});
}
function refFor(j){
  var it=j.e!=='nrm'&&$('#gRef').checked&&items.filter(function(x){return x.cid===(j.item||j).cid&&x.e==='nrm'})[0];
  return it?it.raw:null;
}
/* 色键：取四角颜色为背景色，只从图片边缘向内清除相近像素（衣服上的同色不会被挖洞） */
function cutout(blob,tol,feather){
  return createImageBitmap(blob).then(function(bm){
    var W=bm.width,Ht=bm.height,c=document.createElement('canvas');c.width=W;c.height=Ht;
    var x=c.getContext('2d');x.drawImage(bm,0,0);
    var im=x.getImageData(0,0,W,Ht),d=im.data;
    var keys=[[2,2],[W-3,2],[2,Ht-3],[W-3,Ht-3]].map(function(p){var i=(p[1]*W+p[0])*4;return [d[i],d[i+1],d[i+2]]});
    var seen=new Uint8Array(W*Ht),st=[];
    function push(n){if(!seen[n]){seen[n]=1;st.push(n)}}
    for(var a=0;a<W;a++){push(a);push((Ht-1)*W+a)}
    for(var b=0;b<Ht;b++){push(b*W);push(b*W+W-1)}
    while(st.length){
      var n=st.pop(),i=n*4,m=1e9;
      keys.forEach(function(k){m=Math.min(m,Math.hypot(d[i]-k[0],d[i+1]-k[1],d[i+2]-k[2]))});
      if(m>tol+feather)continue;
      d[i+3]=m<=tol?0:Math.round(d[i+3]*(m-tol)/feather);
      var px=n%W;
      if(px>0)push(n-1);if(px<W-1)push(n+1);if(n>=W)push(n-W);if(n<W*(Ht-1))push(n+W);
    }
    x.putImageData(im,0,0);
    return new Promise(function(ok){c.toBlob(ok,'image/png')});
  });
}
function recut(it){
  if(it.kept){it.cut=it.raw;URL.revokeObjectURL(it.cutUrl);it.cutUrl=URL.createObjectURL(it.raw);return Promise.resolve()} /* 库里已抠好的图不重复抠 */
  return cutout(it.raw,+$('#gTol').value,+$('#gFea').value||1).then(function(b){
    URL.revokeObjectURL(it.cutUrl);it.cut=b;it.cutUrl=URL.createObjectURL(b);
  });
}
function run(){
  if(running)return;
  running=true;var my=epoch;
  (function next(){
    if(my!==epoch)return;
    if(paused||!queue.length){running=false;progress();return}
    var j=queue.shift();
    var text=j.item?j.item.text:describe(j.look,j.e);
    fetchImage(withBg(text),false,refFor(j.item?{e:j.e,cid:j.item.cid}:j)).then(function(raw){
      if(my!==epoch)return;
      var it=j.item||{cid:j.cid,name:j.name,e:j.e,look:j.look,prefix:j.prefix,fit:j.fit,text:text,on:true,card:false};
      if(j.item){it.kept=false;it.on=true}
      URL.revokeObjectURL(it.rawUrl);it.raw=raw;it.rawUrl=URL.createObjectURL(raw);
      return recut(it).then(function(){if(!j.item)items.push(it)});
    }).catch(function(err){failed.push(j.name+' · '+ename(j.e)+'：'+human(err))})
    .then(function(){if(my!==epoch)return;done++;preview();progress();next()});
  })();
}
function progress(){
  $('#gProg').innerHTML=total?'<progress max="'+total+'" value="'+done+'"></progress> '+done+' / '+total+(paused?'（已暂停）':'')+
    (failed.length?'<br>失败 '+failed.length+' 张：<br>'+failed.map(h).join('<br>'):''):'';
  $('#gPause').textContent=paused?'继续':'暂停';
  $('#gPause').disabled=!total||done>=total;
}
function preview(){
  $('#gOut').innerHTML=items.map(function(it,i){
    return '<div class="ed-card" data-i="'+i+'"><b>'+h(it.name)+' · '+h(ename(it.e))+'</b><div class="gen-pair"><img src="'+it.rawUrl+'" alt="原图"><img class="gen-chk" src="'+(it.card?it.rawUrl:it.cutUrl)+'" alt="抠图"></div>'+
      '<label><input type="checkbox" data-k="on"'+(it.on?' checked':'')+'> 采用</label> <label><input type="checkbox" data-k="card"'+(it.card?' checked':'')+'> 卡片模式</label> <textarea class="ed-in" rows="3" data-text aria-label="这张图的提示词">'+h(it.text)+'</textarea><small>纯色背景、无文字等要求会自动附加</small> <button class="dbtn" data-re>按提示词重抽这张</button></div>';
  }).join('')+(items.length?'<button class="dbtn" id="gSave">确认入库并换上（会保存设定并刷新）</button>':'');
  var s=$('#gSave');if(s)s.onclick=store;
}
function store(){
  if(running||queue.length&&!paused){alert('还在生成中，请等完成或先暂停');return}
  var chosen=items.filter(function(it){return it.on}),groups={},apply={},jobs=[];
  chosen.forEach(function(it){(groups[it.cid]=groups[it.cid]||[]).push(it)});
  var lack=[];
  Object.keys(groups).forEach(function(cid){
    var g=groups[cid],p=g[0].prefix;
    if(/x$/.test(p||'')&&!CUS.has('spr_'+p+'_sch_nrm')&&!g.some(function(it){return it.e==='nrm'})){lack.push(g[0].name);return}
    if(!p){
      if(!g.some(function(it){return it.e==='nrm'})){lack.push(g[0].name);return}
      p='u'+Date.now().toString(36)+jobs.length+'z';apply[cid]=p;
    }
    g.forEach(function(it){(it.fit?[it.fit]:['sch','cas']).forEach(function(o){
      jobs.push([{type:'sprite',name:'spr_'+p+'_'+o+'_'+it.e,label:it.name,desc:it.name+'的立绘：'+ename(it.e)},it.card?it.raw:it.cut]);
    })});
  });
  if(lack.length){alert('缺少常态（nrm）图，无法入库：'+lack.join('、'));return}
  if(!jobs.length)return;
  jobs.reduce(function(c,j){return c.then(function(){return CUS.add(j[0],j[1])})},Promise.resolve())
    .then(function(){H.apply(apply)}).catch(function(){alert('入库失败：浏览器存储不可用或空间不足')});
}
function start(list){
  if(running){alert('还在生成中');return}
  if(!list.length){alert('没有可生成的内容（检查角色外貌是否填写）');return}
  var cfg=typeof aiCfgGet==='function'?aiCfgGet('img'):{};
  if(!confirm('将生成 '+list.length+' 张图。'+(cfg.apiKey?'使用你自己的 API Key，会产生费用。':'未填 Key，走免费的 pollinations 通道。')+'继续？'))return;
  epoch++;items=[];failed=[];queue=list;total=list.length;done=0;paused=false;running=false;preview();progress();run();
}
function jobsFor(c,es,look){
  return es.map(function(e){return {cid:c.id,name:c.name,e:e,look:look||c.look}});
}
function scenes(){
  var type=$('#sType').value,btn=$('#sGo'),msg=$('#sMsg'),bad=[],n=0;
  var list=$('#sList').value.split('\n').map(function(l){var m=l.split(/[|｜]/);return {label:(m[0]||'').trim(),desc:(m[1]||'').trim()}}).filter(function(x){return x.label&&x.desc});
  if(!list.length){alert('请按“名称|画面描述”填写，每行一张');return}
  if(!confirm('将生成 '+list.length+' 张。使用自己的 API Key 会产生费用。继续？'))return;
  btn.disabled=true;
  list.reduce(function(c,x){return c.then(function(){
    msg.textContent='生成中 '+(++n)+' / '+list.length;
    var name=(type==='cg'?'cg_自_':'自_')+x.label.replace(/[^\u4e00-\u9fa5A-Za-z0-9]/g,'').slice(0,20);
    if(CUS.has(name)){bad.push(x.label+'：已有同名素材');return}
    return fetchImage('galgame '+(type==='cg'?'剧情 CG':'背景，无人物')+'，日系动画风，横版构图，无文字无水印。'+x.desc,true)
      .then(function(b){return CUS.add({type:type,name:name,label:x.label,desc:x.desc},b)})
      .catch(function(e){bad.push(x.label+'：'+human(e))});
  })},Promise.resolve()).then(function(){
    btn.disabled=false;msg.textContent='完成 '+(list.length-bad.length)+' 张。'+bad.join('；');
  });
}
function picked(){return Array.prototype.map.call(box.querySelectorAll('[data-e]:checked'),function(i){return i.dataset.e})}
window.QYW_GEN={
  cutout:cutout,
  mount:function(el,hooks){
    H=hooks;
    if(box===el&&el.firstChild){fill();return}
    box=el;
    el.innerHTML='<div class="ed-card"><div class="ed-card-h"><b>✨ 一键生成立绘</b></div>'+
      '<label class="ed-lab">角色<select class="ed-in" id="gWho"></select></label>'+
      '<label class="ed-lab">外貌描述<textarea class="ed-in" id="gLook" rows="3"></textarea></label>'+
      '<div id="gExp"></div>'+
      '<div class="ed-row"><input class="ed-in" id="gCode" maxlength="3" placeholder="简写 如 afr"><input class="ed-in" id="gCn" maxlength="8" placeholder="表情名 如 害怕"><button class="dbtn" id="gAddE">添加表情</button></div>'+
      '<label class="ed-lab">服装<select class="ed-in" id="gFit"></select></label>'+
      '<div class="ed-row"><input class="ed-in" id="gFitCode" maxlength="3" placeholder="简写 如 swm"><input class="ed-in" id="gFitName" maxlength="8" placeholder="服装名 如 泳装"><button class="dbtn" id="gAddF">添加服装</button></div>'+
      '<label class="ed-lab">版本<select class="ed-in" id="gVer"><option value="">原版</option><option value="swap">性转版</option></select></label>'+
      '<label class="ed-lab">背景色<select class="ed-in" id="gBg"><option value="green">纯绿</option><option value="white">纯白</option></select></label>'+
      '<label class="ed-lab">抠图容差<input type="range" id="gTol" min="5" max="180" value="70"></label>'+
      '<label class="ed-lab">边缘羽化<input type="range" id="gFea" min="1" max="80" value="30"></label>'+
      '<label class="ed-row"><input type="checkbox" id="gRef" checked> 用常态图作参考（需接口支持图生图，仅自己的 Key）</label>'+
      '<div class="ed-row"><button class="dbtn" id="gOne">生成这个角色</button><button class="dbtn" id="gAll">全部角色一键生成</button><button class="dbtn" id="gPause" disabled>暂停</button></div>'+
      '<div id="gProg"></div><div id="gOut"></div></div>'+
      '<div class="ed-card"><div class="ed-card-h"><b>🏞 批量生成背景 / CG</b></div><select class="ed-in" id="sType"><option value="bg">背景</option><option value="cg">CG</option></select>'+
      '<textarea class="ed-in" id="sList" rows="4" placeholder="每行一张：名称|画面描述&#10;天台|傍晚的学校天台，晚霞，铁丝网"></textarea><button class="dbtn" id="sGo">生成并入库</button><div id="sMsg"></div></div>';
    $('#sGo').onclick=scenes;
    $('#gWho').onchange=function(){var c=H.chars()[+this.value];$('#gLook').value=c?c.look:''};
    $('#gAddE').onclick=function(){
      var k=$('#gCode').value.trim().toLowerCase(),n=$('#gCn').value.trim();
      if(!CUS.addExpr(k,n)){alert('简写须是 3 个小写字母且不与已有表情重复，名称不能为空');return}
      $('#gCode').value=$('#gCn').value='';fill();
    };
    $('#gAddF').onclick=function(){
      if(!CUS.addOutfit($('#gFitCode').value.trim().toLowerCase(),$('#gFitName').value.trim())){alert('简写须是 3 个小写字母且不重复，名称不能为空');return}
      $('#gFitCode').value=$('#gFitName').value='';fill();
    };
    $('#gOne').onclick=function(){
      var c=H.chars()[+$('#gWho').value],es=picked();
      if(es.indexOf('nrm')<0)es.unshift('nrm');
      var look=$('#gLook').value.trim();
      var fit=$('#gFit').value;
      if($('#gVer').value){
        if(!c||!/^u[a-z0-9]+z$/.test(c.spritePrefix||'')){alert('请先为这个角色生成或上传原版立绘并换上，再做性转版');return}
        var sw=look+'。性转版本：性别与原版相反，保留发色、瞳色和气质。'+(c.states||'');
        start(jobsFor(c,es,sw).map(function(j){j.prefix=c.spritePrefix+'x';return j}));return;
      }
      if(!fit){start(c&&look?jobsFor(c,es,look):[]);return}
      /* 换装：追加到角色现有的自定义立绘里，缺的服装回退到默认那套 */
      if(!c||!/^u[a-z0-9]+$/.test(c.spritePrefix||'')){alert('请先为这个角色生成或上传默认立绘并换上，再添加其他服装');return}
      start(jobsFor(c,es,look+'。穿着：'+CUS.outfits()[fit]+'（替换原有服装）').map(function(j){j.prefix=c.spritePrefix;j.fit=fit;return j}));
    };
    $('#gAll').onclick=function(){
      var es=picked();if(es.indexOf('nrm')<0)es.unshift('nrm');
      var all=[];H.chars().forEach(function(c){if(String(c.look).trim())all=all.concat(jobsFor(c,es))});
      start(all);
    };
    $('#gPause').onclick=function(){paused=!paused;progress();if(!paused)run()};
    $('#gTol').onchange=$('#gFea').onchange=function(){items.reduce(function(c,it){return c.then(function(){return recut(it)})},Promise.resolve()).then(preview)};
    $('#gOut').addEventListener('change',function(ev){
      var k=ev.target.dataset.k,card=ev.target.closest('[data-i]');
      if(k&&card){items[+card.dataset.i][k]=ev.target.checked;preview()}
    });
    $('#gOut').addEventListener('input',function(ev){
      if(ev.target.hasAttribute('data-text'))items[+ev.target.closest('[data-i]').dataset.i].text=ev.target.value;
    });
    $('#gOut').addEventListener('click',function(ev){
      if(!ev.target.hasAttribute('data-re')||running)return;
      var it=items[+ev.target.closest('[data-i]').dataset.i];
      queue=[{fit:it.fit,cid:it.cid,name:it.name,e:it.e,look:it.look,item:it}];total=1;done=0;failed=[];paused=false;progress();run();
    });
    fill();
  },
  /* 打开已入库的一套立绘：先原样列出（不生图、不花钱），改哪张重抽哪张 */
  regen:function(c,prefix,es){
    if(running){alert('还在生成中');return}
    var my=++epoch;items=[];queue=[];failed=[];total=0;done=0;paused=false;
    Promise.all(es.map(function(e){
      return fetch(assetV('assets/sprites/spr_'+prefix+'_sch_'+e+'.webp')).then(function(r){if(!r.ok)throw 0;return r.blob()}).then(function(b){
        return {cid:c.id,name:c.name,e:e,look:c.look,prefix:prefix,text:describe(c.look,e),on:false,card:false,kept:true,raw:b,cut:b,rawUrl:URL.createObjectURL(b),cutUrl:URL.createObjectURL(b)};
      });
    })).then(function(x){if(my!==epoch)return;items=x;preview();progress();box.scrollIntoView()})
    .catch(function(){alert('读不出这套立绘')});
  }
};
function fill(){
  var cs=H.chars(),w=$('#gWho'),v=w.value||'0',keep=picked();
  w.innerHTML=cs.map(function(c,i){return '<option value="'+i+'">'+h(c.name)+'</option>'}).join('');
  w.value=cs[+v]?v:'0';
  if(!$('#gLook').value&&cs[+w.value])$('#gLook').value=cs[+w.value].look;
  if(!keep.length)keep=['nrm','hap'];
  var f=$('#gFit'),fv=f.value,o=CUS.outfits();
  f.innerHTML='<option value="">默认服装</option>'+Object.keys(o).map(function(k){return '<option value="'+k+'">'+h(o[k])+'（'+k+'）</option>'}).join('');f.value=o[fv]?fv:'';
  $('#gExp').innerHTML=exprs().map(function(e){return '<label><input type="checkbox" data-e="'+e+'"'+(keep.indexOf(e)>=0?' checked':'')+'> '+h(ename(e))+'（'+e+'）</label> '}).join('');
}
})();
