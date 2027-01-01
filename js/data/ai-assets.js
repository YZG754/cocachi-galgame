/* ---- 栖云物语 · AI 可用素材目录（由真实文件生成，勿手写新名字）----
   背景 21 个（assets/bg 17 + assets/cg 4）、立绘 223 个文件、
   BGM 19 首。AI 只能调用这里列出的名字；调用不存在的名字时
   工具分发器会回退到 keep。prompt 生成器与分发器共用同一份表。 */
var AI_BG=[
 {n:'01_classroom_day',d:'白天教室：临溪高级中学二年四班，窗外梧桐，粉笔灰在阳光里飘。日常上课/同桌剧情。'},
 {n:'02_classroom_sunset',d:'黄昏教室：落日余晖，适合放学后、黄昏谈心。'},
 {n:'03_school_corridor',d:'学校走廊：课间、偶遇、追逐。'},
 {n:'04_school_rooftop',d:'学校天台：风大、视野开阔，适合告白、秘密谈话、吹风。'},
 {n:'05_gymnasium',d:'体育馆：篮球、运动、试训。'},
 {n:'06_school_library',d:'图书馆：安静、自习、找书、留字条。'},
 {n:'07_school_gate_sakura',d:'樱花校门：樱花道，开学、放学、等人，临溪高级中学的标志场景。'},
 {n:'08_infirmary',d:'校医室：生病、受伤、保健室剧情。'},
 {n:'09_club_room',d:'社团活动室：戏剧社排练与社团活动。'},
 {n:'10_school_night',d:'夜晚校园：晚自习后、夜晚、秘密行动。'},
 {n:'ct_bakery',d:'面包房/小镇店铺：买面包、打工、小镇日常。'},
 {n:'ct_beach',d:'海边：看海、约定、日出，情感高潮场景。'},
 {n:'ct_bedroom',d:'卧室：夜里、睡前、私信、做梦。'},
 {n:'ct_cafe',d:'咖啡馆：约会、聊天、女仆咖啡厅。'},
 {n:'ct_park',d:'公园：散步、长椅谈心。'},
 {n:'ct_station',d:'车站/站台：送别、等车、出发。'},
 {n:'ct_street',d:'小镇街道：周末小镇、逛街、放学路上。'},
 {n:'cg_gate',d:'CG·校门：开学第一天的校门 CG，正式插画。'},
 {n:'cg_storm',d:'CG·暴风雨：台风夜/暴雨 CG，紧张、守护的氛围。'},
 {n:'cg_sunrise',d:'CG·日出：海边日出 CG，情感高潮、约定兑现时用。'},
 {n:'cg_umbrella',d:'CG·雨伞：一把伞两个人，雨天共伞 CG，温柔、靠近的氛围。'}
];
var AI_BG_NAMES=AI_BG.map(function(b){return b.n});
/* 立绘：按角色分组。文件名格式 spr_<角色>_<服装>_<表情>.webp
   服装：sch 校服 / cas 便服（男：米色卫衣；女：水手服）/ rst 运动服（黑色卫衣）；jul 朱丽叶戏服 / mad 男娘；后缀 x = 性转版。
   表情：nrm 平常 / hap 开心 / shy 害羞 / sur 惊讶 / ann 生气 / irr 不耐烦 / dis 嫌弃 / cry 哭。 */
var AI_SPRITES={
 llc:{name:'陆临川',note:'同桌立绘。男版短黑碎发、米色卫衣旧画；女版：紫发长发，便服 cas 是淡紫卫衣；校服 sch、便服 cas（男：米色卫衣旧画；女：淡紫卫衣）、运动服 rst（黑色卫衣重制版）各 8 种表情；变身女版读 spr_llcg_*，男女版校服另有中性四表情 cnf 疑惑/thk 思考/daz 茫然/cur 好奇；朱丽叶戏服 spr_llcb_jul_nrm/hap/shy/sur/cry；男娘 spr_llcb_mad_nrm/hap/ann/shy/sur/cry。',
   files:['spr_llcb_sch_nrm','spr_llcb_sch_hap','spr_llcb_sch_shy','spr_llcb_sch_sur','spr_llcb_sch_ann','spr_llcb_sch_irr','spr_llcb_sch_dis','spr_llcb_sch_cry','spr_llcb_sch_cnf','spr_llcb_sch_thk','spr_llcb_sch_daz','spr_llcb_sch_cur','spr_llcb_rst_nrm','spr_llcb_rst_hap','spr_llcb_rst_shy','spr_llcb_rst_sur','spr_llcb_rst_ann','spr_llcb_rst_irr','spr_llcb_rst_dis','spr_llcb_rst_cry','spr_llcb_cas_nrm','spr_llcb_cas_hap','spr_llcb_cas_shy','spr_llcb_cas_sur','spr_llcb_cas_ann','spr_llcb_cas_irr','spr_llcb_cas_dis','spr_llcb_cas_cry','spr_llcg_sch_nrm','spr_llcg_sch_hap','spr_llcg_sch_shy','spr_llcg_sch_sur','spr_llcg_sch_ann','spr_llcg_sch_irr','spr_llcg_sch_dis','spr_llcg_sch_cry','spr_llcg_sch_cnf','spr_llcg_sch_thk','spr_llcg_sch_daz','spr_llcg_sch_cur','spr_llcg_rst_nrm','spr_llcg_rst_hap','spr_llcg_rst_shy','spr_llcg_rst_sur','spr_llcg_rst_ann','spr_llcg_rst_irr','spr_llcg_rst_dis','spr_llcg_rst_cry','spr_llcg_cas_nrm','spr_llcg_cas_hap','spr_llcg_cas_shy','spr_llcg_cas_sur','spr_llcg_cas_ann','spr_llcg_cas_irr','spr_llcg_cas_dis','spr_llcg_cas_cry','spr_llcb_jul_nrm','spr_llcb_jul_hap','spr_llcb_jul_shy','spr_llcb_jul_sur','spr_llcb_jul_cry','spr_llcb_mad_nrm','spr_llcb_mad_hap','spr_llcb_mad_ann','spr_llcb_mad_shy','spr_llcb_mad_sur','spr_llcb_mad_cry']},
 player:{name:'主角',note:'玩家本人（转学生）。男版：短黑碎发，浓眉，不戴眼镜，米色卫衣（兜帽边有小花刺绣、棕色抽绳带坠子，单肩包背带）；女版：银白长卷发双马尾、猫耳（尖耳、内侧白毛、黑蝴蝶结）、颈上铃铛项圈，水手服（白色上衣、深色水手领、红色大蝴蝶结）。只有便服 cas 一种服装，男女版各 8 个表情。',files:['spr_player_cas_nrm','spr_player_cas_hap','spr_player_cas_shy','spr_player_cas_sur','spr_player_cas_ann','spr_player_cas_irr','spr_player_cas_dis','spr_player_cas_cry','spr_playerx_cas_nrm','spr_playerx_cas_hap','spr_playerx_cas_shy','spr_playerx_cas_sur','spr_playerx_cas_ann','spr_playerx_cas_irr','spr_playerx_cas_dis','spr_playerx_cas_cry']},
 swq:{name:'苏晚晴',note:'班长。栗色碎长发（一侧编发扎紫色蝴蝶结发带），细框眼镜，笑起来眼睛弯弯，身高较高。校服 12 个表情：nrm 平常 / hap 开心 / shy 害羞 / sur 惊讶 / ann 生气 / irr 不耐烦 / dis 嫌弃 / cry 哭，另有中性四表情 cnf 疑惑/thk 思考/daz 茫然/cur 好奇。性转版校服 12 个表情全有（男生，身高183，栗色碎发偏紫、一侧小缕编发扎深蓝蝴蝶结，戴细框眼镜），含中性四表情 cnf 疑惑/thk 思考/daz 茫然/cur 好奇；男女版校服都有中性四表情。女版另有便服 cas 一套 12 个表情（浅紫露肩衬衫拉下双肩、细吊带内搭、深紫格纹领带与短裙、爱心腰带扣，含中性四件套 cnf/thk/daz/cur；放学后、周末、校外约会穿便服，男版没有便服）。',files:['spr_swq_sch_nrm','spr_swq_sch_hap','spr_swq_sch_shy','spr_swq_sch_sur','spr_swq_sch_ann','spr_swq_sch_irr','spr_swq_sch_dis','spr_swq_sch_cry','spr_swq_sch_cnf','spr_swq_sch_thk','spr_swq_sch_daz','spr_swq_sch_cur','spr_swq_cas_nrm','spr_swq_cas_hap','spr_swq_cas_shy','spr_swq_cas_sur','spr_swq_cas_ann','spr_swq_cas_irr','spr_swq_cas_dis','spr_swq_cas_cry','spr_swq_cas_cnf','spr_swq_cas_thk','spr_swq_cas_daz','spr_swq_cas_cur','spr_swqx_sch_nrm','spr_swqx_sch_hap','spr_swqx_sch_shy','spr_swqx_sch_sur','spr_swqx_sch_ann','spr_swqx_sch_irr','spr_swqx_sch_dis','spr_swqx_sch_cry','spr_swqx_sch_cnf','spr_swqx_sch_thk','spr_swqx_sch_daz','spr_swqx_sch_cur']},
 lxy:{name:'洛星野',note:'戏剧社导演。卷棕发，红贝雷帽，红斗篷（金色纽扣）。校服 12 个表情全有（含中性四件套 cnf 困惑/cur 好奇/daz 发呆/thk 思考）：nrm 平常 / hap 开心 / shy 害羞 / sur 惊讶 / ann 生气（导演发火时）/ irr 不耐烦 / dis 嫌弃 / cry 哭。性转版 12 个表情全有（含中性四件套 cnf 困惑/cur 好奇/daz 发呆/thk 思考；女生，卷棕长发，红贝雷帽，红斗篷，紫色蝴蝶结领结）。',files:['spr_lxy_sch_nrm','spr_lxy_sch_hap','spr_lxy_sch_shy','spr_lxy_sch_sur','spr_lxy_sch_ann','spr_lxy_sch_irr','spr_lxy_sch_dis','spr_lxy_sch_cry','spr_lxy_sch_cnf','spr_lxy_sch_thk','spr_lxy_sch_daz','spr_lxy_sch_cur','spr_lxyx_sch_nrm','spr_lxyx_sch_hap','spr_lxyx_sch_shy','spr_lxyx_sch_sur','spr_lxyx_sch_ann','spr_lxyx_sch_irr','spr_lxyx_sch_dis','spr_lxyx_sch_cry','spr_lxyx_sch_cnf','spr_lxyx_sch_thk','spr_lxyx_sch_daz','spr_lxyx_sch_cur']},
 xqy:{name:'许清晏',note:'编程高手，懂一点 AI。校服，表情：nrm 平常 / hap 开心 / shy 害羞 / sur 惊讶 / ann 生气 / irr 烦躁 / dis 嫌弃 / cry 哭，男女版校服另有中性四表情 cnf 疑惑/thk 思考/daz 茫然/cur 好奇。男版另有便服一套 12 个表情（黑紫连帽外套、白 T 恤印大像素兔、抱白兔玩偶，含中性四表情 cnf/thk/daz/cur）。性转版校服 12 个表情全有，另有便服一套 12 个表情（含中性四表情 cnf/thk/daz/cur）（校服版是深紫大缎带蝴蝶结、紫白条纹运动外套；便服版是大型花朵蕾丝发饰、紫白荷叶边洛丽塔风私服）。外貌：灰紫色头发（后发到后颈、碎刘海分束、发尾外翘），紫罗兰色半睁眼，不戴眼镜，白兔发夹加紫色发卡（性转版不戴），脖子挂黑紫耳机（耳罩紫色小兔子图案），细银链紫水晶吊坠。',files:['spr_xqy_sch_nrm','spr_xqy_sch_hap','spr_xqy_sch_shy','spr_xqy_sch_sur','spr_xqy_sch_ann','spr_xqy_sch_irr','spr_xqy_sch_dis','spr_xqy_sch_cry','spr_xqy_sch_cnf','spr_xqy_sch_thk','spr_xqy_sch_daz','spr_xqy_sch_cur','spr_xqy_cas_nrm','spr_xqy_cas_hap','spr_xqy_cas_shy','spr_xqy_cas_sur','spr_xqy_cas_ann','spr_xqy_cas_irr','spr_xqy_cas_dis','spr_xqy_cas_cry','spr_xqy_cas_cnf','spr_xqy_cas_thk','spr_xqy_cas_daz','spr_xqy_cas_cur','spr_xqyx_sch_nrm','spr_xqyx_sch_hap','spr_xqyx_sch_shy','spr_xqyx_sch_sur','spr_xqyx_sch_ann','spr_xqyx_sch_irr','spr_xqyx_sch_dis','spr_xqyx_sch_cry','spr_xqyx_sch_cnf','spr_xqyx_sch_thk','spr_xqyx_sch_daz','spr_xqyx_sch_cur','spr_xqyx_cas_nrm','spr_xqyx_cas_hap','spr_xqyx_cas_shy','spr_xqyx_cas_sur','spr_xqyx_cas_ann','spr_xqyx_cas_irr','spr_xqyx_cas_dis','spr_xqyx_cas_cry','spr_xqyx_cas_cnf','spr_xqyx_cas_thk','spr_xqyx_cas_daz','spr_xqyx_cas_cur']},
 sqs:{name:'沈清霜',note:'二年四班学生、团支书。银白长卷发双马尾，黑色大蝴蝶结缎带（右侧带银色十字饰件），左侧黑色 X 发夹，发饰垂紫色宝石挂坠；异色瞳，左眼绿色、右眼蓝紫色；脸型娇小，身高 162；紫色校服连衣裙（紫白条纹上身、层叠荷叶边裙摆、胸前深紫色大蝴蝶结、白色小花饰件）。表情：nrm 平常 / hap 开心 / shy 害羞 / sur 惊讶 / ann 生气 / irr 不耐烦 / dis 嫌弃 / cry 哭。无性转版。',files:['spr_sqs_sch_nrm','spr_sqs_sch_hap','spr_sqs_sch_shy','spr_sqs_sch_sur','spr_sqs_sch_ann','spr_sqs_sch_irr','spr_sqs_sch_dis','spr_sqs_sch_cry']},
 sxw:{name:'苏晓雾',note:'二年四班学生，女，身高155。清冷温柔、话不多，像清晨云雾，熟了会轻轻开玩笑；说话轻声慢语，口头禅“晨光正好。”。少女形体，皮肤粉白肉色；浅蓝色长发披肩（明显浅蓝、不是白发），右边刘海齐刘海、左边斜刘海，耳朵后面两侧各一束头发在耳下方扎束辫自然垂落；棱形瞳孔，主体蓝色；头上左上方深红色梅花发夹，发夹下垂黄色流苏；浅蓝色为主、黄与梅红装饰的新中式长裙，深蓝色鞋子。表情：nrm 平常 / hap 开心 / shy 害羞 / sur 惊讶 / ann 生气 / irr 不耐烦 / dis 嫌弃 / cry 哭。不可攻略、无好感度，无性转版。',files:['spr_sxw_sch_nrm','spr_sxw_sch_hap','spr_sxw_sch_shy','spr_sxw_sch_sur','spr_sxw_sch_ann','spr_sxw_sch_irr','spr_sxw_sch_dis','spr_sxw_sch_cry']},
 wsy:{name:'温书言',note:'二年四班学生。温和老实、规矩认真，慢热内向，怕麻烦别人，好学生气质。黑色中长发，微卷，侧分碎刘海，发量蓬松；黑框方形眼镜（粗框）；脸型偏圆润显小，五官清秀，眼神温和；紫色连帽羽绒马甲罩在紫白运动校服外套外面，胸口一枚圆形校徽。性转版 8 个表情全有（女生，黑色长直发扎成高马尾、发根带一点卷、只一根黑皮筋、无其余任何装饰；粗黑框方形眼镜；同样紫色连帽羽绒马甲罩紫白运动校服外套、胸口圆形校徽；性格语气和男版完全一致）。',files:['spr_wsy_sch_nrm','spr_wsy_sch_hap','spr_wsy_sch_shy','spr_wsy_sch_sur','spr_wsy_sch_ann','spr_wsy_sch_irr','spr_wsy_sch_dis','spr_wsy_sch_cry','spr_wsyg_sch_nrm','spr_wsyg_sch_hap','spr_wsyg_sch_shy','spr_wsyg_sch_sur','spr_wsyg_sch_ann','spr_wsyg_sch_irr','spr_wsyg_sch_dis','spr_wsyg_sch_cry']}
};
/* BGM：19 首。感情/适用场景按文件名归纳。 */
var AI_BGM=[
 {n:'Upbeat1',d:'明快日常一：轻快、上学路上、日常。'},
 {n:'Upbeat2',d:'明快日常二：轻快、课间、热闹。'},
 {n:'Upbeat3',d:'活力：有干劲、运动、出发。'},
 {n:'Upbeat4',d:'热闹：庆典、校园祭、人多。'},
 {n:'Healing1',d:'静谧治愈：安静、夜晚、独处、温柔。'},
 {n:'Healing2',d:'温柔治愈：标题曲、回忆、暖心。'},
 {n:'TechMysterious1',d:'科技神秘：未来科技、神秘事件、电子悬念。'},
 {n:'Cozy1',d:'温暖：家里、家常、安心、放学后的小店。'},
 {n:'Happy1',d:'甜蜜：开心、告白成功、好结局。'},
 {n:'Melancholy1',d:'雨与惆怅：下雨、失落、想念。'},
 {n:'Melancholy2',d:'遗憾：错过、分别、坏结局。'},
 {n:'Funny1',d:'搞笑：喜剧、变身、出糗、轻松。'},
 {n:'Playful1',d:'俏皮：玩笑、捉弄、活泼。'},
 {n:'Dark1',d:'阴沉压迫：暗流涌动、威胁逼近、气氛凝重。'},
 {n:'Dark2',d:'阴沉压迫：恐怖梦魇、心理压迫、步步紧逼。'},
 {n:'Tense1',d:'紧张对峙：正面冲突、剑拔弩张。'},
 {n:'Tense2',d:'紧张对峙：对峙升级、层层递进。'},
 {n:'Mysterious1',d:'神秘：氛围悬疑、诡异、暗中调查。'},
 {n:'Mysterious2',d:'神秘：悬疑侦探、暗中调查。'}
];
var AI_BGM_NAMES=AI_BGM.map(function(b){return b.n});
/* 展示CG：鉴赏阁每个版本（原版/性转版）页签底部的展示图，按立绘前缀挂（llcb/llcg/swq/lxy/lxyx/xqy/xqyx/sqs/sxw/wsy/wsyg）；没有就不显示 */
var AI_SHOWCASE={
llcb:['assets/showcase/llcb_1.jpg'],
llcg:['assets/showcase/llcg_1.jpg'],
swq:['assets/showcase/swq_1.jpg'],
lxy:['assets/showcase/lxy_1.jpg'],
lxyx:['assets/showcase/lxyx_1.jpg'],
xqy:['assets/showcase/xqy_1.jpg'],
xqyx:['assets/showcase/xqyx_1.jpg'],
sqs:['assets/showcase/sqs_1.jpg'],
sxw:['assets/showcase/sxw_1.jpg'],
wsy:['assets/showcase/wsy_1.jpg'],
wsyg:['assets/showcase/wsyg_1.jpg']
};
