/* ---- 栖云物语 · AI 语音（移植自 3D 版：只用 AI 语音，不用浏览器合成）----
   服务商：阿里云百炼 CosyVoice / MiniMax / Qwen-Audio，或 OpenAI 兼容 /audio/speech。
   每角色一套音色 ID + 演绎风格，表情决定情感参数（语速/音调/音量/instruction）。
   台词播到哪句读哪句，下一句自动停上一句；旁白和主角不读。Key 只存本机。 */
(function(){
'use strict';
var LS='qyw_voice';
var CHARS=[['llc','陆临川'],['swq','苏晚晴'],['lxy','洛星野'],['xqy','许清晏'],['sqs','沈清霜'],['sxw','苏晓雾'],['wsy','温书言']];
var STYLE={
llc:{rate:1.06,pitch:1.04,openai:'shimmer',instruction:'元气傲娇的少女声，清亮有劲，语速稍快，嘴硬不服气，害羞时声音明显小下去，像 galgame 配音演员在演，不要平读'},
swq:{rate:1.1,pitch:1.07,openai:'alloy',instruction:'活泼八卦的少女声，音调偏高、语速快、嗓门亮，笑声爽朗，惊讶和兴奋时语调明显上扬，像 galgame 配音演员在演，不要平读'},
lxy:{rate:1.06,pitch:1.14,openai:'shimmer',instruction:'稚气软糯的小女孩声，声音细小、咬字圆润，认真时一本正经、尾音微微上扬，像 galgame 配音演员在演，不要平读'},
xqy:{rate:0.96,pitch:0.98,openai:'nova',instruction:'清冷慵懒的少女声，带一点困意和鼻音，语速偏慢但有起伏，嘴上疏离、亲近时句尾放软，像 galgame 配音演员在演，不要平读'},
sqs:{rate:0.98,pitch:1.0,openai:'nova',instruction:'沉稳清冷的少女声，咬字利落，语速平稳，认真时带一点不容置疑的压迫感，亲近时句尾放软，像 galgame 配音演员在演，不要平读'},
sxw:{rate:0.95,pitch:1.02,openai:'nova',instruction:'轻柔空灵的少女声，语速偏慢，吐字清晰，语气清冷温柔，句尾轻收、留一点呼吸感，像 galgame 配音演员在演，不要平读'},
wsy:{rate:1.0,pitch:0.95,openai:'echo',instruction:'温和斯文的少年声，语速平稳，吐字清楚，带一点书卷气和笑意，像 galgame 配音演员在演，不要平读'}};
var EMO={
nrm:{rate:1,pitch:1,vol:52,minimax:'calm',instruction:'自然聊天，有呼吸感和轻微语调起伏，句尾不要平直落下'},
hap:{rate:1.08,pitch:1.06,vol:64,minimax:'happy',instruction:'明显开心兴奋，带笑意，语调上扬，节奏轻快，尾音明亮'},
shy:{rate:0.9,pitch:1.04,vol:38,minimax:'calm',instruction:'害羞，声音放轻放软，略带犹豫和停顿，句尾收小，像不好意思说出口'},
sur:{rate:1.1,pitch:1.12,vol:62,minimax:'surprised',instruction:'惊讶，起音短促上扬，有倒吸一口气的感觉，语速稍快'},
ann:{rate:1.06,pitch:0.96,vol:68,minimax:'angry',instruction:'生气但克制，咬字加重，语气冲，停顿短促，不要大喊大叫'},
irr:{rate:1.08,pitch:0.94,vol:58,minimax:'disgusted',instruction:'烦躁不耐烦，带叹气感，语速偏快，尾音下沉，像被惹毛了'},
dis:{rate:0.94,pitch:0.92,vol:52,minimax:'disgusted',instruction:'嫌弃，尾音拖长一点，语调下沉，带冷笑和不屑'},
cry:{rate:0.84,pitch:1.02,vol:40,minimax:'sad',instruction:'难过哽咽，声音发颤放慢，停顿多，句尾弱下去，像快哭了'}};
function prefs(){
  var d={on:false,provider:'bailian',base:'https://dashscope.aliyuncs.com',key:'',model:'cosyvoice-v3.5-flash',rate:1,voices:{}};
  try{var s=JSON.parse(localStorage.getItem(LS)||'{}');for(var k in d)if(s[k]!=null)d[k]=s[k];}catch(e){}
  if(!d.voices||typeof d.voices!=='object')d.voices={};
  return d;
}
function save(p){try{localStorage.setItem(LS,JSON.stringify(p))}catch(e){}}
function cleanKey(k){return String(k||'').replace(/[^\x21-\x7e]/g,'')}
function toast(m){var t=document.getElementById('toast');if(t){t.textContent=m;t.classList.add('on');setTimeout(function(){t.classList.remove('on')},3200)}}
var warned={};
function fail(kind,msg){console.warn('[voice]',kind,msg);if(!warned[kind]){warned[kind]=1;toast('语音没播出来：'+msg)}}
function prosody(raw,expr){
  var cues=[],text=String(raw||'');
  text=text.replace(/[（(]([^）)]*)[）)]/g,function(m,inner){
    if(/笑|呵呵|嘻嘻/.test(inner))cues.push('呵呵…');else if(/叹|唉/.test(inner))cues.push('唉…');
    else if(/哭|哽咽|抽泣/.test(inner))cues.push('呜…');else if(/咳/.test(inner))cues.push('咳咳，');
    return '';
  }).replace(/\s+/g,' ').trim();
  if(!text)return '';
  text=text.replace(/\.{3,}/g,'…').replace(/。{2,}/g,'…').replace(/([！？!?])\1{2,}/g,'$1$1');
  if(cues[0]&&text.indexOf(cues[0])!==0)text=cues[0]+text;
  text=text.replace(/^(嗯|诶|哎|啊|喂)(?=[^、，,…！？!?。\s])/,'$1、');
  if(expr==='shy'||expr==='cry'||expr==='dis')text=text.replace(/…/g,'……').replace(/([、，])/,'…$1');
  if(['hap','sur','ann'].indexOf(expr)>=0&&!/[！？!?…]$/.test(text))text=text.replace(/[。．.]$/,'')+'！';
  if((expr==='shy'||expr==='cry')&&/[。．.]$/.test(text))text=text.replace(/[。．.]$/,'…');
  return text;
}
function emoParams(style,expr,text,rateMul){
  var emo=EMO[expr]||EMO.nrm;
  var bang=(text.match(/[！!]/g)||[]).length,ques=(text.match(/[？?]/g)||[]).length,dots=(text.match(/…/g)||[]).length;
  var rate=style.rate*emo.rate*(rateMul||1),pitch=style.pitch*emo.pitch,vol=emo.vol;
  if(bang){rate*=1+Math.min(bang,2)*0.03;pitch*=1+Math.min(bang,2)*0.02;vol+=Math.min(bang,2)*4}
  if(ques)pitch*=1.03;
  if(dots>=2){rate*=0.96;vol-=4}
  var cl=function(v,a,b){return Math.min(b,Math.max(a,v))};
  return {emo:emo,rate:cl(rate,0.6,1.6),pitch:cl(pitch,0.7,1.45),vol:cl(Math.round(vol),20,90)};
}
function fetchT(url,opts,ms){
  ms=ms||25000;
  if(typeof AbortController==='undefined')return fetch(url,opts);
  var c=new AbortController(),tm=setTimeout(function(){c.abort()},ms);
  return fetch(url,Object.assign({},opts,{signal:c.signal})).then(function(r){clearTimeout(tm);return r},function(e){clearTimeout(tm);throw e});
}
function charId(sp){
  if(sp==='C')return 'llc';
  if(typeof sp==='string'&&/x$/.test(sp)&&STYLE[sp.slice(0,-1)])return sp.slice(0,-1);
  return sp;
}
function charName(id){
  if(typeof CHARACTERS!=='undefined'&&CHARACTERS[id])return CHARACTERS[id].name;
  for(var i=0;i<CHARS.length;i++)if(CHARS[i][0]===id)return CHARS[i][1];
  return id;
}
function fetchTts(line){
  var p=prefs();
  if(!p.on||!line||line.kind!=='speak')return Promise.resolve(null);
  var id=charId(line.speaker);
  if(!id||id==='P'||id==='player')return Promise.resolve(null);
  var style=STYLE[id]||{rate:1,pitch:1,openai:'nova',instruction:'自然的少女声，像 galgame 配音演员在演，不要平读'};
  var expr=EMO[line.expr||line.expression]? (line.expr||line.expression):'nrm';
  var text=prosody(line.text,expr);
  if(!text)return Promise.resolve(null);
  var ep=emoParams(style,expr,text,p.rate);
  var instruction=style.instruction+'。本句情感：'+ep.emo.instruction+'。像真人面对面说话一样演出来，有呼吸感、停顿和重音，不要平读、不要播音腔';
  var key=cleanKey(p.key);
  if(!key&&typeof aiModelsEnsure==='function'){try{var lib=aiModelsEnsure();var m=lib.models.filter(function(x){return x.id===lib.activeTextId})[0];if(m)key=cleanKey(m.apiKey)}catch(e){}}
  if(!key){fail('nokey','语音 Key 没填，去设置 → AI 设置 → AI 语音里填');return Promise.resolve(null)}
  var job;
  if(p.provider==='openai'){
    var base=(p.base&&p.base.indexOf('dashscope')>=0?'https://api.openai.com/v1':(p.base||'https://api.openai.com/v1')).replace(/\/+$/,'');
    var model=(p.model&&p.model.indexOf('cosyvoice')!==0)?p.model:'tts-1';
    var voice=p.voices[id]||style.openai;
    var body={model:model,voice:voice,input:text,speed:Math.round(ep.rate*100)/100};
    if(/gpt-4o|instruct/i.test(model))body.instructions=instruction;
    job=fetchT(base+'/audio/speech',{method:'POST',headers:{'Content-Type':'application/json','Authorization':'Bearer '+key},body:JSON.stringify(body)})
      .then(function(r){if(!r.ok)return r.text().then(function(t){throw new Error('返回 '+r.status+(r.status===401?'（语音 Key 不对）':'')+(t?'：'+String(t).slice(0,140):''))});return r.blob()})
      .then(function(b){if(!b.size)throw new Error('语音接口返回了空音频');return b});
  }else{
    var ttsModel=p.model||'cosyvoice-v3.5-flash';
    var isMM=/^MiniMax\//i.test(ttsModel),isQwen=/^qwen-audio/i.test(ttsModel);
    var v=p.voices[id];
    if(!v&&isMM)v='female-shaonv';
    if(!v&&isQwen)v='longanhuan_v3.1';
    if(!v){fail('novoice','还没填'+charName(id)+'的音色 ID，去 AI 设置里填了就能开口');return Promise.resolve(null)}
    if((isMM||isQwen)&&/^cosyvoice-/i.test(v)){fail('mismatch',charName(id)+'填的是 CosyVoice 音色 ID，和当前模型不通用，换对应音色或把模型改回 CosyVoice');return Promise.resolve(null)}
    var bbase=(p.base||'https://dashscope.aliyuncs.com').replace(/\/+$/,'').replace(/\/(compatible-mode\/v1|api\/v1)$/,'');
    if(isMM){
      var mmText=text;
      if(/speech-2\.8/i.test(ttsModel)){
        mmText=mmText.replace(/……/g,'<#0.45#>').replace(/…/g,'<#0.3#>');
        var tag={hap:'(chuckle) ',sur:'(gasps) ',irr:'(sighs) ',dis:'(snorts) ',cry:'(sniffs) '}[expr];
        if(tag&&/[！？!?]/.test(text)&&mmText.charAt(0)!=='(')mmText=tag+mmText;
      }
      job=fetchT(bbase+'/api/v1/services/aigc/multimodal-generation/generation',{method:'POST',
        headers:{'Content-Type':'application/json','Authorization':'Bearer '+key},
        body:JSON.stringify({model:ttsModel,input:{text:mmText,
          voice_setting:{voice_id:v,speed:Math.round(ep.rate*100)/100,vol:Math.round(ep.vol/50*100)/100,
            pitch:Math.max(-12,Math.min(12,Math.round(12*Math.log2(ep.pitch)))),emotion:ep.emo.minimax},
          audio_setting:{sample_rate:32000,bitrate:128000,format:'mp3',channel:1},
          language_boost:'Chinese',output_format:'url'}})})
        .then(function(r){return r.json().catch(function(){return null}).then(function(j){
          var audio=j&&j.output&&j.output.data&&j.output.data.audio;
          if(!r.ok||!audio)throw new Error('百炼 MiniMax 返回 '+((j&&j.code)||r.status)+((r.status===401||r.status===403)?'（多半是语音 Key 不对）':''));
          return /^https?:\/\//.test(audio)?audio:new Blob([Uint8Array.from(audio.match(/../g).map(function(h){return parseInt(h,16)}))],{type:'audio/mpeg'});
        })});
    }else{
      job=fetchT(bbase+'/api/v1/services/audio/tts/SpeechSynthesizer',{method:'POST',
        headers:{'Content-Type':'application/json','Authorization':'Bearer '+key},
        body:JSON.stringify({model:ttsModel,input:{text:text,voice:v,format:'mp3',sample_rate:24000,
          rate:Math.round(ep.rate*100)/100,pitch:Math.round(ep.pitch*100)/100,volume:ep.vol,
          instruction:instruction,language_hints:['zh']}})})
        .then(function(r){return r.json().catch(function(){return null}).then(function(j){
          if(!r.ok||!j||!j.output||!j.output.audio||!j.output.audio.url)
            throw new Error('百炼返回 '+((j&&j.code)||r.status)+((j&&j.message)?'：'+String(j.message).slice(0,140):'')+((r.status===401||r.status===403)?'（多半是语音 Key 不对）':'')+(r.status===400?'（检查音色 ID 和模型是否匹配）':''));
          return j.output.audio.url;
        })});
    }
  }
  return job.catch(function(e){
    if(e&&e.name==='AbortError')fail('timeout','语音接口 25 秒没有响应，这句先只出字');
    else if(e instanceof TypeError)fail('cors','连不上语音接口（网络不通或跨域被拦），检查语音 Base');
    else fail('api',String(e&&e.message||e));
    return null;
  });
}
var cache=new WeakMap(),audio=null,token=0,blobUrl=null;
function release(){var a=audio;audio=null;if(a){a.onended=null;a.onerror=null;try{a.pause();a.removeAttribute('src');a.load()}catch(e){}}if(blobUrl){URL.revokeObjectURL(blobUrl);blobUrl=null}}
function stop(){token++;release()}
function promise(line){
  if(!line||line.kind!=='speak')return Promise.resolve(null);
  var p=prefs();if(!p.on)return Promise.resolve(null);
  var sig=[p.provider,p.base,p.model,p.voices[charId(line.speaker)]||'',line.text||'',line.expr||''].join('|');
  var hit=cache.get(line);
  if(hit&&hit.sig===sig)return hit.p;
  var pr=fetchTts(line).then(function(src){if(!src&&cache.get(line)&&cache.get(line).p===pr)cache.delete(line);return src});
  cache.set(line,{sig:sig,p:pr});
  return pr;
}
function speak(line){
  stop();var tk=token;
  if(!prefs().on)return;
  promise(line).then(function(src){
    if(!src||tk!==token||!prefs().on)return;
    try{
      var url=src instanceof Blob?(blobUrl=URL.createObjectURL(src)):src;
      var a=new Audio();audio=a;
      try{var st=JSON.parse(localStorage.getItem('qyw_set')||'{}');if(st.mute)return;a.volume=Math.min(1,Math.max(0,(st.vol==null?80:st.vol)/100))}catch(e){}
      a.onended=function(){if(tk===token)release()};
      a.onerror=function(){if(tk===token){release();fail('decode','音频解码失败，这句先只出字')}};
      a.src=url;
      var pr=a.play();if(pr&&pr.catch)pr.catch(function(e){if(tk===token&&e.name!=='AbortError')fail('play',e.name==='NotAllowedError'?'浏览器拦下了自动播放，点一下画面再试':'语音播放失败，这句先只出字')});
    }catch(e){if(tk===token)fail('play','语音播放失败，这句先只出字')}
  });
}
function prefetch(lines){(lines||[]).slice(0,2).forEach(function(l){if(prefs().on)promise(l)})}
/* ---- 抓取语音模型列表：OpenAI 兼容 /models（百炼走 compatible-mode/v1/models）---- */
function fetchModels(){
  var p=prefs(),key=cleanKey(p.key);
  if(!key&&typeof aiModelsEnsure==='function'){try{var lib=aiModelsEnsure();var m=lib.models.filter(function(x){return x.id===lib.activeTextId})[0];if(m)key=cleanKey(m.apiKey)}catch(e){}}
  if(!key)return Promise.reject(new Error('先填语音 API Key'));
  var base=(p.base||'').replace(/\/+$/,'');
  var url;
  if(p.provider==='openai')url=(base.indexOf('dashscope')>=0?'https://api.openai.com/v1':base)+'/models';
  else url=base.replace(/\/(compatible-mode\/v1|api\/v1)$/,'')+'/compatible-mode/v1/models';
  return fetchT(url,{method:'GET',headers:{'Authorization':'Bearer '+key}},20000).then(function(r){
    if(!r.ok)return r.text().then(function(t){throw new Error('返回 '+r.status+'：'+String(t||'').slice(0,140))});
    return r.json();
  }).then(function(j){
    var ids=[];(j&&j.data||[]).forEach(function(d){var id=d&&d.id?String(d.id):'';if(id&&ids.indexOf(id)<0)ids.push(id)});
    ids.sort();return ids;
  });
}
/* ---- 设置 UI：注入 AI 设置页签末尾 ---- */
function buildUI(){
  var pane=document.getElementById('pAI');
  if(!pane||document.getElementById('qywVoiceBox'))return;
  var p=prefs();
  var box=document.createElement('div');box.id='qywVoiceBox';
  var voiceRows=CHARS.map(function(c){
    return '<div class="opt"><label>'+c[1]+'音色 ID</label><div class="aifield"><input type="text" data-voice="'+c[0]+'" autocomplete="off" placeholder="声音复刻/设计返回的音色 ID" value="'+String(p.voices[c[0]]||'').replace(/"/g,'&quot;')+'"><button class="dbtn" data-vtest="'+c[0]+'">▶ 试听</button></div></div>';
  }).join('');
  box.innerHTML='<h3 class="ai-sec">🔊 AI 语音（角色开口说话）</h3>'+
    '<div class="hint">移植自 3D 版：台词播到哪句角色就读哪句，旁白和主角不读。只用 AI 语音合成，不用浏览器机械音。没填音色 ID 的角色不出声。Key 只存在这台设备的浏览器里。</div>'+
    '<div class="opt"><span>语音开关</span><div class="seg" id="qywVoiceOn"><button data-v="1">开（AI 语音朗读台词）</button><button data-v="0">关</button></div></div>'+
    '<div class="opt"><label>语音服务商</label><div class="aifield"><select id="qywVoiceProvider" style="flex:1;padding:9px 12px;border-radius:10px;border:1.5px solid rgba(185,169,255,.7);background:rgba(28,22,56,.72);color:#fff;font:15px var(--f-ui)"><option value="bailian">阿里云百炼 CosyVoice（可自定义音色）</option><option value="openai">OpenAI 兼容 /audio/speech</option></select></div></div>'+
    '<div class="opt"><label>语音接口地址 Base</label><div class="aifield"><input type="text" id="qywVoiceBase" autocomplete="off" value="'+String(p.base).replace(/"/g,'&quot;')+'"></div></div>'+
    '<div class="opt"><label>语音 API Key（不填则用模型库的 Key）</label><div class="aifield"><input type="password" id="qywVoiceKey" autocomplete="off" value="'+String(p.key).replace(/"/g,'&quot;')+'"></div></div>'+
    '<div class="opt"><label>语音模型</label><div class="aifield"><input type="text" id="qywVoiceModel" autocomplete="off" value="'+String(p.model).replace(/"/g,'&quot;')+'"></div></div>'+
    '<div class="opt"><span>抓取模型列表</span><div><button class="dbtn" id="qywVoiceFetch" type="button">从 API 拉取</button><span class="ai-stat" id="qywVoiceFetchStat"></span></div></div>'+
    '<div class="opt" id="qywVoicePickRow" style="display:none"><span>语音模型列表</span><div><select id="qywVoicePick" style="padding:8px 12px;border-radius:10px;border:1.5px solid rgba(185,169,255,.7);background:rgba(28,22,56,.72);color:#fff;font:15px var(--f-ui)"></select><span class="ai-stat">拉到的模型，选一个填进语音模型栏</span></div></div>'+
    '<div class="opt"><label>语速</label><div class="rng"><input type="range" id="qywVoiceRate" min="60" max="140" value="'+Math.round((p.rate||1)*100)+'"><span class="val" id="qywVoiceRateV"></span></div></div>'+
    voiceRows;
  pane.appendChild(box);
  function syncSeg(){box.querySelectorAll('#qywVoiceOn button').forEach(function(b){b.classList.toggle('on',(b.dataset.v==='1')===!!prefs().on)})}
  syncSeg();
  var prov=document.getElementById('qywVoiceProvider');prov.value=p.provider;
  var rateV=document.getElementById('qywVoiceRateV');
  function syncRate(){rateV.textContent=(document.getElementById('qywVoiceRate').value/100).toFixed(2)+'x'}
  syncRate();
  function collect(){
    var q=prefs();
    q.provider=prov.value;
    q.base=document.getElementById('qywVoiceBase').value.trim()||'https://dashscope.aliyuncs.com';
    q.key=cleanKey(document.getElementById('qywVoiceKey').value);
    q.model=document.getElementById('qywVoiceModel').value.trim()||(q.provider==='openai'?'tts-1':'cosyvoice-v3.5-flash');
    q.rate=document.getElementById('qywVoiceRate').value/100;
    box.querySelectorAll('[data-voice]').forEach(function(inp){q.voices[inp.dataset.voice]=inp.value.trim()});
    save(q);warned={};
    return q;
  }
  box.querySelectorAll('#qywVoiceOn button').forEach(function(b){
    b.onclick=function(){var q=collect();q.on=b.dataset.v==='1';save(q);syncSeg();if(!q.on)stop()};
  });
  box.addEventListener('input',function(){collect();syncRate()});
  box.addEventListener('change',function(){collect()});
  document.getElementById('qywVoiceFetch').onclick=function(){
    collect();
    var stat=document.getElementById('qywVoiceFetchStat');
    stat.textContent='拉取中…';
    fetchModels().then(function(ids){
      var pick=document.getElementById('qywVoicePick');
      pick.innerHTML='';
      var voiceIds=ids.filter(function(id){return /cosyvoice|tts|speech|MiniMax|qwen-audio/i.test(id)});
      (voiceIds.length?voiceIds:ids).forEach(function(id){var o=document.createElement('option');o.value=id;o.textContent=id;pick.appendChild(o)});
      document.getElementById('qywVoicePickRow').style.display=ids.length?'':'none';
      stat.textContent=ids.length?('拉到 '+ids.length+' 个模型'+(voiceIds.length?'，其中语音 '+voiceIds.length+' 个':'')):'接口没返回模型，可继续手动填写';
    }).catch(function(e){stat.textContent='拉取失败：'+String(e&&e.message||e)+'，可继续手动填写'});
  };
  document.getElementById('qywVoicePick').onchange=function(){
    document.getElementById('qywVoiceModel').value=this.value;collect();
  };
  box.querySelectorAll('[data-vtest]').forEach(function(b){
    b.onclick=function(){
      var q=collect();q.on=true;save(q);syncSeg();
      speak({kind:'speak',speaker:b.dataset.vtest,text:'你好呀，我是'+charName(b.dataset.vtest)+'，以后就由我来读台词啦。',expr:'hap'});
    };
  });
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',buildUI);else buildUI();
window.QYW_VOICE={speak:speak,stop:stop,prefetch:prefetch,prefs:prefs,fetchModels:fetchModels};
})();
