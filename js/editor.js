/* ---- 栖云物语 · 内置 galgame 编辑器 ----
   玩家不用改代码，在游戏里改角色 / 世界设定 / 随机开局 / 结局 / 系统提示词附加指令，存 localStorage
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
var PROMPT_KEY='qyw_prompt_extra';   /* 自定义系统提示词附加指令的镜像键（主存仍在编辑数据里，随设定包走） */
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
var CUS=window.QYW_CUSTOM,OWNER_LABEL={};
function addCustomPrefixes(){
  CUS.list().forEach(function(a){
    if(a.type!=='sprite')return;
    var p=a.name.split('_')[1],l=PREFIX_FILES[p]=PREFIX_FILES[p]||[];
    if(l.indexOf(a.name)<0)l.push(a.name);
    OWNER_LABEL[p]=a.label;PREFIX_OWNER[p]=p;
  });
}
addCustomPrefixes();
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
    endings:clone(DEF_ENDINGS),
    promptExtra:''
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
  return {data:{version:1,characters:chars,setting:setting,openings:openings,endings:endings,promptExtra:String(raw.promptExtra||'').slice(0,20000)}};
}

/* ---------- 应用覆盖 ---------- */
var ED=window.QYW_EDITOR={
  active:false,data:null,promptExtra:'',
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
    var out=subst(t)+'\n'+overrideNote(ED.data);
    var extra=String(ED.promptExtra||'').trim();
    if(extra)out+='\n\n【玩家自定义系统指令（最高优先：玩家在内置编辑器「系统提示词」页亲手写的附加指令，与前面任何说法冲突时以本节为准；但输出 JSON 格式和工具调用规则仍须遵守，否则画面无法渲染）】\n'+extra;
    return out;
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
  ED.data=data;ED.active=true;ED.promptExtra=String(data.promptExtra||'');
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
var BAK_KEY='qyw_editor_backup';
var hist=[],hpos=0,htimer=null;
function flushHist(){
  if(!htimer)return;
  clearTimeout(htimer);htimer=null;
  var s=JSON.stringify(work);
  if(s===hist[hpos])return;
  hist=hist.slice(0,hpos+1);hist.push(s);
  if(hist.length>100)hist.shift();
  hpos=hist.length-1;syncHistBtns();
}
function syncHistBtns(){
  var u=el('edUndo'),r=el('edRedo');
  if(u)u.disabled=hpos<=0&&!htimer;
  if(r)r.disabled=hpos>=hist.length-1;
}
function travel(step){
  flushHist();
  var p=hpos+step;if(p<0||p>=hist.length)return;
  hpos=p;work=JSON.parse(hist[p]);
  selIdx=Math.max(0,Math.min(selIdx,work.characters.length-1));
  dirty=p!==0;showErr('');renderAll();
}
/* 覆盖/清除本机设定前留一份备份，误操作可找回 */
function backup(){
  try{var cur=localStorage.getItem(LS_KEY);if(cur)localStorage.setItem(BAK_KEY,cur)}catch(e){}
}
function reload(){dirty=false;location.reload()}
function save(){
  var pe=String(work.promptExtra||'').trim();
  if(pe&&pe!==String(ED.promptExtra||'').trim()&&
     !confirm('⚠ 慎改确认：你改了系统提示词附加指令。\n改坏可能导致 AI 不出选项 / 不切立绘 / 剧情失控。\n确定保存并刷新生效吗？（改坏了可在编辑器「系统提示词」页清空恢复默认）'))return;
  var norm=normalizeData(work);
  if(norm.error){showErr('保存失败：'+norm.error);return}
  showErr('');
  backup();
  try{localStorage.setItem(LS_KEY,JSON.stringify(norm.data));localStorage.setItem(PROMPT_KEY,norm.data.promptExtra||'')}
  catch(e){showErr('保存失败：浏览器不让写本地存储（无痕模式或空间已满）');return}
  reload();
}
/* 改角色 id 时，别人的关系和开局里的引用一起改，否则保存时会被静默丢掉 */
function renameId(c,from,to){
  if(from===to||!ID_RE.test(to)||work.characters.some(function(o){return o!==c&&(o.id===to||o.id===from)}))return false;
  work.characters.forEach(function(o){
    if(o.rel&&Object.prototype.hasOwnProperty.call(o.rel,from)){o.rel[to]=o.rel[from];delete o.rel[from]}
  });
  work.openings.forEach(function(o){o.chars=o.chars.map(function(x){return x===from?to:x})});
  return true;
}
function healthCheck(){
  var out=[],ids={};
  var norm=normalizeData(work);
  if(norm.error)out.push('【无法保存】'+norm.error);
  work.characters.forEach(function(c){
    ids[c.id]=1;
    if(c.id!=='player'&&!String(c.persona).trim())out.push('角色「'+c.name+'」没写人设');
  });
  if(!work.characters.some(function(c){return c.romance}))out.push('没有任何可攻略角色');
  if(!work.openings.length)out.push('没有随机开局，AI 开场失败时将无兜底');
  work.openings.forEach(function(o,i){
    if(!String(o.event).trim())out.push('开局 '+(i+1)+' 没写事件');
    var bad=o.chars.filter(function(id){return !ids[id]||id==='player'});
    if(bad.length)out.push('开局 '+(i+1)+' 的在场角色无效（保存时会丢弃）：'+bad.join('、'));
  });
  return out;
}
function el(id){return document.getElementById(id)}
function setDirty(v){dirty=v;
  if(v){clearTimeout(htimer);htimer=setTimeout(flushHist,500)}
  syncHistBtns();var s=el('edStatus');if(s)s.textContent=v?'有未保存的修改':(ED.active?'当前已应用编辑器设定（刷新后仍生效）':'当前使用默认设定')}
function field(label,inner,hint){
  return '<label class="ed-f"><span>'+esc(label)+'</span>'+inner+(hint?'<small>'+esc(hint)+'</small>':'')+'</label>';
}
function textIn(attr,val,ph){return '<input class="ed-in" data-f="'+attr+'" value="'+esc(val)+'" placeholder="'+esc(ph||'')+'">'}
function textArea(attr,val,rows){return '<textarea class="ed-in ed-ta" data-f="'+attr+'" rows="'+(rows||3)+'">'+esc(val)+'</textarea>'}
function prefixOptions(cur){
  var opts='<option value="">（无立绘：只出文字）</option>';
  Object.keys(PREFIX_FILES).sort().forEach(function(p){
    var owner=PREFIX_OWNER[p],on=OWNER_LABEL[p]?'自定义：'+OWNER_LABEL[p]:owner==='player'?'主角':(DEF_CHARS[owner]?DEF_CHARS[owner].name:owner);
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
  var preview=c.spritePrefix?assetV('assets/sprites/spr_'+c.spritePrefix+'_'+(outfitsOfPrefix(c.spritePrefix)[0]||'sch')+'_nrm.webp'):'';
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
      '想用自己的立绘，先到「素材与标题」页上传。没立绘的角色 AI 只出文字。')+
    '<div class="ed-f"><span>立绘预览</span>'+(preview?'<img class="ed-prev" src="'+preview+'" alt="">':'<div class="ed-noprev">无立绘</div>')+'</div>'+
    '</div>'+
    '<div class="ed-checks">'+
    '<label><input type="checkbox" data-f="romance"'+(c.romance?' checked':'')+(isPlayer?' disabled':'')+'> 可攻略（有好感度）</label>'+
    '<label><input type="checkbox" data-f="swappable"'+(c.swappable?' checked':'')+'> 可性转（喝药水变性）</label>'+
    '</div>'+
    (isPlayer?'':'<div class="ed-row"><button class="dbtn" id="edDupChar">复制这个角色</button><button class="dbtn warn" id="edDelChar">删除这个角色</button></div>');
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
  var idIn=box.querySelector('[data-f="id"]'),oldId=c.id;
  idIn.addEventListener('change',function(){
    if(renameId(c,oldId,c.id))oldId=c.id;
    setDirty(true);
  });
  var dup=el('edDupChar');
  if(dup)dup.onclick=function(){
    var n=1,id;
    do{id='char'+n;n++}while(work.characters.some(function(o){return o.id===id}));
    var copy=clone(c);copy.id=id;copy.name=c.name+'（副本）';
    work.characters.splice(selIdx+1,0,copy);selIdx++;
    setDirty(true);renderCharList();renderCharForm();
  };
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
var TYPE_NAME={bg:'背景',cg:'CG',bgm:'音乐',sprite:'立绘'};
var EXPRS=['nrm','hap','shy','sur','ann','irr','dis','cry','cnf','thk','daz','cur'];
/* ---------- 一键生成立绘（单角色 / 全部角色批量 / 重生成） ---------- */
var EXPR_CN={nrm:'常态',hap:'微笑',shy:'害羞',sur:'惊讶',ann:'生气',irr:'不耐烦',dis:'嫌弃',cry:'哭',cnf:'疑惑',thk:'思考',daz:'茫然',cur:'好奇'};
var GEN={items:[],running:false,paused:false,queue:[],done:0,total:0,fails:[],targetPrefix:'',tol:60,bg:'green'};
function genPrompt(c,expr,look){
  var bg=GEN.bg==='white'?'纯白色':'纯绿色（#00FF00）';
  return 'galgame 视觉小说角色立绘，半身像（腰部以上），人物居中正面站立，'+(c.gender==='女'?'少女':c.gender==='男'?'少年':'人物')+
    '，'+(look||c.look||c.persona||c.role||'')+'。表情：'+EXPR_CN[expr]+'。日系动漫风格，线条干净，色彩明亮，'+
    '背景必须是完全均匀的'+bg+'纯色背景，不要任何场景、道具、文字、水印、阴影，方便抠图。';
}
function genFetchImage(prompt){
  var cfg=null;try{cfg=aiCfgGet('img')}catch(e){}
  if(cfg&&cfg.apiKey&&cfg.base&&cfg.model&&typeof AI_ENGINE!=='undefined'){
    return AI_ENGINE.callImage(prompt,cfg,null,'1024x1024').then(function(r){return fetch(r.url)}).then(function(r){
      if(!r.ok)throw new Error('下载生成图片失败（'+r.status+'）');return r.blob();
    });
  }
  /* 无 Key：免费通道 pollinations */
  var url='https://image.pollinations.ai/prompt/'+encodeURIComponent(prompt)+'?width=1024&height=1024&nologo=true&seed='+Math.floor(Math.random()*1e9);
  return fetch(url).then(function(r){
    if(!r.ok)throw new Error('免费生图通道返回 '+r.status+'，稍后再试或在设置里填图片 API Key');
    return r.blob();
  }).catch(function(e){
    if(/免费生图/.test(e.message))throw e;
    throw new Error('生图失败：连不上生图服务（'+e.message+'）。可在设置里填图片 API Key 后重试');
  });
}
function blobToImage(blob){
  return new Promise(function(ok,no){
    var img=new Image(),u=URL.createObjectURL(blob);
    img.onload=function(){ok(img)};img.onerror=function(){URL.revokeObjectURL(u);no(new Error('图片解码失败'))};
    img.src=u;
  });
}
/* 色键抠图：采样四角平均色为背景色，容差内透明、边缘羽化 */
function chromaKey(img,tol){
  var w=img.naturalWidth,h=img.naturalHeight,cv=document.createElement('canvas');
  cv.width=w;cv.height=h;
  var ctx=cv.getContext('2d');ctx.drawImage(img,0,0);
  var d=ctx.getImageData(0,0,w,h),px=d.data,pts=[[2,2],[w-3,2],[2,h-3],[w-3,h-3]],bg=[0,0,0];
  pts.forEach(function(p){var i=(p[1]*w+p[0])*4;bg[0]+=px[i]/4;bg[1]+=px[i+1]/4;bg[2]+=px[i+2]/4});
  var feather=40;
  for(var i=0;i<px.length;i+=4){
    var dr=px[i]-bg[0],dg=px[i+1]-bg[1],db=px[i+2]-bg[2];
    var dist=Math.sqrt(dr*dr+dg*dg+db*db);
    if(dist<tol)px[i+3]=0;
    else if(dist<tol+feather)px[i+3]=Math.round(px[i+3]*(dist-tol)/feather);
  }
  ctx.putImageData(d,0,0);
  return cv;
}
function canvasBlob(cv){return new Promise(function(ok){cv.toBlob(ok,'image/png')})}
function genOne(c,expr,look){
  return genFetchImage(genPrompt(c,expr,look)).then(blobToImage).then(function(img){
    return {charId:c.id,charName:c.id==='player'?'主角':c.name,expr:expr,img:img,mode:'cut',use:true};
  });
}
function genRenderPreview(){
  var box=el('edGenPrev');if(!box)return;
  if(!GEN.items.length){box.innerHTML='';return}
  box.innerHTML='<div class="ed-note">预览：左边原图，右边抠图结果（棋盘格=透明）。抠得不满意可调容差重抠，或切「卡片模式」不抠图直接用；取消勾选的不会存。确认后存入素材库并自动给角色换上这套立绘（记得最后点保存并刷新生效）。</div>'+
    GEN.items.map(function(it,i){
      return '<div class="ed-card"><div class="ed-card-h"><b>'+esc(it.charName)+' · '+EXPR_CN[it.expr]+'</b>'+
      '<label><input type="checkbox" data-genuse="'+i+'"'+(it.use?' checked':'')+'> 存这张</label></div>'+
      '<div class="ed-genimgs"><img data-genorig="'+i+'" alt="原图"><img data-gencut="'+i+'" class="ed-checker" alt="抠图"></div>'+
      '<div class="ed-row"><button class="dbtn" data-genmode="'+i+'">'+(it.mode==='cut'?'切卡片模式（不抠图）':'切抠图模式')+'</button>'+
      '<button class="dbtn" data-genredo="'+i+'">重抽这张</button></div></div>';
    }).join('')+
    '<div class="ed-row"><button class="dbtn ed-save" id="edGenSave">✔ 确认存入素材库</button></div>';
  GEN.items.forEach(function(it,i){
    var o=box.querySelector('[data-genorig="'+i+'"]'),cu=box.querySelector('[data-gencut="'+i+'"]');
    o.src=it.img.src;
    cu.src=it.mode==='cut'?chromaKey(it.img,GEN.tol).toDataURL('image/png'):it.img.src;
    cu.classList.toggle('ed-checker',it.mode==='cut');
  });
  box.querySelectorAll('[data-genuse]').forEach(function(cb){cb.onchange=function(){GEN.items[+cb.dataset.genuse].use=cb.checked}});
  box.querySelectorAll('[data-genmode]').forEach(function(b){b.onclick=function(){
    var it=GEN.items[+b.dataset.genmode];it.mode=it.mode==='cut'?'card':'cut';genRenderPreview();
  }});
  box.querySelectorAll('[data-genredo]').forEach(function(b){b.onclick=function(){
    var i=+b.dataset.genredo,it=GEN.items[i],c=work.characters.filter(function(x){return x.id===it.charId})[0];
    b.disabled=true;b.textContent='重抽中…';
    genOne(c,it.expr,el('edGenLook').value.trim()).then(function(nit){GEN.items[i]=nit;genRenderPreview()})
      .catch(function(e){b.disabled=false;b.textContent='重抽这张';showErr(e.message)});
  }});
  el('edGenSave').onclick=genSave;
}
function genSave(){
  var use=GEN.items.filter(function(it){return it.use});
  if(!use.length){showErr('没有勾选要存的图');return}
  /* 按角色分组：重生成复用旧前缀覆盖，否则新前缀 */
  var byChar={};
  use.forEach(function(it){(byChar[it.charId]=byChar[it.charId]||[]).push(it)});
  var jobs=[];
  Object.keys(byChar).forEach(function(cid){
    var c=work.characters.filter(function(x){return x.id===cid})[0];
    var prefix=(GEN.targetPrefix&&Object.keys(byChar).length===1)?GEN.targetPrefix:('u'+Date.now().toString(36)+cid.replace(/[^a-z0-9]/g,'').slice(0,4)+'z');
    byChar[cid].forEach(function(it){
      var p=it.mode==='cut'?canvasBlob(chromaKey(it.img,GEN.tol)):canvasBlob((function(){var cv=document.createElement('canvas');cv.width=it.img.naturalWidth;cv.height=it.img.naturalHeight;cv.getContext('2d').drawImage(it.img,0,0);return cv})());
      jobs.push(p.then(function(blob){
        return ['sch','cas'].reduce(function(ch,o){
          return ch.then(function(){return CUS.add({type:'sprite',name:'spr_'+prefix+'_'+o+'_'+it.expr,
            label:c.id==='player'?'主角':c.name,
            desc:'AI生成立绘：'+(c.id==='player'?'主角':c.name)+'（'+cid+'）'+EXPR_CN[it.expr]+(it.mode==='card'?'，卡片模式未抠图':'')},blob)});
        },Promise.resolve());
      }));
    });
    if(c)c.spritePrefix=prefix;
  });
  Promise.all(jobs).then(function(){
    addCustomPrefixes();GEN.items=[];GEN.targetPrefix='';setDirty(true);showErr('');
    alert('已存入素材库并给角色换上新立绘，点「保存并刷新生效」后正式生效');
    renderAll();
  }).catch(function(e){showErr('存入失败：'+e.message)});
}
function genProgress(){
  var bar=el('edGenBar'),txt=el('edGenProg');
  if(bar)bar.style.width=(GEN.total?Math.round(GEN.done/GEN.total*100):0)+'%';
  if(txt)txt.textContent=GEN.total?('进度 '+GEN.done+' / '+GEN.total+(GEN.fails.length?'，失败 '+GEN.fails.length+' 张（已跳过）':'')):'';
}
function genRunQueue(){
  if(!GEN.queue.length){
    GEN.running=false;genProgress();genRenderPreview();
    if(GEN.fails.length)showErr('有 '+GEN.fails.length+' 张生成失败已跳过：'+GEN.fails.slice(0,3).join('；'));
    return;
  }
  if(GEN.paused)return;
  var job=GEN.queue.shift();
  genOne(job.c,job.expr,job.look).then(function(it){GEN.items.push(it)})
    .catch(function(e){GEN.fails.push(job.c.name+EXPR_CN[job.expr]+'：'+e.message)})
    .then(function(){GEN.done++;genProgress();genRenderPreview();genRunQueue()});
}
function genStart(chars,exprs,look){
  if(GEN.running){showErr('正在生成中，先暂停或等它跑完');return}
  if(!exprs.length){showErr('至少勾选一个表情');return}
  GEN.items=[];GEN.fails=[];GEN.done=0;GEN.paused=false;GEN.running=true;
  GEN.queue=[];
  chars.forEach(function(c){exprs.forEach(function(e){GEN.queue.push({c:c,expr:e,look:c===chars[0]&&chars.length===1?look:(c.look||'')})})});
  GEN.total=GEN.queue.length;genProgress();genRenderPreview();genRunQueue();
}
function renderAssets(){
  var box=el('edAssets');if(!box)return;
  var b=CUS.brand(),groups={};
  CUS.list().forEach(function(a){
    var k=a.type==='sprite'?a.name.split('_')[1]:a.name;
    (groups[k]=groups[k]||{type:a.type,label:a.label,names:[]}).names.push(a.name);
  });
  box.innerHTML=
    '<div class="ed-card"><div class="ed-card-h"><b>标题画面</b></div>'+
    field('游戏名',textIn('title',b.title||'',document.title))+field('副标题',textIn('sub',b.sub||'',''))+field('标语',textIn('tag',b.tag||'',''))+
    '<button class="dbtn" id="edBrand">应用标题</button></div>'+
    '<div class="ed-card"><div class="ed-card-h"><b>上传素材</b></div>'+
    field('类型','<select class="ed-in" id="edType">'+Object.keys(TYPE_NAME).map(function(k){return '<option value="'+k+'">'+TYPE_NAME[k]+'</option>'}).join('')+'</select>')+
    field('名称','<input class="ed-in" id="edName" maxlength="20" placeholder="如 雨夜天台 / 林小满">')+
    field('给 AI 的说明（背景、CG、音乐什么时候用）','<input class="ed-in" id="edDesc">')+
    field('选择文件','<input class="ed-in" type="file" id="edFile" multiple accept="image/*,audio/*">','立绘可一次选多张表情，文件名以表情代号结尾（'+EXPRS.join(' ')+'），如 xiaoman_hap.png；必须有一张 nrm（只选一张时自动当作 nrm）。建议用透明背景。')+
    '<button class="dbtn" id="edUp">上传</button></div>'+
    '<div class="ed-card"><div class="ed-card-h"><b>✨ 一键生成立绘</b></div>'+
    '<div class="ed-note">按角色外貌自动生成立绘：纯色背景生成后浏览器内色键抠图，预览确认再存。优先用设置里的图片 API Key，没填 Key 时走免费通道（质量和速度看运气）。全部角色批量生成会逐个角色逐个表情排队，失败自动跳过。</div>'+
    field('角色','<select class="ed-in" id="edGenChar">'+work.characters.map(function(c){return '<option value="'+c.id+'">'+esc(c.id==='player'?'主角（你）':c.name)+'</option>'}).join('')+'</select>')+
    field('外貌描述（默认带角色 look，可改）','<textarea class="ed-in ed-ta" id="edGenLook" rows="3"></textarea>')+
    '<div class="ed-f"><span>表情（可多选批量）</span><div class="ed-checks" id="edGenExprs">'+
      ['nrm','hap','shy','sur','ann'].map(function(e){return '<label><input type="checkbox" value="'+e+'"'+(e==='nrm'||e==='hap'?' checked':'')+'> '+EXPR_CN[e]+'</label>'}).join('')+'</div></div>'+
    '<div class="ed-grid2">'+
    field('背景色（抠图用）','<select class="ed-in" id="edGenBg"><option value="green">纯绿</option><option value="white">纯白</option></select>')+
    field('抠图容差（越大抠得越狠）','<input class="ed-in" type="range" id="edGenTol" min="10" max="160" value="'+GEN.tol+'">')+
    '</div>'+
    '<div class="ed-row"><button class="dbtn" id="edGenOne">✨ 生成这个角色</button>'+
    '<button class="dbtn" id="edGenAll">✨ 全部角色一键生成</button>'+
    '<button class="dbtn" id="edGenPause">⏸ 暂停</button></div>'+
    '<div class="ed-genbarwrap"><div class="ed-genbar" id="edGenBar"></div></div><div id="edGenProg" class="ed-note"></div>'+
    '<div id="edGenPrev"></div></div>'+
    Object.keys(groups).map(function(k){var g=groups[k];
      return '<div class="ed-card"><div class="ed-card-h"><b>'+TYPE_NAME[g.type]+' · '+esc(g.label)+(g.type==='sprite'?'（'+g.names.length+' 张）':'')+'</b><button class="dbtn warn" data-del="'+esc(k)+'">删除</button></div>'+
        (g.type==='sprite'?'<div class="ed-row"><button class="dbtn" data-regen="'+esc(k)+'">✨ 重生成</button><label class="dbtn ed-file">⬆ 导入替换<input type="file" multiple accept="image/*" hidden data-replace="'+esc(k)+'"></label></div>':'')+'</div>';
    }).join('');
  el('edBrand').onclick=function(){
    var v={};box.querySelectorAll('[data-f]').forEach(function(i){v[i.dataset.f]=i.value.trim()});
    CUS.setBrand(v);showErr('');alert('标题已应用');
  };
  el('edUp').onclick=function(){
    var type=el('edType').value,label=el('edName').value.trim(),desc=el('edDesc').value.trim();
    var files=Array.prototype.slice.call(el('edFile').files);
    var safe=label.replace(/[^\u4e00-\u9fa5A-Za-z0-9]/g,'').slice(0,20);
    if(!safe||!files.length){showErr('请填名称并选择文件');return}
    var kind=type==='bgm'?'audio/':'image/';
    if(files.some(function(f){return f.type.indexOf(kind)!==0||f.size>15728640})){showErr('文件类型不对，或单个超过 15MB');return}
    var jobs=[];
    if(type==='sprite'){
      var p='u'+Date.now().toString(36)+'z',got={};
      files.forEach(function(f){
        var m=/([a-z]{3})\.[^.]+$/i.exec(f.name),e=m&&m[1].toLowerCase();
        if(files.length===1)e='nrm';
        if(EXPRS.indexOf(e)>=0)got[e]=f;
      });
      if(!got.nrm){showErr('立绘需要一张以 nrm 结尾的常态图');return}
      Object.keys(got).forEach(function(e){['sch','cas'].forEach(function(o){jobs.push([{type:type,name:'spr_'+p+'_'+o+'_'+e,label:label,desc:desc},got[e]])})});
    }else{
      var name=(type==='cg'?'cg_自_':'自_')+safe;
      if(CUS.list().some(function(a){return a.name===name})){showErr('已有同名素材');return}
      jobs.push([{type:type,name:name,label:label,desc:desc||label},files[0]]);
    }
    jobs.reduce(function(c,j){return c.then(function(){return CUS.add(j[0],j[1])})},Promise.resolve()).then(function(){
      addCustomPrefixes();showErr('');renderAll();
    }).catch(function(){showErr('上传失败：浏览器存储不可用或空间不足')});
  };
  /* 一键生成立绘 wiring */
  var genChar=el('edGenChar'),genLook=el('edGenLook');
  function syncLook(){var c=work.characters.filter(function(x){return x.id===genChar.value})[0];genLook.value=c?(c.look||''):''}
  genChar.onchange=syncLook;syncLook();
  el('edGenBg').onchange=function(){GEN.bg=this.value};
  el('edGenTol').oninput=function(){GEN.tol=+this.value;genRenderPreview()};
  function pickedExprs(){return Array.prototype.slice.call(el('edGenExprs').querySelectorAll('input:checked')).map(function(i){return i.value})}
  el('edGenOne').onclick=function(){
    var c=work.characters.filter(function(x){return x.id===genChar.value})[0];
    GEN.targetPrefix='';genStart([c],pickedExprs(),genLook.value.trim());
  };
  el('edGenAll').onclick=function(){
    if(!confirm('给全部 '+work.characters.length+' 个角色逐个生成立绘？表情 '+pickedExprs().length+' 种，共 '+(work.characters.length*pickedExprs().length)+' 张，可能要等几分钟（用自己的 Key 会产生费用）。'))return;
    GEN.targetPrefix='';genStart(work.characters.slice(),pickedExprs(),'');
  };
  el('edGenPause').onclick=function(){
    GEN.paused=!GEN.paused;this.textContent=GEN.paused?'▶ 继续':'⏸ 暂停';
    if(!GEN.paused&&GEN.running)genRunQueue();
  };
  genProgress();genRenderPreview();
  /* 素材列表：重生成 / 导入替换 */
  box.querySelectorAll('[data-regen]').forEach(function(btn){
    btn.onclick=function(){
      var prefix=btn.dataset.regen,g=groups[prefix];
      var c=work.characters.filter(function(x){return x.spritePrefix===prefix})[0]||
            work.characters.filter(function(x){return x.name===g.label})[0];
      if(!c){showErr('找不到这套立绘对应的角色，先在角色页把这套立绘选给某个角色');return}
      genChar.value=c.id;syncLook();
      var exprs=exprsOfPrefix(prefix);
      el('edGenExprs').querySelectorAll('input').forEach(function(i){i.checked=exprs.indexOf(i.value)>=0});
      GEN.targetPrefix=prefix;
      el('edGenOne').scrollIntoView({block:'center'});
      showErr('');genStart([c],exprs.length?exprs:['nrm'],genLook.value.trim());
    };
  });
  box.querySelectorAll('[data-replace]').forEach(function(inp){
    inp.onchange=function(){
      var prefix=inp.dataset.replace,g=groups[prefix];
      var files=Array.prototype.slice.call(inp.files);inp.value='';
      if(!files.length)return;
      if(files.some(function(f){return f.type.indexOf('image/')!==0||f.size>15728640})){showErr('文件类型不对，或单个超过 15MB');return}
      var got={};
      files.forEach(function(f){
        var m=/([a-z]{3})\.[^.]+$/i.exec(f.name),e=m&&m[1].toLowerCase();
        if(files.length===1)e='nrm';
        if(EXPRS.indexOf(e)>=0)got[e]=f;
      });
      if(!Object.keys(got).length){showErr('文件名要以表情代号结尾（如 xiaoman_hap.png），只选一张时自动当常态 nrm');return}
      var jobs=[];
      Object.keys(got).forEach(function(e){['sch','cas'].forEach(function(o){
        jobs.push(CUS.add({type:'sprite',name:'spr_'+prefix+'_'+o+'_'+e,label:g.label,desc:'导入替换立绘：'+g.label},got[e]));
      })});
      Promise.all(jobs).then(function(){addCustomPrefixes();showErr('');alert('已导入替换，刷新页面后新图生效');renderAll()})
        .catch(function(){showErr('导入替换失败：浏览器存储不可用或空间不足')});
    };
  });
  box.querySelectorAll('[data-del]').forEach(function(btn){
    btn.onclick=function(){
      var g=groups[btn.dataset.del];
      if(!confirm('删除「'+g.label+'」？用到它的角色和开局会失去这项素材。'))return;
      CUS.remove(g.names).then(reloadKeep);
    };
  });
}
/* 删除素材后需要重载目录；有未保存修改时让浏览器提醒 */
function reloadKeep(){location.reload()}
function renderPrompt(){
  var box=el('edPrompt');if(!box)return;
  if(work.promptExtra==null)work.promptExtra='';
  box.innerHTML=
    '<div class="ed-err" style="display:block">⚠ 慎改：改坏可能导致 AI 不出选项 / 不切立绘 / 剧情失控。这里只能写<b>附加</b>指令，核心的工具调用和输出格式规则不开放删除，就是为了防改坏；写之前想清楚，改坏了点下面「清空」恢复默认即可。</div>'+
    '<div class="ed-note">这里写的是<b>附加</b>到系统提示词末尾的自定义指令，优先级最高：和前面的人设、世界观、节奏要求冲突时，AI 以这里为准（但输出 JSON 格式和工具调用规则仍须遵守，不然画面渲染不出来）。'+
    '适合写整体风格、禁忌、节奏、特殊玩法，比如「每回合台词不超过三句」「多写日常少写告白」「所有人说话都带方言」。留空就是默认提示词。'+
    '想改人设、世界观请去对应页签，那些是喂给提示词的内容；这里改的是指挥 AI 的方式本身。</div>'+
    field('自定义系统指令（附加到提示词末尾，最高优先）',textArea('promptExtra',work.promptExtra,12),'上限 20000 字；保存并刷新后生效，随设定包一起导出导入')+
    '<div class="ed-row"><span id="edPromptCount"></span><button class="dbtn warn" id="edPromptReset">↩ 清空（恢复默认提示词）</button></div>';
  var ta=box.querySelector('[data-f="promptExtra"]'),cnt=el('edPromptCount');
  function sync(){cnt.textContent='当前 '+ta.value.length+' / 20000 字'+(ta.value.trim()?'':'（空 = 默认提示词）')}
  sync();
  ta.addEventListener('input',function(){work.promptExtra=ta.value.slice(0,20000);sync();setDirty(true)});
  el('edPromptReset').onclick=function(){
    if(!ta.value||!confirm('清空自定义系统指令，恢复默认提示词？点保存并刷新后生效。'))return;
    ta.value='';work.promptExtra='';sync();setDirty(true);
  };
}
function renderIO(){
  var box=el('edIO');if(!box)return;
  box.innerHTML=
    '<div class="ed-note">整份编辑数据（角色+世界+开局+结局+系统提示词附加指令）可以导出成一个 JSON 文件，就是你的 galgame 设定包，发给别人导入就能玩你的版本。导入会覆盖当前编辑数据并刷新生效。</div>'+
    '<div class="ed-row"><button class="dbtn" id="edExport">⬇ 导出设定包 JSON</button>'+
    '<label class="dbtn ed-file">⬆ 导入设定包<input type="file" id="edImport" accept=".json,application/json" hidden></label></div>'+
    '<div class="ed-note">恢复默认会清掉本机保存的编辑数据，回到原版《栖云物语》设定（存档本身不受影响，但旧存档里的角色名会变回默认）。</div>'+
    '<div class="ed-row"><button class="dbtn warn" id="edReset">↩ 一键恢复默认设定</button>'+
    '<button class="dbtn" id="edRestore">🕘 找回上一次的设定</button></div>'+
    '<div class="ed-note"><b>发布前检查</b><br>'+(healthCheck().map(esc).join('<br>')||'没有发现问题')+'</div>';
  el('edRestore').onclick=function(){
    var b=null;try{b=localStorage.getItem(BAK_KEY)}catch(e){}
    if(!b){showErr('还没有可找回的备份');return}
    if(!confirm('用上一次的设定替换当前设定？页面会刷新。'))return;
    try{backup();localStorage.setItem(LS_KEY,b)}catch(e){showErr('找回失败：写不进本地存储');return}
    reload();
  };
  el('edExport').onclick=function(){
    var norm=normalizeData(work);
    if(norm.error){showErr('导出前先修好：'+norm.error);return}
    CUS.exportPack().then(function(custom){
    var blob=new Blob([JSON.stringify(Object.assign({custom:custom},norm.data))],{type:'application/json'});
    var a=document.createElement('a');
    a.href=URL.createObjectURL(blob);a.download='栖云物语-设定包.json';
    document.body.appendChild(a);a.click();a.remove();
    setTimeout(function(){URL.revokeObjectURL(a.href)},15000);
    }).catch(function(){showErr('导出失败：读不出自定义素材')});
  };
  el('edImport').onchange=function(ev){
    var f=ev.target.files&&ev.target.files[0];if(!f)return;
    ev.target.value='';
    if(f.size>157286400){showErr('导入失败：设定包超过 150MB');return}
    var r=new FileReader();
    r.onload=function(){
      var raw;
      try{raw=JSON.parse(String(r.result||''))}catch(e){showErr('导入失败：文件不是合法的 JSON');return}
      if(!confirm('导入设定包并覆盖当前设定？同名素材和标题也会被替换。'))return;
      CUS.importPack(raw.custom).then(function(){
        addCustomPrefixes();
        var norm=normalizeData(raw);
        if(norm.error){showErr('导入失败：'+norm.error);return}
        backup();
        localStorage.setItem(LS_KEY,JSON.stringify(norm.data));
        try{localStorage.setItem(PROMPT_KEY,norm.data.promptExtra||'')}catch(e){}
        reload();
      }).catch(function(){showErr('导入失败：素材写不进浏览器存储')});
    };
    r.readAsText(f);
  };
  el('edReset').onclick=function(){
    if(!confirm('恢复默认设定？本机保存的编辑数据会被清掉，页面刷新后回到原版。'))return;
    backup();
    try{localStorage.removeItem(LS_KEY);localStorage.removeItem(PROMPT_KEY)}catch(e){}
    reload();
  };
}
function showErr(msg){
  var e=el('edErr');if(!e)return;
  e.textContent=msg;e.style.display=msg?'':'none';
  if(msg)e.scrollIntoView({block:'center'});
}
function renderAll(){
  renderCharList();renderCharForm();renderWorld();renderOpenings();renderEndings();renderAssets();renderPrompt();renderIO();
  document.querySelectorAll('.ed-tab').forEach(function(b){
    b.classList.toggle('on',b.dataset.tab===tab);
  });
  ['chars','world','openings','endings','assets','prompt','io'].forEach(function(t){
    var s=el('edSec-'+t);if(s)s.style.display=(t===tab)?'':'none';
  });
  var s=el('edStatus');if(s)s.textContent=dirty?'有未保存的修改':(ED.active?'当前已应用编辑器设定（刷新后仍生效）':'当前使用默认设定');
  syncHistBtns();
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
    [['chars','👥 角色'],['world','🌍 世界设定'],['openings','🎲 随机开局'],['endings','🏁 结局'],['assets','🎨 素材与标题'],['prompt','🧠 系统提示词'],['io','📦 导入导出']]
      .map(function(t){return '<button class="ed-tab" data-tab="'+t[0]+'">'+t[1]+'</button>'}).join('')+
    '</div>'+
    '<section id="edSec-chars"><div id="edCharList" class="ed-charlist"></div><div id="edCharForm"></div></section>'+
    '<section id="edSec-world"><div id="edWorld"></div></section>'+
    '<section id="edSec-openings"><div id="edOpenings"></div></section>'+
    '<section id="edSec-endings"><div id="edEndings"></div></section>'+
    '<section id="edSec-assets"><div id="edAssets"></div></section>'+
    '<section id="edSec-prompt"><div id="edPrompt"></div></section>'+
    '<section id="edSec-io"><div id="edIO"></div></section>'+
    '<div class="ed-savebar"><span id="edStatus"></span><button class="dbtn" id="edUndo">↶ 撤销</button><button class="dbtn" id="edRedo">↷ 重做</button><button class="dbtn" id="edDiscard">放弃修改</button><button class="dbtn ed-save" id="edSave">💾 保存并刷新生效</button></div>';
  root.querySelectorAll('.ed-tab').forEach(function(b){
    b.onclick=function(){tab=b.dataset.tab;renderAll()};
  });
  el('edSave').onclick=save;
  el('edUndo').onclick=function(){travel(-1)};
  el('edRedo').onclick=function(){travel(1)};
  el('edDiscard').onclick=function(){
    if(!dirty||!confirm('放弃所有未保存的修改？'))return;
    work=null;showErr('');ED.open();
  };
  document.addEventListener('keydown',function(e){
    var scr=el('editor');
    if(!work||!scr||!scr.classList.contains('on')||!(e.ctrlKey||e.metaKey))return;
    var k=e.key.toLowerCase(),typing=/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName);
    if(k==='s'){e.preventDefault();save()}
    else if(!typing&&(k==='z'||k==='y')){e.preventDefault();travel(k==='y'||e.shiftKey?1:-1)}
  });
  window.addEventListener('beforeunload',function(e){if(dirty){e.preventDefault();e.returnValue=''}});
}
ED.open=function(){
  buildUI();
  if(!work){work=ED.data?clone(ED.data):defaultData();selIdx=0;dirty=false;clearTimeout(htimer);htimer=null;hist=[JSON.stringify(work)];hpos=0}
  renderAll();
  var B=window.QYW_AI;
  if(B&&B.openScr)B.openScr('editor');
  else{var s=el('editor');if(s)s.classList.add('on')}
};
var btn=el('bEditor');
if(btn)btn.onclick=function(e){e.stopPropagation();ED.open()};
})();
