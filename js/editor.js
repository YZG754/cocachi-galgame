/* ---- 栖云物语 · 内置 galgame 编辑器 ----
   玩家不用改代码，在游戏里改角色 / 世界设定 / 随机开局 / 结局，存 localStorage
   （键 qyw_editor_data），刷新后覆盖 CHARACTERS、AI_ROMANCE、AI_SWAPPABLE、
   AI_SETTING、RANDOM_OPENINGS、AI_ENDINGS 等全局数据，改成自己的 galgame。
   可导出/导入 JSON 设定包分享，一键恢复默认。

   注入时机：本脚本在 index.html 里排在 ai-engine.js 之后、ai-ui.js 之前。
   数据文件（characters/story-bible/ai-assets）和 ai-tools、ai-engine 都已加载，
   编辑器先快照默认数据，再把 localStorage 里的覆盖原地写进那些全局对象
   （数组用 splice、对象删键重填，保证 ai-tools 里写死的 AI_ROMANCE /
   AI_SWAPPABLE 数组引用本身被改掉），并包装 AI_ENGINE 的提示词组装：
   提示词正文里写死的旧角色名按「默认名 → 当前名」替换，末尾再附一段
   【编辑器设定覆盖】说明当前名单/攻略/性转/无立绘角色，与正文冲突时以它为准。
   ai-ui.js 在本脚本之后加载，它读到的已经是覆盖后的数据。

   立绘只能从已有素材里选前缀（纯静态站点没有后端，图片上传无处存放；
   想用自己的立绘请按 docs/修改指南.md 把文件放进 assets/sprites 再登记）。
   没选立绘的角色 AI 只出文字：提示词里明说不要对他调 switchSprite，
   switchSprite 真被调到也只回一句提示、不报错不崩。 */
(function(){
'use strict';
var LS_KEY='qyw_editor_data';
function clone(o){return JSON.parse(JSON.stringify(o))}
function esc(s){return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;')}

/* ---------- 默认数据快照（覆盖前先存好，恢复默认/做替换表都靠它） ---------- */
var DEF_CHARS=clone(CHARACTERS);
var DEF_ROMANCE=AI_ROMANCE.slice(),DEF_SWAPPABLE=AI_SWAPPABLE.slice();
var DEF_SETTING=clone(AI_SETTING),DEF_OPENINGS=clone(RANDOM_OPENINGS),DEF_ENDINGS=clone(AI_ENDINGS);
var DEF_SPRITES=clone(AI_SPRITES);

/* 立绘前缀目录：从 AI_SPRITES 的真实文件名归纳。
   每套立绘有原版前缀和性转版前缀（如 swq/swqx、llcb/llcg、wsy/wsyg），
   sqs、sxw 只有原版。选前缀就是选一整套现成立绘。 */
var PREFIX_OWNER={};   /* 前缀 -> 默认角色 id */
var PREFIX_FILES={};   /* 前缀 -> 文件名数组（不带路径和扩展名） */
Object.keys(DEF_SPRITES).forEach(function(id){
  (DEF_SPRITES[id].files||[]).forEach(function(f){
    var p=f.split('_')[1];if(!p)return;
    PREFIX_OWNER[p]=id;
    (PREFIX_FILES[p]=PREFIX_FILES[p]||[]).push(f);
  });
});
var PREFIX_PAIR={llcb:'llcg',llcg:'llcb',player:'playerx',playerx:'player',
  swq:'swqx',swqx:'swq',lxy:'lxyx',lxyx:'lxy',xqy:'xqyx',xqyx:'xqy',wsy:'wsyg',wsyg:'wsy'};
function defaultPrefix(id){return id==='llc'?'llcb':id}
function defaultSwappedPrefix(id){
  var p=PREFIX_PAIR[defaultPrefix(id)];
  return (p&&PREFIX_FILES[p])?p:'';
}
function outfitsOfPrefix(p){
  var out=[];
  (PREFIX_FILES[p]||[]).forEach(function(f){var o=f.split('_')[2];if(o&&out.indexOf(o)<0)out.push(o)});
  return out;
}
function exprsOfPrefix(p){
  var out=[];
  (PREFIX_FILES[p]||[]).forEach(function(f){var e=f.split('_')[3];if(e&&out.indexOf(e)<0)out.push(e)});
  return out;
}

/* ---------- 编辑数据模型 ---------- */
function defaultData(){
  return {
    version:1,
    characters:Object.keys(DEF_CHARS).map(function(id){
      var c=DEF_CHARS[id];
      return {id:id,name:c.name,short:c.short||'',role:c.role||'',gender:c.gender||'男',
        factions:(c.factions||[]).slice(),persona:c.persona||'',speech:c.speech||'',
        look:c.look||'',rel:clone(c.rel||{}),refuse:c.refuse||'',states:c.states||'',
        romance:DEF_ROMANCE.indexOf(id)>=0,swappable:DEF_SWAPPABLE.indexOf(id)>=0,
        spritePrefix:PREFIX_FILES[defaultPrefix(id)]?defaultPrefix(id):''};
    }),
    setting:clone(DEF_SETTING),
    openings:clone(DEF_OPENINGS),
    endings:clone(DEF_ENDINGS)
  };
}
var ID_RE=/^[a-z][a-z0-9_]*$/;
var RESERVED_ID={C:1,P:1,llcb:1,llcg:1,wsyg:1,playerx:1};
function normalizeData(raw){
  /* 校验并补全一份编辑数据（来自 localStorage 或导入文件）；不合法返回 {error} */
  if(!raw||typeof raw!=='object')return {error:'数据不是对象'};
  if(!Array.isArray(raw.characters)||!raw.characters.length)return {error:'缺少 characters 角色列表'};
  var seen={},chars=[],hasPlayer=false;
  for(var i=0;i<raw.characters.length;i++){
    var c=raw.characters[i]||{};
    var id=String(c.id||'').trim();
    if(!ID_RE.test(id))return {error:'角色 id 不合法：「'+id+'」（只能小写字母开头，含小写字母/数字/下划线）'};
    if(RESERVED_ID[id])return {error:'角色 id「'+id+'」是系统保留代号，换一个'};
    if(/x$/.test(id)&&id!=='player')return {error:'角色 id「'+id+'」不能以 x 结尾（x 是性转版后缀，会和原角色混淆）'};
    if(seen[id])return {error:'角色 id 重复：「'+id+'」'};
    seen[id]=1;
    if(id==='player')hasPlayer=true;
    var name=String(c.name||'').trim();
    if(id==='player')name='{P}';
    else if(!name)return {error:'角色「'+id+'」没有名字'};
    var rel={};
    if(c.rel&&typeof c.rel==='object')Object.keys(c.rel).forEach(function(k){rel[k]=String(c.rel[k]||'')});
    var prefix=String(c.spritePrefix||'');
    if(prefix&&!PREFIX_FILES[prefix])prefix='';
    chars.push({id:id,name:name,short:String(c.short||name),role:String(c.role||''),
      gender:String(c.gender||'男'),factions:Array.isArray(c.factions)?c.factions.map(String).filter(Boolean):[],
      persona:String(c.persona||''),speech:String(c.speech||''),look:String(c.look||''),
      rel:rel,refuse:String(c.refuse||''),states:String(c.states||''),
      romance:id!=='player'&&!!c.romance,swappable:!!c.swappable,spritePrefix:prefix});
  }
  if(!hasPlayer)return {error:'缺少主角 player（主角不可删）'};
  /* rel 里指向不存在角色的关系清掉 */
  chars.forEach(function(c){Object.keys(c.rel).forEach(function(k){if(!seen[k])delete c.rel[k]})});
  var st=(raw.setting&&typeof raw.setting==='object')?raw.setting:{};
  var setting={
    world:String(st.world!=null?st.world:DEF_SETTING.world),
    places:String(st.places!=null?st.places:DEF_SETTING.places),
    groups:String(st.groups!=null?st.groups:DEF_SETTING.groups),
    items:String(st.items!=null?st.items:DEF_SETTING.items),
    tone:String(st.tone!=null?st.tone:DEF_SETTING.tone),
    rules:Array.isArray(st.rules)?st.rules.map(String).filter(function(s){return s.trim()}):DEF_SETTING.rules.slice()
  };
  var openings=[];
  (Array.isArray(raw.openings)?raw.openings:[]).forEach(function(o,i){
    o=o||{};
    var place=String(o.place||'');
    if(AI_BG_NAMES.indexOf(place)<0)place=AI_BG_NAMES[0];
    openings.push({id:String(o.id||('ro'+(i+1))),place:place,
      chars:(Array.isArray(o.chars)?o.chars:[]).map(String).filter(function(id){return seen[id]&&id!=='player'}),
      event:String(o.event||''),hook:String(o.hook||'')});
  });
  var endings=clone(DEF_ENDINGS);
  if(raw.endings&&typeof raw.endings==='object')Object.keys(endings).forEach(function(k){
    var e=raw.endings[k];if(!e)return;
    endings[k]={n:String(e.n||endings[k].n),tag:String(e.tag||endings[k].tag),d:String(e.d||endings[k].d)};
  });
  return {data:{version:1,characters:chars,setting:setting,openings:openings,endings:endings}};
}

/* ---------- 应用覆盖 ---------- */
var ED=window.QYW_EDITOR={
  active:false,data:null,
  _prefix:{},_swappedPrefix:{},_romance:DEF_ROMANCE.slice(),
  nameOf:function(id){return (typeof CHARACTERS!=='undefined'&&CHARACTERS[id])?CHARACTERS[id].name:null},
  romance:function(){return ED._romance.slice()},
  prefixOf:function(id){return ED.active?(ED._prefix[id]||''):defaultPrefix(id)},
  swappedPrefixOf:function(id){return ED.active?(ED._swappedPrefix[id]||''):defaultSwappedPrefix(id)},
  hasSprite:function(id){return !ED.active||!!ED._prefix[id]}
};
var substPairs=[];   /* 提示词旧名替换表 [旧,新] */
function buildSubst(data){
  var pairs=[],byId={};
  data.characters.forEach(function(c){byId[c.id]=c});
  Object.keys(DEF_CHARS).forEach(function(id){
    if(id==='player')return;
    var d=DEF_CHARS[id],c=byId[id];
    if(!c){pairs.push([d.name,'某位同学']);if(d.short&&d.short!==d.name)pairs.push([d.short,'同学'])}
    else{
      if(c.name!==d.name)pairs.push([d.name,c.name]);
      if(c.short&&d.short&&c.short!==d.short)pairs.push([d.short,c.short]);
    }
  });
  /* 世界观改了的话，学校/班级名也跟着换（从新世界观第一句里认） */
  var w=data.setting.world||'';
  if(w!==DEF_SETTING.world){
    var school=(w.split(/[，。]/)[0]||'').trim();
    if(school&&school.length>=2&&school.length<=14&&school!=='临溪高级中学')pairs.push(['临溪高级中学',school]);
    var m=w.match(/[一二三四五六七八九十]+年[一二三四五六七八九十]+班/);
    if(m&&m[0]!=='二年四班')pairs.push(['二年四班',m[0]]);
  }
  pairs.sort(function(a,b){return b[0].length-a[0].length});
  return pairs;
}
function subst(text){
  if(!ED.active||!substPairs.length||typeof text!=='string')return text;
  var out=text;
  substPairs.forEach(function(p,i){out=out.split(p[0]).join(''+i+'')});
  substPairs.forEach(function(p,i){out=out.split(''+i+'').join(p[1])});
  return out;
}
function overrideNote(data){
  var names=data.characters.map(function(c){return c.id+'='+(c.id==='player'?'主角':c.name)}).join('、');
  var romance=data.characters.filter(function(c){return c.romance}).map(function(c){return c.name+'（'+c.id+'）'}).join('、')||'（无）';
  var swappable=data.characters.filter(function(c){return c.swappable}).map(function(c){return (c.id==='player'?'主角':c.name)+'（'+c.id+'）'}).join('、')||'（无）';
  var noSpr=data.characters.filter(function(c){return !c.spritePrefix}).map(function(c){return (c.id==='player'?'主角':c.name)+'（'+c.id+'）'}).join('、');
  var present={};data.characters.forEach(function(c){present[c.id]=1});
  var deleted=Object.keys(DEF_CHARS).filter(function(id){return !present[id]});
  var L=['','【编辑器设定覆盖（最高优先：玩家在内置编辑器里改过设定，与前面任何说法冲突时以本节和第三节角色表、第二节世界观为准）】',
    '- 当前角色名单（代号=名字）：'+names+'。switchSprite 和 lines 里的 speaker 只能用这些代号；前面示例里出现的代号如果不在名单里，不要照抄。',
    '- 可攻略（有好感度）：'+romance+'。不在这个名单里的人没有好感度，不要对他调 addAffection。',
    '- 可性转：'+swappable+'。不在这个名单里的人不要写他喝药水变性。'];
  if(deleted.length)L.push('- 已被玩家删除的代号：'+deleted.join('、')+'。这些人不存在，绝不能出场、说话、发短信，也不要在台词和旁白里提他们。');
  if(noSpr)L.push('- 没有立绘的角色：'+noSpr+'。不要对他们调 switchSprite（调了也不会有图），只用台词和旁白表现他们；谁说话谁上台的规矩对他们不适用。');
  L.push('- 角色的外貌、性格、说话方式一律以第三节角色表为准；前面素材目录和 CG 外貌速查里如果写了和角色表不一样的样子，以角色表为准。');
  return L.join('\n');
}
function genericCatalog(data){
  var L=['◆ 当前角色立绘（编辑器设定）：'];
  data.characters.forEach(function(c){
    var nm=c.id==='player'?'主角（你，玩家）':c.name;
    if(!c.spritePrefix){L.push('  - '+nm+'（'+c.id+'，'+c.role+'）：没有立绘，不要调 switchSprite，只用台词和旁白表现。');return}
    var outfits=outfitsOfPrefix(c.spritePrefix),exprs=exprsOfPrefix(c.spritePrefix);
    var swp=c.swappable?PREFIX_PAIR[c.spritePrefix]:'';
    var swTxt='';
    if(c.swappable&&swp&&PREFIX_FILES[swp])swTxt='；有性转版（switchSprite 传 swapped:true），性转版表情 '+exprsOfPrefix(swp).join('/');
    else if(c.swappable)swTxt='；可性转（switchSprite 传 swapped:true，立绘沿用同一套）';
    else swTxt='；没有性转版';
    L.push('  - '+nm+'（'+c.id+'，'+c.role+'）：服装 '+outfits.join('/')+'，表情 '+exprs.join('/')+swTxt);
  });
  L.push('  表情含义：nrm 平常 / hap 开心 / shy 害羞 / sur 惊讶 / ann 生气 / irr 不耐烦 / dis 嫌弃 / cry 哭 / cnf 疑惑 / thk 思考 / daz 茫然 / cur 好奇（只用上面各人列出的表情）。不要写文件名，程序按 id + outfit + expression 自己找图。');
  return L.join('\n');
}
var wrapped=false;
function wrapEngine(data){
  if(wrapped||typeof AI_ENGINE==='undefined')return;
  wrapped=true;
  var oBuild=AI_ENGINE.buildPromptLines,oCtx=AI_ENGINE.buildAiContext,
      oOpen=AI_ENGINE.buildOpeningMessages,oCat=AI_ENGINE.spriteCatalogText;
  AI_ENGINE.buildPromptLines=function(roleplayId){
    var t=oBuild.call(AI_ENGINE,roleplayId);
    if(!ED.active)return t;
    return subst(t)+'\n'+overrideNote(ED.data);
  };
  AI_ENGINE.buildAiContext=function(state,playerAction){
    var t=oCtx.call(AI_ENGINE,state,playerAction);
    return ED.active?subst(t):t;
  };
  AI_ENGINE.buildOpeningMessages=function(goneIds,roleplayId){
    var msgs=oOpen.call(AI_ENGINE,goneIds,roleplayId);
    if(ED.active&&Array.isArray(msgs))msgs.forEach(function(m){if(m&&typeof m.content==='string')m.content=subst(m.content)});
    return msgs;
  };
  AI_ENGINE.spriteCatalogText=function(){
    return ED.active?genericCatalog(ED.data):oCat.call(AI_ENGINE);
  };
}
function applyData(data){
  ED.data=data;ED.active=true;
  ED._prefix={};ED._swappedPrefix={};
  /* CHARACTERS 原地重填 */
  Object.keys(CHARACTERS).forEach(function(k){delete CHARACTERS[k]});
  data.characters.forEach(function(c){
    var outfits=c.spritePrefix?outfitsOfPrefix(c.spritePrefix):[];
    if(!outfits.length)outfits=[c.id==='player'?'cas':'sch'];
    var ch={id:c.id,name:c.name,short:c.short,role:c.role,gender:c.gender,
      factions:c.factions.slice(),persona:c.persona,speech:c.speech,refuse:c.refuse,
      look:c.look,rel:clone(c.rel),
      sprite:{type:c.id==='player'?'protagonist':'npc',outfits:outfits,
        expr:(c.spritePrefix?exprsOfPrefix(c.spritePrefix):EXPRESSIONS).slice(),swap:!!c.swappable}};
    if(c.states)ch.states=c.states;
    CHARACTERS[c.id]=ch;
    ED._prefix[c.id]=c.spritePrefix||'';
    var pair=c.spritePrefix?PREFIX_PAIR[c.spritePrefix]:'';
    ED._swappedPrefix[c.id]=(c.swappable&&pair&&PREFIX_FILES[pair])?pair:(c.spritePrefix||'');
  });
  /* ai-tools 里写死的两个数组：splice 原地改，引用不变、内容全换 */
  var romance=data.characters.filter(function(c){return c.romance}).map(function(c){return c.id});
  AI_ROMANCE.splice.apply(AI_ROMANCE,[0,AI_ROMANCE.length].concat(romance));
  ED._romance=romance.slice();
  var swappable=data.characters.filter(function(c){return c.swappable}).map(function(c){return c.id});
  AI_SWAPPABLE.splice.apply(AI_SWAPPABLE,[0,AI_SWAPPABLE.length].concat(swappable));
  /* 世界设定 / 随机开局 / 结局 */
  AI_SETTING.world=data.setting.world;AI_SETTING.places=data.setting.places;
  AI_SETTING.groups=data.setting.groups;AI_SETTING.items=data.setting.items;
  AI_SETTING.tone=data.setting.tone;
  AI_SETTING.rules.splice.apply(AI_SETTING.rules,[0,AI_SETTING.rules.length].concat(data.setting.rules));
  RANDOM_OPENINGS.splice.apply(RANDOM_OPENINGS,[0,RANDOM_OPENINGS.length].concat(clone(data.openings)));
  Object.keys(data.endings).forEach(function(k){AI_ENDINGS[k]=clone(data.endings[k])});
  /* 势力 / 说话人映射 / 表情表 / 立绘清单 */
  var factions=[];
  data.characters.forEach(function(c){c.factions.forEach(function(f){if(factions.indexOf(f)<0)factions.push(f)})});
  AI_FACTIONS.splice.apply(AI_FACTIONS,[0,AI_FACTIONS.length].concat(factions));
  Object.keys(SPEAKER_MAP).forEach(function(k){delete SPEAKER_MAP[k]});
  var firstNpc=data.characters.filter(function(c){return c.id!=='player'})[0];
  SPEAKER_MAP.C=CHARACTERS.llc?'llc':(firstNpc?firstNpc.id:'player');
  SPEAKER_MAP.P='player';
  data.characters.forEach(function(c){
    SPEAKER_MAP[c.id]=c.id;
    if(c.swappable){SPEAKER_MAP[c.id+'x']=c.id;var p=PREFIX_PAIR[c.spritePrefix];if(p)SPEAKER_MAP[p]=c.id}
  });
  Object.keys(NPC_EXPR).forEach(function(k){delete NPC_EXPR[k]});
  data.characters.forEach(function(c){
    NPC_EXPR[c.id]=c.spritePrefix?exprsOfPrefix(c.spritePrefix).slice():EXPRESSIONS.slice();
    if(!NPC_EXPR[c.id].length)NPC_EXPR[c.id]=['nrm'];
  });
  Object.keys(AI_SPRITES).forEach(function(k){delete AI_SPRITES[k]});
  data.characters.forEach(function(c){
    if(!c.spritePrefix)return;
    var files=(PREFIX_FILES[c.spritePrefix]||[]).slice();
    var pair=PREFIX_PAIR[c.spritePrefix];
    if(c.swappable&&pair&&PREFIX_FILES[pair])files=files.concat(PREFIX_FILES[pair]);
    var def=DEF_SPRITES[c.id];
    AI_SPRITES[c.id]={name:c.id==='player'?'主角':c.name,
      note:(def&&c.spritePrefix===defaultPrefix(c.id))?def.note:('编辑器指定立绘前缀 '+c.spritePrefix+'（借用已有素材）'),
      files:files};
  });
  /* 提示词组装里有直读 AI_SPRITES.llc/player 的地方，删了角色也不能崩：留空壳 */
  if(!AI_SPRITES.llc)AI_SPRITES.llc={name:'',note:'',files:[]};
  if(!AI_SPRITES.player)AI_SPRITES.player={name:'主角',note:'',files:[]};
  substPairs=buildSubst(data);
  wrapEngine(data);
}
function loadSaved(){
  try{
    var raw=localStorage.getItem(LS_KEY);
    if(!raw)return null;
    var norm=normalizeData(JSON.parse(raw));
    return norm.data||null;
  }catch(e){return null}
}
var saved=loadSaved();
if(saved)applyData(saved);

/* ---------- 编辑器界面 ---------- */
var work=null,selIdx=0,tab='chars',dirty=false;
function el(id){return document.getElementById(id)}
function setDirty(v){dirty=v;var s=el('edStatus');if(s)s.textContent=v?'有未保存的修改':(ED.active?'当前已应用编辑器设定（刷新后仍生效）':'当前使用默认设定')}
function field(label,inner,hint){
  return '<label class="ed-f"><span>'+esc(label)+'</span>'+inner+(hint?'<small>'+esc(hint)+'</small>':'')+'</label>';
}
function textIn(attr,val,ph){return '<input class="ed-in" data-f="'+attr+'" value="'+esc(val)+'" placeholder="'+esc(ph||'')+'">'}
function textArea(attr,val,rows){return '<textarea class="ed-in ed-ta" data-f="'+attr+'" rows="'+(rows||3)+'">'+esc(val)+'</textarea>'}
function prefixOptions(cur){
  var opts='<option value="">（无立绘：只出文字）</option>';
  Object.keys(PREFIX_FILES).sort().forEach(function(p){
    var owner=PREFIX_OWNER[p],on=owner==='player'?'主角':(DEF_CHARS[owner]?DEF_CHARS[owner].name:owner);
    opts+='<option value="'+p+'"'+(p===cur?' selected':'')+'>'+esc(on)+' · '+p+'（'+PREFIX_FILES[p].length+' 张）</option>';
  });
  return opts;
}
function renderCharList(){
  var box=el('edCharList');if(!box)return;
  box.innerHTML=work.characters.map(function(c,i){
    return '<button class="ed-chip'+(i===selIdx?' on':'')+'" data-i="'+i+'">'+esc(c.id==='player'?'主角（你）':c.name)+'</button>';
  }).join('')+'<button class="ed-chip ed-add" id="edAddChar">＋ 新增角色</button>';
  box.querySelectorAll('.ed-chip[data-i]').forEach(function(b){
    b.onclick=function(){selIdx=+b.dataset.i;renderCharList();renderCharForm()};
  });
  el('edAddChar').onclick=function(){
    var n=1,id;
    do{id='char'+n;n++}while(work.characters.some(function(c){return c.id===id}));
    work.characters.push({id:id,name:'新角色',short:'新角色',role:'同班同学',gender:'女',
      factions:work.characters[0]?work.characters[0].factions.slice():[],persona:'',speech:'',
      look:'',rel:{},refuse:'',states:'',romance:true,swappable:false,spritePrefix:''});
    selIdx=work.characters.length-1;setDirty(true);renderCharList();renderCharForm();
  };
}
function relToText(rel){
  return Object.keys(rel||{}).map(function(k){return k+'：'+rel[k]}).join('\n');
}
function textToRel(t){
  var rel={};
  String(t||'').split('\n').forEach(function(line){
    var m=line.match(/^\s*([a-z][a-z0-9_]*)\s*[:：=]\s*(.*)$/);
    if(m)rel[m[1]]=m[2];
  });
  return rel;
}
function renderCharForm(){
  var box=el('edCharForm');if(!box)return;
  var c=work.characters[selIdx];if(!c){box.innerHTML='';return}
  var isPlayer=c.id==='player';
  var preview=c.spritePrefix?('assets/sprites/spr_'+c.spritePrefix+'_'+(outfitsOfPrefix(c.spritePrefix)[0]||'sch')+'_nrm.webp'):'';
  box.innerHTML=
    (isPlayer?'<div class="ed-note">主角就是玩家本人：名字和性别开局时自定，这里只能改身份、外貌等设定，不能删、不能改 id，也不要给主角写性格（性格由玩家的选择决定）。</div>':'')+
    (c.id==='llc'?'<div class="ed-note">陆临川是同桌主线角色（药水变性、好感主线都挂在他身上）。可以改名改人设；删掉他这些功能会降级，不建议删。</div>':'')+
    '<div class="ed-grid2">'+
    field('角色 id（代号）',textIn('id',c.id,'如 abc'),isPlayer?'主角 id 固定 player':'小写字母开头；改 id 后旧存档里这个人的好感会对不上，建议新开存档')+
    field('名字',textIn('name',isPlayer?'（开局自定）':c.name,''))+
    field('短称',textIn('short',c.short,''),'亲近的人怎么叫他/她')+
    field('身份',textIn('role',c.role,'如 班长 / 戏剧社导演'))+
    field('性别','<select class="ed-in" data-f="gender">'+['男','女','自定义'].map(function(g){return '<option'+(g===c.gender?' selected':'')+'>'+g+'</option>'}).join('')+'</select>','本来性别')+
    field('势力（班级/社团）',textIn('factions',c.factions.join('、'),''),'多个用顿号或逗号分开')+
    '</div>'+
    field('人设 persona（核心：性格、背景、心结，写得越具体 AI 演得越准）',textArea('persona',c.persona,5))+
    field('说话方式 speech（语气、口癖）',textArea('speech',c.speech,3))+
    field('外貌 look（旁白描写和 AI 生 CG 用）',textArea('look',c.look,3))+
    field('性转/特殊状态 states（可空）',textArea('states',c.states,2),'变性后的样子等；不写 AI 就按外貌反推')+
    field('关系 rel（一行一条：对方id：关系）',textArea('rel',relToText(c.rel),3),'如 llc：同桌，爱揭他短')+
    field('拒绝台词 refuse（玩家想拿他/她的名字起名时）',textIn('refuse',c.refuse,''))+
    '<div class="ed-grid2">'+
    field('立绘（从已有素材里选一套）','<select class="ed-in" data-f="spritePrefix">'+prefixOptions(c.spritePrefix)+'</select>',
      '纯静态站点没有后端，不能上传图片；想用自己的立绘请按修改指南把文件放进 assets/sprites。没立绘的角色 AI 只出文字，不会报错。')+
    '<div class="ed-f"><span>立绘预览</span>'+(preview?'<img class="ed-prev" src="'+preview+'" alt="">':'<div class="ed-noprev">无立绘</div>')+'</div>'+
    '</div>'+
    '<div class="ed-checks">'+
    '<label><input type="checkbox" data-f="romance"'+(c.romance?' checked':'')+(isPlayer?' disabled':'')+'> 可攻略（有好感度）</label>'+
    '<label><input type="checkbox" data-f="swappable"'+(c.swappable?' checked':'')+'> 可性转（喝药水变性）</label>'+
    '</div>'+
    (isPlayer?'':'<button class="dbtn warn" id="edDelChar">删除这个角色</button>');
  box.querySelectorAll('[data-f]').forEach(function(inp){
    var f=inp.dataset.f;
    if(isPlayer&&(f==='id'||f==='name'))inp.disabled=true;
    inp.addEventListener('input',function(){
      var v=inp.type==='checkbox'?inp.checked:inp.value;
      if(f==='factions')c.factions=String(v).split(/[、,，]/).map(function(s){return s.trim()}).filter(Boolean);
      else if(f==='rel')c.rel=textToRel(v);
      else c[f]=v;
      setDirty(true);
      if(f==='name'||f==='id')renderCharList();
      if(f==='spritePrefix')renderCharForm();
    });
  });
  var del=el('edDelChar');
  if(del)del.onclick=function(){
    var msg=c.id==='llc'?'陆临川是同桌主线角色，删掉后药水/好感主线会降级。确定删除「'+c.name+'」吗？':'确定删除「'+c.name+'」吗？保存后他/她就不会再出场了。';
    if(!confirm(msg))return;
    work.characters.splice(selIdx,1);
    selIdx=Math.max(0,Math.min(selIdx,work.characters.length-1));
    setDirty(true);renderCharList();renderCharForm();
  };
}
function renderWorld(){
  var box=el('edWorld');if(!box)return;
  var s=work.setting;
  box.innerHTML=
    field('世界观 world',textArea('world',s.world,3),'一句话说清舞台：学校/城市/时代/氛围')+
    field('地点 places',textArea('places',s.places,4),'括号里是背景图代号，AI 靠它选背景；代号别改错，地点名可以换')+
    field('社团与组织 groups',textArea('groups',s.groups,3))+
    field('常见物品 items',textArea('items',s.items,2))+
    field('基调 tone',textArea('tone',s.tone,3))+
    field('规则 rules（一行一条）',textArea('rules',s.rules.join('\n'),6));
  box.querySelectorAll('[data-f]').forEach(function(inp){
    inp.addEventListener('input',function(){
      if(inp.dataset.f==='rules')work.setting.rules=inp.value.split('\n').filter(function(x){return x.trim()});
      else work.setting[inp.dataset.f]=inp.value;
      setDirty(true);
    });
  });
}
function renderOpenings(){
  var box=el('edOpenings');if(!box)return;
  var bgOpts=function(cur){
    return AI_BG.map(function(b){return '<option value="'+b.n+'"'+(b.n===cur?' selected':'')+'>'+esc(b.n)+'（'+esc(b.d.split('：')[0])+'）</option>'}).join('');
  };
  box.innerHTML='<div class="ed-note">随机开局是兜底种子：没配模型或 AI 编开局失败时随机抽一个。chars 填在场角色 id，多个用逗号分开。</div>'+
    work.openings.map(function(o,i){
      return '<div class="ed-card" data-i="'+i+'"><div class="ed-card-h"><b>开局 '+(i+1)+'</b><button class="dbtn warn ed-del-open">删除</button></div>'+
        '<div class="ed-grid2">'+
        field('地点（背景代号）','<select class="ed-in" data-f="place">'+bgOpts(o.place)+'</select>')+
        field('在场角色 id',textIn('chars',o.chars.join(','),'如 llc,swq'))+
        '</div>'+
        field('事件 event',textArea('event',o.event,2))+
        field('钩子 hook（一句细节）',textIn('hook',o.hook,''))+
        '</div>';
    }).join('')+'<button class="dbtn" id="edAddOpen">＋ 新增开局</button>';
  box.querySelectorAll('.ed-card').forEach(function(card){
    var i=+card.dataset.i,o=work.openings[i];
    card.querySelectorAll('[data-f]').forEach(function(inp){
      inp.addEventListener('input',function(){
        if(inp.dataset.f==='chars')o.chars=inp.value.split(/[,，、\s]+/).filter(Boolean);
        else o[inp.dataset.f]=inp.value;
        setDirty(true);
      });
    });
    card.querySelector('.ed-del-open').onclick=function(){
      work.openings.splice(i,1);setDirty(true);renderOpenings();
    };
  });
  el('edAddOpen').onclick=function(){
    work.openings.push({id:'ro'+Date.now().toString(36),place:AI_BG_NAMES[0],chars:[],event:'',hook:''});
    setDirty(true);renderOpenings();
  };
}
function renderEndings(){
  var box=el('edEndings');if(!box)return;
  box.innerHTML='<div class="ed-note">6 个 AI 结局的 id 固定，只能改名字和说明；AI 收尾时按好感和剧情选一个。</div>'+
    Object.keys(work.endings).map(function(k){
      var e=work.endings[k];
      return '<div class="ed-card" data-k="'+k+'"><div class="ed-card-h"><b>'+esc(k)+'</b></div>'+
        '<div class="ed-grid2">'+field('结局名',textIn('n',e.n,''))+field('标签',textIn('tag',e.tag,''))+'</div>'+
        field('说明（给 AI 看的判定标准）',textArea('d',e.d,2))+'</div>';
    }).join('');
  box.querySelectorAll('.ed-card').forEach(function(card){
    var e=work.endings[card.dataset.k];
    card.querySelectorAll('[data-f]').forEach(function(inp){
      inp.addEventListener('input',function(){e[inp.dataset.f]=inp.value;setDirty(true)});
    });
  });
}
function renderIO(){
  var box=el('edIO');if(!box)return;
  box.innerHTML=
    '<div class="ed-note">整份编辑数据（角色+世界+开局+结局）可以导出成一个 JSON 文件，就是你的 galgame 设定包，发给别人导入就能玩你的版本。导入会覆盖当前编辑数据并刷新生效。</div>'+
    '<div class="ed-row"><button class="dbtn" id="edExport">⬇ 导出设定包 JSON</button>'+
    '<label class="dbtn ed-file">⬆ 导入设定包<input type="file" id="edImport" accept=".json,application/json" hidden></label></div>'+
    '<div class="ed-note">恢复默认会清掉本机保存的编辑数据，回到原版《栖云物语》设定（存档本身不受影响，但旧存档里的角色名会变回默认）。</div>'+
    '<button class="dbtn warn" id="edReset">↩ 一键恢复默认设定</button>';
  el('edExport').onclick=function(){
    var norm=normalizeData(work);
    if(norm.error){showErr('导出前先修好：'+norm.error);return}
    var blob=new Blob([JSON.stringify(norm.data,null,2)],{type:'application/json'});
    var a=document.createElement('a');
    a.href=URL.createObjectURL(blob);a.download='栖云物语-设定包.json';
    document.body.appendChild(a);a.click();a.remove();
    setTimeout(function(){URL.revokeObjectURL(a.href)},15000);
  };
  el('edImport').onchange=function(ev){
    var f=ev.target.files&&ev.target.files[0];if(!f)return;
    var r=new FileReader();
    r.onload=function(){
      try{
        var norm=normalizeData(JSON.parse(String(r.result||'')));
        if(norm.error){showErr('导入失败：'+norm.error);return}
        localStorage.setItem(LS_KEY,JSON.stringify(norm.data));
        location.reload();
      }catch(e){showErr('导入失败：文件不是合法的 JSON')}
    };
    r.readAsText(f);
  };
  el('edReset').onclick=function(){
    if(!confirm('恢复默认设定？本机保存的编辑数据会被清掉，页面刷新后回到原版。'))return;
    try{localStorage.removeItem(LS_KEY)}catch(e){}
    location.reload();
  };
}
function showErr(msg){
  var e=el('edErr');if(!e)return;
  e.textContent=msg;e.style.display=msg?'':'none';
  if(msg)e.scrollIntoView({block:'center'});
}
function renderAll(){
  renderCharList();renderCharForm();renderWorld();renderOpenings();renderEndings();renderIO();
  document.querySelectorAll('.ed-tab').forEach(function(b){
    b.classList.toggle('on',b.dataset.tab===tab);
  });
  ['chars','world','openings','endings','io'].forEach(function(t){
    var s=el('edSec-'+t);if(s)s.style.display=(t===tab)?'':'none';
  });
  setDirty(dirty);
}
function buildUI(){
  var root=el('edRoot');if(!root||root.dataset.built)return;
  root.dataset.built='1';
  root.innerHTML=
    '<div class="ed-note">在这里改角色、世界设定、随机开局和结局，不用改代码，就能把《栖云物语》改成你自己的 galgame。'+
    '点「保存并刷新生效」后页面自动刷新，新设定对<b>新开的存档</b>完全生效；旧存档也能继续玩，但里面已经出现过的名字、好感对象可能对不上，改动大时建议新开一局。'+
    '设定只存在这台设备的浏览器里（localStorage），换设备前记得在「导入导出」里导出设定包。</div>'+
    '<div id="edErr" class="ed-err" style="display:none"></div>'+
    '<div class="ed-tabs">'+
    [['chars','👥 角色'],['world','🌍 世界设定'],['openings','🎲 随机开局'],['endings','🏁 结局'],['io','📦 导入导出']]
      .map(function(t){return '<button class="ed-tab" data-tab="'+t[0]+'">'+t[1]+'</button>'}).join('')+
    '</div>'+
    '<section id="edSec-chars"><div id="edCharList" class="ed-charlist"></div><div id="edCharForm"></div></section>'+
    '<section id="edSec-world"><div id="edWorld"></div></section>'+
    '<section id="edSec-openings"><div id="edOpenings"></div></section>'+
    '<section id="edSec-endings"><div id="edEndings"></div></section>'+
    '<section id="edSec-io"><div id="edIO"></div></section>'+
    '<div class="ed-savebar"><span id="edStatus"></span><button class="dbtn ed-save" id="edSave">💾 保存并刷新生效</button></div>';
  root.querySelectorAll('.ed-tab').forEach(function(b){
    b.onclick=function(){tab=b.dataset.tab;renderAll()};
  });
  el('edSave').onclick=function(){
    var norm=normalizeData(work);
    if(norm.error){showErr('保存失败：'+norm.error);return}
    showErr('');
    try{localStorage.setItem(LS_KEY,JSON.stringify(norm.data))}
    catch(e){showErr('保存失败：浏览器不让写本地存储（无痕模式？）');return}
    location.reload();
  };
}
ED.open=function(){
  buildUI();
  if(!work){work=ED.data?clone(ED.data):defaultData();selIdx=0;dirty=false}
  renderAll();
  var B=window.QYW_AI;
  if(B&&B.openScr)B.openScr('editor');
  else{var s=el('editor');if(s)s.classList.add('on')}
};
var btn=el('bEditor');
if(btn)btn.onclick=function(e){e.stopPropagation();ED.open()};
})();
