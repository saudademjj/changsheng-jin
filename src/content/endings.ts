import {
  CompanionId,
  EndingDefinition,
  GameState,
  SceneDefinition,
} from '../engine/types';
import { formatCalendarDate, getAgeYears, toChineseYearNumber } from '../engine/time';
import { isSuZhiweiAlive } from './companions';
import {
  hasDeepBond,
  isDaoPartner,
  isFoundationRealm,
  isGoldenCoreRealm,
  isNascentSoulRealm,
  isQiRealm,
  knowsXieBrother,
} from '../engine/systems';
import { getCultivationMethodDef, getMethodStage } from '../engine/cultivation';

const EARLY_ENDING_IDS = new Set([
  'ending_lifespan',
  'ending_blood_demon',
  'ending_fallen_path',
  'ending_silenced',
  'ending_qingzhou_hearth',
  'ending_merchant_lord',
]);

function isCangMingSealed(state: GameState): boolean {
  return Boolean(state.flags.cangming_sealed || state.flags.act4_cangming_sealed);
}

function isXieHostile(state: GameState): boolean {
  const c = state.companions.xie_wujiu;
  return c.met && (c.stance === 'estranged' || c.stance === 'rival');
}

function isBonded(state: GameState, id: CompanionId): boolean {
  if (id === 'cang_ming' && isCangMingSealed(state)) return false;
  return hasDeepBond(state, id);
}

function isFriendly(state: GameState, id: CompanionId): boolean {
  if (id === 'cang_ming' && isCangMingSealed(state)) return false;
  const c = state.companions[id];
  return c.met && c.stance !== 'estranged' && c.stance !== 'rival' && c.affection >= 30;
}

function formatNames(names: string[]): string {
  return names.join('、');
}

function robeOf(state: GameState): string {
  if (state.profile.gender === 'female') return '素衣';
  if (state.profile.gender === 'male') return '青衫';
  return '青衣';
}

function isShenLeftSect(state: GameState): boolean {
  return Boolean(
    state.flags.shen_left_sect ||
      state.flags.shen_freed_from_sect ||
      state.flags.shen_saved_from_sect
  );
}

function journeySpanZai(state: GameState): string {
  const years = Math.max(10, getAgeYears(state.ageMonths) - 16);
  if (years < 70) return '数十载';
  if (years < 160) return '百余载';
  if (years < 280) return '两百余载';
  return '数百载';
}

function daoHeartClosingLine(
  s: GameState,
  context:
    | 'sky_broken'
    | 'sky_broken_solo'
    | 'mortal_era'
    | 'gilded'
    | 'demonic'
    | 'hidden'
    | 'ascended'
): string {
  const dh = s.flags.dao_heart;
  const span = journeySpanZai(s);
  if (dh === 'seek_truth') {
    if (context === 'ascended') return '十六岁那句“我偏要看个明白”，终究化作你亲身推门见星海的一步。';
    if (context === 'mortal_era') return '十六岁那句“我偏要看个明白”，落在今日，化作九州山河重归清润。';
    if (context === 'demonic') return '当年只想把三千年星途看个明白，既已洞悉，不如由你亲掌九州主位。';
    if (context === 'hidden') return '当年那句“我偏要看个明白”既已有解，往后山高水长，便自在游历人间。';
    if (context === 'gilded') return '看清了三千载灵潮盛衰之理，你干脆把九州与星海一并写进了商盟通契。';
    if (context === 'sky_broken_solo') return `求了${span}真相，你亲手将第一封完好归书寄回九州长空。`;
    return '十六岁那句“我偏要看个明白”，今日终迎来漫天星辉的回音。';
  }
  if (dh === 'seek_longevity') {
    if (context === 'mortal_era') return '当年立誓愿与山河同寿，今日山河灵潮复涌，人间万物同享悠长岁月。';
    if (context === 'ascended') return `历经${span}慢修问道，你终究越过古天门，去向更辽阔的沧溟星海。`;
    return `当年立誓与山河星海同寿，走过${span}春秋，这份悠然长生终归握在掌心。`;
  }
  if (dh === 'seek_fortune') {
    if (context === 'gilded') return '昔年想掌财结缘、快意人间，这一局连两界星港都写进了你的商路。';
    if (context === 'mortal_era') return '灵潮复涌，人间茶市药坊车水马龙，比枯坐闭关更添十分烟火惬意。';
    if (context === 'ascended') return '兜转九州半生，最终仍是背着行囊去了最遥远的新市井。';
    return `昔年想着快意人间，走过${span}岁月，清风明月与山河烟火皆未辜负。`;
  }
  if (dh === 'protect_one') {
    if (context === 'demonic') return '早年只想替人间留一盏灯，如今九州在手，灯火虽盛，却多了几分孤寒。';
    if (context === 'ascended') return '远赴星海之前，你回望山脚下那片灯火，暗暗记下归程坐标。';
    return `当年立誓“人间总该留一盏灯”，${span}风霜过后，山脚下的万家灯火愈发明亮。`;
  }
  return '';
}

/** 谢无咎兄长的下落：从东海去了星海，天门重开后重逢或终于收到音信 */
function xieBrotherLine(
  s: GameState,
  context:
    | 'sky_broken'
    | 'sky_broken_solo'
    | 'mortal_era'
    | 'gilded'
    | 'demonic'
    | 'hidden'
    | 'ascended'
): string {
  const hasPendant = s.truthClues.includes('clue_tianji_portal');
  switch (context) {
    case 'sky_broken':
      return hasPendant
        ? '头一艘靠岸的星槎上走下一位两鬓微霜的远客，正是谢家失踪多年的兄长。他从怀里摸出半枚青玉，同弟弟手里那半枚焦裂的残佩拼成了一块。'
        : '头一艘靠岸的星槎上走下一位两鬓微霜的远客，正是谢家失踪多年的兄长。兄弟俩对望半晌，算珠落了一地，谁也没去捡。';
    case 'gilded':
      return hasPendant
        ? '开埠第一年，他兄长便随商槎回了乡。兄弟俩在账房对坐一夜，把两半青玉佩拼在一处，供回了祠堂。'
        : '开埠第一年，他兄长便随商槎回了乡。兄弟俩在账房对坐一夜，把一坛老酒从月升喝到天明。';
    case 'sky_broken_solo':
      return '你后来寄回的信里还夹着旁人写的一页，开头只有四个字：“铺子还在？”那是他兄长的笔迹。';
    case 'mortal_era':
      return '灵潮回稳之后，天门落下的家书不再烧成灰烬，头一封送到他手里的，落款正是他兄长。';
    case 'ascended':
      return '后来他从一片没烧尽的残笺上认出半个“谢”字，笔锋与他兄长一般无二，才知道你已在彼岸替他寻到了人。';
    case 'hidden':
      return isDaoPartner(s, 'xie_wujiu')
        ? '天门开过之后，他兄长报平安的信也辗转送到了山里。他念给你听，念到一半停住，只说风大，迷了眼。'
        : '天门开过之后，他收到了兄长报平安的信，抄了一份夹在茶里寄给你看。';
    default:
      return '他兄长的归期，也一并压在了你那道星门关防之后。';
  }
}

/** 苍溟成了道侣之后的归宿：塑了真身与仍在断玉里，各有各的写法 */
function cangMingPartnerLine(
  s: GameState,
  context:
    | 'sky_broken'
    | 'sky_broken_solo'
    | 'mortal_era'
    | 'gilded'
    | 'demonic'
    | 'hidden'
    | 'ascended'
): string {
  const reborn = s.tags.includes('cangming_reborn');
  switch (context) {
    case 'sky_broken':
      return reborn
        ? '重塑真身的苍溟迎着破云归来的三千年前老友大笑三声，先结结实实挨肩锤了一拳，旋即一把将你拉到身前：“都看清楚了，这是本座的道侣。”那夜十坛烈酒见了底，他醉得剑都握不稳，却始终没松开你的手。'
        : '归航星辉照落之际，焦黑断玉里三千年前的老友回音终至。苍溟畅快大笑，青辉绕着星桥走了一遭，又落回你掌心：“见过便好。本座如今的归处，在这儿。”';
    case 'sky_broken_solo':
      return reborn
        ? '重塑真身的苍溟收到你寄回的沧溟星图，看了一夜，也骂了一夜。天没亮，他便提剑登上头一批星舟。有人问他去星海做什么，他头也没回：“我道侣在那头。”'
        : '归航星辉照落之际，焦黑断玉里三千年前的老友回音终至。苍溟畅快大笑，青辉绕着星路走了一遭，又落回你掌心：“旧友见过了。余下的路，本座陪你走。”';
    case 'mortal_era':
      return reborn
        ? '见九州灵潮重涌、山河复青，苍溟嘴上嫌竹舍窄小，却在檐下钉了副剑架，把他的剑和你的剑并排挂上。他说三千年都等得，寻老友喝酒的事不急，等你哪日想出门了，再一道坐星舟去。'
        : '见九州灵潮重涌、山河复青，断玉在你枕边亮了一整夜。苍溟说三千年都等得，寻老友喝酒的事不急，先陪你把这人间四季看够。';
    case 'gilded':
      return reborn
        ? '苍溟嫌星港吵闹，却在总楼顶层占了一间屋。每逢商槎远航，他便提剑护送一程，回来时总往你案头搁一样星海彼岸的小玩意。问他怎么又回来了，他哼一声：“你在这儿，我还能去哪儿。”'
        : '焦黑断玉仍贴身收在你袖中。两界往来的剑修都想求见那位古剑尊，他一概不理，只在夜深人静时陪你说话，一说便是半宿。';
    case 'demonic':
      return reborn
        ? '苍溟把古剑插在玄渊殿前的石阶上，剑脊低鸣不止。“我应过与你并肩，可没应过陪你守着一扇门称王。”他盯着你看了很久，声音低了下去，“剑留给你。哪天坐腻了那把椅子，拿它来星海寻我。”此后那柄剑一直立在殿前，你日日经过，始终没有拔。'
        : '断玉里的青光亮了一整夜。“本座等了三千年，不是为了看你守着一扇门称王。”苍溟的声音哑得厉害。此后断玉一直压在你枕下，再没有亮过，也始终没有凉透。';
    case 'hidden':
      return reborn
        ? '重塑真身的苍溟嘴上笑你胸无大志，人却先一步占了南岭最好的那间竹屋。夜里对饮，醉了便比剑，比到天明也没分出输赢。'
        : '焦黑断玉挂在南岭竹屋的窗边。苍溟嫌山中日子太静，却夜夜陪你说话到灯尽。有一回你问他悔不悔，他沉默半晌，只让你把灯芯再挑亮些。';
    default:
      return reborn
        ? '重塑真身的苍溟送你到星门前，替你把剑上最后一点尘拂净。“三千年前我在这儿送过一回人，发过誓，再不送第二回。”他咬着牙笑了一声，“你先走。等灵潮一转，本座头一个登门。”'
        : '焦黑断玉随你一同穿过古天门星雾。抵达沧溟星海那一瞬，玉中的苍溟长笑出声，笑罢却静了许久，才低低说了一句：“这一回，总算没有被留在后头。”';
  }
}

function buildCompanionAftermath(
  s: GameState,
  context:
    | 'sky_broken'
    | 'sky_broken_solo'
    | 'mortal_era'
    | 'gilded'
    | 'demonic'
    | 'hidden'
    | 'ascended',
  options?: { skipJadeCangMingNote?: boolean }
): string | null {
  const notes: string[] = [];

  if (s.companions.shen_qingshuang.met) {
    const alreadyLeftSect = isShenLeftSect(s);
    if (
      s.companions.shen_qingshuang.stance === 'estranged' ||
      s.companions.shen_qingshuang.stance === 'rival'
    ) {
      notes.push(
        alreadyLeftSect
          ? '沈清霜未曾放下旧年分歧，独自仗剑远游北境名山，再未与你并肩同行。'
          : '沈清霜守在青云剑坪潜心悟剑，旧年裂痕难弥，彼此自此各走仙途。'
      );
    } else if (context === 'sky_broken' && isBonded(s, 'shen_qingshuang')) {
      notes.push(
        isDaoPartner(s, 'shen_qingshuang')
          ? '沈清霜与你并肩立于星桥之下，迎回青云剑宗三千年前远航的前辈祖师。师门三千年牵挂一朝得偿，她收剑回鞘，回身握住你的手：“往后这柄剑，只陪你看山看海。”'
          : alreadyLeftSect
          ? '沈清霜与你并肩立于星桥之下，迎回青云剑宗三千年前远航的前辈祖师，她剑匣里那半张飞升碑拓片终于画上圆满句点。'
          : '沈清霜执霜剑立于你身侧，亲眼迎回青云历代飞升先贤，师门三千年牵挂一朝得偿。'
      );
    } else if (context === 'sky_broken_solo' && isBonded(s, 'shen_qingshuang')) {
      notes.push(
        isDaoPartner(s, 'shen_qingshuang')
          ? `沈清霜把你寄回的星海来信读了许多遍，叠好收进剑匣。她在${
              alreadyLeftSect ? '松崖' : '青云山巅'
            }立下“问星剑阁”，却只当了三日阁主，便提剑登上了去往星海的头一批星舟。`
          : '沈清霜读罢你寄回九州的完好星海来信，眉梢染霜化笑，于青云山巅立下“问星剑阁”，静待后辈与她一同踏上星途重逢。'
      );
    } else if (context === 'mortal_era') {
      if (isDaoPartner(s, 'shen_qingshuang')) {
        notes.push(
          '新灵潮漫过青岚山川，沈清霜解下昔日沉重剑匣，执手与你漫游九州名山、看四时花开。清冷剑心终得人间烟火相伴。'
        );
      } else if (
        s.companions.shen_qingshuang.bondType === 'sworn' ||
        isBonded(s, 'shen_qingshuang')
      ) {
        notes.push(
          alreadyLeftSect
            ? '灵潮回涌后，沈清霜在松崖开坛传剑，每逢秋桂盛放便提一壶梅子酒来访，与你对坐论剑半日。'
            : '灵潮回涌后，沈清霜重兴青云剑道，每逢秋桂盛放便提一壶梅子酒来访，与你对坐论剑半日。'
        );
      } else {
        notes.push(
          alreadyLeftSect
            ? '灵潮复涌后，沈清霜创立松崖剑庐，广收九州寒门俊才。'
            : '灵潮复涌后，沈清霜执掌青云剑宗，广收九州寒门俊才，剑风清正。'
        );
      }
    } else if (context === 'demonic') {
      notes.push(
        isDaoPartner(s, 'shen_qingshuang')
          ? `沈清霜望着你铁腕独掌的九州山河，把当年结契的霜梅剑坠留在玄渊阶前，独自回了${
              alreadyLeftSect ? '松崖' : '青云剑坪'
            }。她没有回头，也没有再来取。`
          : '沈清霜望着你铁腕独掌的九州山河，轻叹一声归隐青云剑坪，不争亦不附。'
      );
    } else if (context === 'gilded' && isDaoPartner(s, 'shen_qingshuang')) {
      notes.push(
        '沈清霜在星港灯塔下辟了一间剑庐，教往来商船的护航剑修辨风认阵。旁人只道她剑锋清冷，唯有你知道，她每晚收剑后总要绕去总楼，催你早些熄灯。'
      );
    } else if (context === 'hidden' && isDaoPartner(s, 'shen_qingshuang')) {
      notes.push(
        '沈清霜辞了旧日剑坛，与你同隐南岭。清晨她在溪边练剑，你在檐下温茶。偶有年轻剑客误闯山门，总被她用一根枯枝客客气气地送下山去。'
      );
    } else if (context === 'ascended' && isFriendly(s, 'shen_qingshuang')) {
      notes.push(
        isDaoPartner(s, 'shen_qingshuang')
          ? '沈清霜送你到星门前，把那枚霜梅剑坠重新系紧在你腰间，只说了两个字：“等我。”此后她闭关叩问化神，门前霜梅开了又谢，人人都知道她在等下一回星潮。'
          : '沈清霜仰望你踏入云海星门的背影，珍藏起你穿过天风飘落的半页星灰残笺，立誓他日化神亦赴沧溟星海寻你再论剑锋。'
      );
    } else if (context === 'hidden' && isFriendly(s, 'shen_qingshuang')) {
      notes.push(
        '沈清霜在南岭客栈墙头瞥见一道熟悉的青云剑痕，会心一笑，留下半壶寒梅酒便飘然御剑而去。'
      );
    } else if (
      isFriendly(s, 'shen_qingshuang') &&
      context !== 'ascended' &&
      context !== 'hidden'
    ) {
      notes.push(
        alreadyLeftSect
          ? '沈清霜广邀九州剑修共研星海剑诀，令“问剑星河、护佑人间”的新风传遍山门。'
          : '沈清霜重振青云剑宗，立下“问剑星河、护佑人间”的新祖训，四方英才云集。'
      );
    }
  }

  if (s.companions.xie_wujiu.met) {
    const notesBeforeXie = notes.length;
    const xiePartner = isDaoPartner(s, 'xie_wujiu');
    if (isXieHostile(s)) {
      notes.push('谢无咎合上玄铁扇彻底断了往来，独自在南疆商道另辟门庭。');
    } else if (context === 'demonic') {
      notes.push(
        xiePartner
          ? '谢无咎合扇离了中州，临行把红烛下合契的那枚玄铁算珠留在你案头，一句话也没说。此后他人在南疆，再未回来。'
          : '谢无咎合扇离了中州，临行将旧账封入铁匣，只在南疆冷眼旁观你执掌山河。'
      );
    } else if (context === 'gilded' && (xiePartner || isFriendly(s, 'xie_wujiu'))) {
      notes.push(
        xiePartner
          ? '谢无咎出任两界通商星港总账房，总账头一页并排写着你和他的名字。旁人问起这桩买卖谁占了便宜，他摇扇只笑：“一家人的账，分什么你我。”'
          : '谢无咎出任两界通商星港总账房，逢人便笑谈当年同你以一纸公契连起九州与沧溟星海的豪举。'
      );
    } else if (context === 'sky_broken' && isBonded(s, 'xie_wujiu')) {
      notes.push(
        xiePartner
          ? '双向星阵贯通那日，谢无咎摇扇大笑，当场把百宝斋的招牌挂到了星海驿口，回头便牵住你的衣袖，说头一趟出港的星槎不载货，只载你我两个人。'
          : '双向星阵贯通那日，谢无咎摇扇大笑，当场把百宝斋的招牌挂到了星海驿口，说往后两界家书与灵材转运的头一份分红全算你的。'
      );
    } else if (context === 'sky_broken_solo' && isBonded(s, 'xie_wujiu')) {
      notes.push(
        xiePartner
          ? '收到你自星海寄回的完好书信那夜，谢无咎把信看了许多遍，天没亮便去船坞催工。旁人劝他缓些，他说缓不得，家里人在对岸等着。'
          : '收到你自星海寄回的完好书信后，谢无咎拍案大笑，立刻调动百宝商盟筹资修建归航星港，信誓旦旦要早日把商船开到沧溟星海去见你。'
      );
    } else if (context === 'hidden' && xiePartner) {
      notes.push(
        '谢无咎把偌大商号交给掌柜，只背了一只小算盘随你隐入南岭。你说不问世事，他便只算柴米茶钱，算来算去，总要多算出一壶酒。'
      );
    } else if (context === 'mortal_era') {
      if (xiePartner) {
        notes.push(
          '灵潮回涌、百业兴旺，谢无咎笑着将繁杂商号交予掌柜打理，把大半光阴留在了你的青州竹舍里。每逢秋雨，他总温一壶老酒拨弄那枚玄铁算珠，笑说这一世最赚的买卖，便是陪你游遍新世山河。'
        );
      } else if (
        s.companions.xie_wujiu.bondType === 'sworn' ||
        isBonded(s, 'xie_wujiu')
      ) {
        notes.push(
          '新灵潮滋润九州后，谢无咎将百宝公契推向七十二城与凡俗市井，每年春茶新焙总亲驾灵舟来你竹舍蹭两碗桂花酒。'
        );
      } else {
        notes.push(
          '新灵潮滋润九州后，谢无咎以百宝公契平抑丹药茶盐市价，成了仙凡两界交口称赞的大仁商。'
        );
      }
    } else if (context === 'ascended' && isFriendly(s, 'xie_wujiu')) {
      notes.push(
        xiePartner
          ? '谢无咎把你托天风寄回的星灰残笺一片片裱进百宝总阁，从此不许旁人碰那面墙。他把商盟盈余尽数押进远航星舟，逢人问起几时能回本，只笑：“见着人，就回本了。”'
          : '谢无咎把你托天风寄回的星灰残笺细心裱进百宝总阁，笑道只要灵潮一复，他定攒足星港家底去沧溟找你对账。'
      );
    } else if (context === 'hidden' && isFriendly(s, 'xie_wujiu')) {
      notes.push(
        '谢无咎合上各地分号递来的寻人回帖，摇扇笑道“这手自在抽身的账算得漂亮”，此后每逢佳节总托商队往南岭捎去上好春茶。'
      );
    } else if (
      isFriendly(s, 'xie_wujiu') &&
      context !== 'gilded' &&
      context !== 'ascended' &&
      context !== 'hidden'
    ) {
      notes.push(
        s.flags.act4_chamber_collapsed
          ? '谢无咎重整九州商路，把当年与你共立的仁商公契刻碑立在青岚街口。'
          : '谢无咎重整九州商路，把平价药粮一路送进七十二城的寻常街巷。'
      );
    }
    if (notes.length > notesBeforeXie && !isXieHostile(s) && knowsXieBrother(s)) {
      notes[notes.length - 1] += xieBrotherLine(s, context);
    }
  }

  if (s.companions.su_zhiwei.met) {
    const suAlive = isSuZhiweiAlive(s);
    const suImmortal = Boolean(s.flags.su_zhiwei_immortal_dao);
    const suDistant =
      s.companions.su_zhiwei.stance === 'estranged' ||
      s.companions.su_zhiwei.stance === 'rival' ||
      (Boolean(s.flags.left_qingzhou_coldly) &&
        s.companions.su_zhiwei.affection < 10);
    const suPartner = isDaoPartner(s, 'su_zhiwei') && !suDistant;
    const ayunKeeper =
      getAgeYears(s.ageMonths) >= 130 ? '阿芸一脉传人' : '阿芸';

    if (suDistant) {
      notes.push(
        suAlive
          ? '青州城外药庐灯火如旧。苏知微偶闻九州风云，只淡淡合上医卷，昔年疏远之后再未问过你的行踪。'
          : `青州老杏树下药庐仍由${ayunKeeper}续燃灯火，昔年那段淡淡旧缘已随岁华沉入青州尘烟。`
      );
    } else if (suImmortal && suAlive) {
      if (context === 'sky_broken') {
        notes.push(
          suPartner
            ? '凭医道长生陪你走过数百载春秋的苏知微挽着你的手并肩踏入星桥银辉。她袖间带着青州新采的桂花与《青囊医典》，笑称要替沧溟星海的诸位前辈也把把脉、沏壶故乡热茶。'
            : '青囊证道的苏知微带着《青囊医典》随众修共迎归人，替久别故土三千载的前辈们调理星途劳顿，一时传为两界佳话。'
        );
      } else if (context === 'mortal_era') {
        notes.push(
          suPartner
            ? '新灵潮涌遍九州，苏知微与你并肩坐在青州杏林新筑的药庐前，容颜温润如昔。她将《青囊医典》传遍四方医馆，轻声笑道：“山河长青，灯火常暖，你我还有数百年好光阴可以慢慢看花。”'
            : '青囊证道的苏知微将《青囊医典》与新灵潮养息之法传遍九州，使无数寻常百姓亦得延年益寿、百病消弭。'
        );
      } else if (context === 'gilded') {
        notes.push(
          suPartner
            ? '苏知微在两界星港畔建起“杏林仁医堂”，凭医道长生之术救治往来星海的商旅修士。医堂后院留着一间静室，案上永远温着两只茶杯，其中一只是你的。'
            : '苏知微在两界星港畔建起“杏林仁医堂”，凭医道长生之术救治往来星海的商旅修士，声望冠绝两界。'
        );
      } else if (context === 'hidden') {
        notes.push(
          suPartner
            ? '青囊证道的苏知微背着药篓随你隐游九州山水，数百年间在南岭煮茶、去沧州看海，自在逍遥、岁岁相伴。'
            : '青囊证道的苏知微仍守青州杏林，偶有收到你自南岭捎来的奇草标本，总笑着回寄两包新焙秋桂茶。'
        );
      } else if (context === 'demonic') {
        notes.push(
          suPartner
            ? '青囊证道的苏知微没有劝你。她把那只结发的桂花锦囊轻轻放回你手里，独自回了青州，临行只留下一句：“哪天累了，药庐的门没闩。”'
            : '苏知微叹息你终究择了霸道独尊，仍凭医道长生守着青州杏林药火，默默护佑一方安宁。'
        );
      } else if (context === 'sky_broken_solo') {
        // 归航星路此时已经点亮，不必再盼它重通
        notes.push(
          suPartner
            ? '青囊证道的苏知微收到你寄回的星书，把药庐交给阿芸一脉，背起药篓登上头一批星舟。旁人问她去星海做什么，她笑道：“有个人受了伤总不肯说，我得去替他把把脉。”'
            : '青囊证道的苏知微在杏林窗前读罢你寄回的星书，托星舟捎去两包新焙秋桂茶，附笺只写了一句：“路既通了，得空便回来坐坐。”'
        );
      } else {
        notes.push(
          suPartner
            ? '青囊证道的苏知微送你到星门之前，替你理好衣襟，只说了一句“早些写信”。此后杏林窗前长留一盏暖灯，她信自己等得到双向星路重通的那一日。'
            : '青囊证道的苏知微望见你远渡星海的流光，于杏林窗前长留一盏暖灯，笃信他日双向星路重通必有重逢之期。'
        );
      }
    } else if (context === 'mortal_era') {
      if (suPartner && suAlive) {
        notes.push(
          '青州杏林新苗成荫，苏知微靠在竹椅上听你替阿芸念完《青囊医典》，嘴角含笑。灵潮温和滋养凡尘，灯火相伴，人间岁岁安康。'
        );
      } else if (suPartner && !suAlive) {
        notes.push(
          '青州杏林新苗成荫，阿芸一脉承续着《青囊医典》传遍九州；而你每逢桂花时节，总在故去道侣碑前温一盏清茶，静坐至日暮。'
        );
      } else {
        notes.push(
          suAlive
            ? '青州城外杏林新苗成荫，苏知微与阿芸抄录的《青囊医典》传遍九州，凡人寿元亦在新灵潮里得享温润滋养。'
            : `青州城外杏林新苗成荫，苏知微留下的《青囊医典》由${ayunKeeper}续抄传遍九州，凡尘药香绵延数百年不绝。`
        );
      }
    } else if (suAlive && context === 'demonic') {
      notes.push('青州药庐的灯还亮着。白发苏知微听说九州尽归你铁腕统御，轻叹一声，照旧替城外百姓煎药施诊。');
    } else if (!suAlive && context === 'demonic') {
      notes.push(
        `青州老杏树下，${ayunKeeper}扫净石碑落叶，安静守着祖师留下的药庐灯火。${
          suPartner ? '那只结发的桂花锦囊你仍贴身收着，却许多年没有再回去过。' : ''
        }`
      );
    } else if (suAlive && context === 'ascended') {
      notes.push('青州城外白发苏知微望见天际温柔星辉，在药炉旁沏了一盏桂花茶，祝你于星海彼岸一路顺风。');
    } else if (suAlive && context === 'hidden') {
      notes.push('青州城外，白发苏知微偶有收到南岭捎来的新焙春茶，在药炉旁笑出了声。');
    } else if (suAlive && suPartner && (context === 'sky_broken' || context === 'gilded')) {
      notes.push(
        '星路贯通那日，你第一时间御剑折返青州杏林。白发苏知微正守在药炉旁，听见柴扉轻响，笑着把早已温好的桂花茶递到你手心。'
      );
    } else if (!suAlive && suPartner && (context === 'sky_broken' || context === 'gilded')) {
      notes.push(
        '星路贯通那日，你独自回到青州老杏树下，替故去道侣拂去碑前落花。她留下的药庐与《青囊医典》正由阿芸一脉续燃三百年，山脚灯火万里长明。'
      );
    } else if (suAlive) {
      notes.push('青州城外白发苏知微听闻天门重迎归人、灵潮复苏，在药炉旁松了口气，往茶碗里多添了两勺桂花糖。');
    } else if (suPartner) {
      notes.push(
        context === 'hidden'
          ? `每逢秋桂盛放，你总回青州老杏树下住上几日，替故去道侣拂去碑前落花。${ayunKeeper}守着的药庐灯火，隔着窗纸一直亮到天明。`
          : `启程之前，你回过一趟青州老杏树下，在故去道侣碑前温了一盏桂花茶。药庐由${ayunKeeper}世代续燃灯火，每逢秋桂盛放，碑前落花总有人替你拂去。`
      );
    } else {
      notes.push(`青州杏林药庐由${ayunKeeper}世代续燃三百年灯火，每逢秋桂盛放，总有游人替那位温润凡医拂去碑前落花。`);
    }
  }

  if (s.companions.cang_ming.met) {
    const cmPartnerLine = isDaoPartner(s, 'cang_ming') ? cangMingPartnerLine(s, context) : null;
    if (isCangMingSealed(s)) {
      notes.push('那枚被你亲手深封的焦黑断玉彻底归寂，沉入荒泽深泥，再无一声剑鸣。');
    } else if (s.companions.cang_ming.stance === 'estranged') {
      notes.push('苍溟留下一声冷嗤彻底沉寂，再未回应过尘世风雨。');
    } else if (s.companions.cang_ming.stance === 'rival' && s.tags.includes('cangming_reborn')) {
      notes.push('重塑真身的苍溟冷冷望了古天门一眼，独自提剑北去，此生再未相见。');
    } else if (s.companions.cang_ming.stance === 'rival') {
      notes.push('焦黑断玉中只余一声冷哼，昔年古剑识再未通声半字。');
    } else if (cmPartnerLine) {
      // 唯有断玉一人同行时，他与老友重逢那段已写在终局正文里
      if (!options?.skipJadeCangMingNote) notes.push(cmPartnerLine);
    } else if (context === 'demonic' && s.tags.includes('cangming_reborn')) {
      notes.push('苍溟提剑立在云海边，偏头丢下一句“星海那么大，偏守着一亩三分地称王”，转身大笑着御剑远游。');
    } else if (context === 'demonic') {
      notes.push('断玉里的古剑识只哼出一句“格局小了”，自此沉寂。');
    } else if (context === 'sky_broken' && s.tags.includes('cangming_reborn')) {
      notes.push('重塑真身的苍溟迎着破云归来的三千年前老友大笑三声，见面先结结实实挨肩锤了一拳，旋即勾肩搭背拎起十坛烈酒痛饮至天明！');
    } else if (context === 'sky_broken_solo' && s.tags.includes('cangming_reborn')) {
      notes.push('重塑真身的苍溟收到你寄回的沧溟星图，大笑着磨剑备酒，扬言不日便随下一批星舟杀赴星海找你与旧友算账。');
    } else if (context === 'sky_broken' || context === 'sky_broken_solo') {
      if (!options?.skipJadeCangMingNote) {
        notes.push('归航星辉照落之际，焦黑断玉里三千年前的老友回音终至，苍溟畅快大笑一声化作清辉随星桥远赴彼岸重聚。');
      }
    } else if (context === 'mortal_era') {
      notes.push('见九州灵潮重涌、山河复青，苍溟欣慰大笑，说等过些年九州灵气养足，自己还能坐着安稳星舟慢慢去寻老友喝酒。');
    } else if (context === 'ascended' && s.tags.includes('cangming_reborn')) {
      notes.push('重塑真身的苍溟目送你独赴单向星门，高声喊道：“先替本座去星海占张酒桌，替我骂那群老家伙两句！”');
    } else if (context === 'ascended') {
      notes.push('焦黑断玉随你一同穿过古天门星雾，抵达沧溟星海那一瞬，玉中三千年老剑尊发出畅快至极的长笑。');
    } else if (context === 'hidden' && s.tags.includes('cangming_reborn')) {
      notes.push('重塑真身的苍溟笑你这手逍遥避世倒也痛快，闲来常溜到南岭茶摊蹭你的陈酿，一醉便是三日。');
    } else if (s.tags.includes('cangming_reborn')) {
      notes.push('苍溟拎着旧剑云游九州与星港之间，替年轻剑修指点剑道，逢人便夸你们并肩闯荡的几百年佳话。');
    } else if (isFriendly(s, 'cang_ming')) {
      notes.push('袖中焦黑断玉随你走过漫长春秋，三千年老剑尊偶在醉夜里毒舌指点两句剑理，倒也热闹不寂寞。');
    }
  }

  return notes.length > 0 ? `【故人归宿】${notes.join('')}` : null;
}

function buildMethodLegacySuffix(s: GameState): string {
  const def = getCultivationMethodDef(s);
  const flawlessCount = Object.values(s.breakthroughGrades ?? {}).filter(
    (g) => g === 'flawless'
  ).length;
  if (!def && flawlessCount === 0) return '';
  // 功法未到第三重，便不能写成毕生精研、开宗立派
  const mastered = getMethodStage(s) >= 3;
  if (def && flawlessCount > 0) {
    const countCn = toChineseYearNumber(flawlessCount);
    return mastered
      ? `后世传记尤记其终生精研《${def.name}》，平生${countCn}度无瑕渡劫，开创一脉典范。`
      : `后世传记尤记其平生${countCn}度无瑕渡劫；所修《${def.name}》虽未臻至境，亦由后人续研。`;
  }
  if (def) {
    return mastered
      ? `后世传记亦记其终生专修《${def.name}》，一脉法度流传百世。`
      : `后世传记亦记其以《${def.name}》入道，虽未臻至境，仍有后人循其旧路。`;
  }
  return `后世传记犹赞其${toChineseYearNumber(flawlessCount)}度无瑕渡劫，道基浑厚冠绝当代。`;
}

function buildNewEraCentennialChronicle(
  s: GameState,
  context:
    | 'sky_broken'
    | 'sky_broken_solo'
    | 'mortal_era'
    | 'gilded'
    | 'demonic'
    | 'hidden'
    | 'ascended'
): string {
  const hasDeed = s.relics.includes('spirit_vein_deed');
  const hasCharter = Boolean(s.flags.act4_chamber_collapsed);
  const useBaibaoNet =
    s.companions.xie_wujiu.met &&
    !isXieHostile(s) &&
    s.companions.xie_wujiu.affection >= 30;
  const legacySuffix = buildMethodLegacySuffix(s);

  if (context === 'sky_broken') {
    return `【新纪百年考】双向星桥贯通百年，三千年前远航沧溟星海的初代先贤与历代飞升前辈次第归访故土，带回浩瀚星海典籍与丰沛星晶，助九州迅速走出灵潮低谷。青云剑宗迎回祖师声威更盛，九州仙盟弃旧议兴拓荒，天机旧弊肃清，百宝商路直通两界，问星会四代心愿得偿，青州凡尘岁岁丰登。${legacySuffix}史官定评：长明三千年，天门终有归人，自此九州与星海共此长空。`;
  }
  if (context === 'sky_broken_solo') {
    return `【新纪百年考】先驱远航百年，你自沧溟星海寄回的第一封完好星书已成九州瑰宝。你点亮的归航星路上星槎往来不绝，远航前辈次第归乡；青云剑宗与问星会合造新一代星舟，百宝商盟沿途设下补给驿口，青州杏林灯火常明。${legacySuffix}史官定评：孤舟破雾寻得彼岸明灯，三千年无归音的孤寂终成往事。`;
  }
  if (context === 'mortal_era') {
    return `【新纪百年考】新灵潮觉醒百年，九州不再坐等三千年星海周期，山川草木与百草医理生生不息、自成循环，仙凡两界各得其乐。修士不必再为枯矿争锋，寻常凡人亦在温润灵息与《青囊医典》护持下少病延年。青云剑宗护持山河，百宝公契惠及市井，青州杏林书院遍及七十二重镇。${legacySuffix}史官定评：不弃仙途、不负凡尘，山河永润，万物长青。`;
  }
  if (context === 'gilded') {
    const guildName = useBaibaoNet ? '百宝总号领衔的九州商盟' : '七十二城商帮共推的总商盟';
    const economicNote =
      hasDeed && hasCharter
        ? '青州灵矿与九州通兑公契为两界通商星港筑牢根基，星晶、仙药与跨海家书日夜穿梭不绝。'
        : '两界通商星港日夜不息，九州特产与沧溟星海奇珍互通有无，灵潮亦随之渐复兴旺。';
    return `【新纪百年考】星港开埠百年，${economicNote}${guildName}执掌两界商约公允有序，青云剑宗护航星路，九州仙盟共订星海通律，天机旧垄断早已被新商序取代，青州凡尘市肆繁华不夜。${legacySuffix}史官定评：算盘亦可架星桥，商道公契终连万界灯火。`;
  }
  if (context === 'demonic') {
    const clearMind = s.mind >= 240;
    const ruleNote = clearMind
      ? '玄渊之主道心如铁、号令严明，统筹九州灵脉休养生息并把控古天门出入关防，虽威权甚重，百年间九州亦少见乱战。'
      : '玄渊之主以绝对威权独断九州灵脉与天门进出名额，四方宗门蛰伏观望，暗处已有年轻剑修立志重开自由星途。';
    return `【新纪百年考】玄渊纪年百载，${ruleNote}青云剑宗守山静修，九州仙盟奉诏行事，百宝商路谨守分寸，青州凡尘在严律下安居耕织。${legacySuffix}史官定评：铁腕独尊可定一时乾坤，然星海辽阔，终难久锁天下英豪之心。`;
  }
  if (context === 'hidden') {
    return `【新纪百年考】天门星潮平息百年，九州自然灵潮步入缓慢回升之期，诸宗重修星图静候来日。青云剑宗与百宝公盟安稳治世，问星会薪火相传，青州杏林灯火不灭。${legacySuffix}史官定评：不恋九霄权柄，不争万界虚名，唯那名携数百年道果游戏人间的红尘散仙，得享世间最清净自在的长生。`;
  }
  return `【新纪百年考】远行百年，九州仍传颂那位推开古天门孤身步入沧溟星海的化神前辈。偶尔在清朗秋夜，天际仍会飘落几片带着温柔墨韵的星灰残笺——九州诸宗渐渐读懂，那是彼岸故人穿越罡风寄回的一声平安。${legacySuffix}史官定评：纵为单程远行客，星海浩瀚处亦有故人长灯，待灵潮再盛之日，九州终将赴约重逢。`;
}

export const ENDINGS: Record<string, EndingDefinition> = {
  // ==================== 早期六结局 ====================
  ending_lifespan: {
    id: 'ending_lifespan',
    title: '枯骨问天',
    subtitle: '结局 · 寿尽坐化',
    tier: '陨落',
    poem: '百载浮生如梦过，空山鹤唳旧灯残。长明未照尘间骨，一抔黄土掩孤襟。',
    epilogue: (s) => {
      const age = getAgeYears(s.ageMonths);
      const originMemory = s.tags.includes('origin_orphan')
        ? '十六岁青岚南市檐下的旧雨与丹香'
        : s.tags.includes('origin_scout')
        ? '十六岁北境界碑下的风沙与同袍铁牌'
        : s.tags.includes('origin_fallen_clan')
        ? '十六岁老祠堂里的春雨与赤铜家印'
        : '十六岁翠微崖上的晨雾与半卷引气诀';
      const realmPhrase =
        s.realm === 'mortal'
          ? '连引气那道凡仙之隔都未曾跨过'
          : isQiRealm(s.realm)
          ? '止步炼气，没能叩开筑基天堑'
          : isFoundationRealm(s.realm)
          ? '修成筑基，仍差半步没能凝出金丹'
          : isGoldenCoreRealm(s.realm)
          ? `贵为金丹真人，到底熬不过${toChineseYearNumber(s.lifespanYears)}载寿限，没能碎丹成婴`
          : `空负${toChineseYearNumber(s.lifespanYears)}载元婴法身，仍没赶在寿尽之前踏破化神关口`;
      const friends = (['shen_qingshuang', 'xie_wujiu', 'su_zhiwei', 'cang_ming'] as CompanionId[])
        .filter((id) => {
          if (!isFriendly(s, id)) return false;
          if (id === 'su_zhiwei') return isSuZhiweiAlive(s);
          if (id === 'cang_ming') return s.tags.includes('cangming_reborn');
          return true;
        })
        .map((id) =>
          id === 'shen_qingshuang'
            ? '沈清霜'
            : id === 'xie_wujiu'
            ? '谢无咎'
            : id === 'su_zhiwei'
            ? '苏知微'
            : '苍溟'
        );
      const jadeCangMingLeft =
        s.companions.cang_ming.met &&
        !s.tags.includes('cangming_reborn') &&
        !isCangMingSealed(s) &&
        isFriendly(s, 'cang_ming');
      const lines = [
        `${formatCalendarDate(s.year, s.seasonIndex)}，${s.profile.name}年届${toChineseYearNumber(age)}岁。${realmPhrase}。`,
        `最后那个静夜，凉风掠过庭阶。你靠在青石榻上合上眼，想起${originMemory}，近得仿佛就在昨日。长生之道漫长悠远，需徐徐图之，亦须把握破境良机。`,
      ];
      if (friends.length > 0 && jadeCangMingLeft) {
        lines.push(`尘烟散后，昔日并肩过的${formatNames(friends)}只在故地替你多斟了一盏清酒。案头那枚焦黑断玉也自此沉寂无声。`);
      } else if (friends.length > 0) {
        lines.push(`尘烟散后，昔日并肩过的${formatNames(friends)}只在故地替你多斟了一盏清酒。`);
      } else if (jadeCangMingLeft) {
        lines.push('尘烟散后，案头那枚焦黑断玉轻轻一震，自此沉寂无声。');
      }
      lines.push('若有来世，你或许会在洞府早早打牢道基，走得更远。');
      return lines;
    },
  },

  ending_blood_demon: {
    id: 'ending_blood_demon',
    title: '残烬反噬',
    subtitle: '结局 · 急功伤基',
    tier: '陨落',
    poem: '贪借捷径叩蓬莱，反惹焦灰锁灵台。莫道速成无代价，半生道果作烟埃。',
    epilogue: (s) => {
      if (s.act === 'act4' || isGoldenCoreRealm(s.realm)) {
        return [
          '绝巅雷台之上，赤紫天雷引爆了经脉中积郁多年的残烬暗伤。燥烈药力反冲识海，心境防线碎裂，神智与金丹终究没能撑过雷火洗礼。',
          `${formatCalendarDate(s.year, s.seasonIndex)}，金丹修士${s.profile.name}破境失守，陨落绝巅。仙途终须步步稳修，急功近利终成大患。`,
        ];
      }
      if (s.act === 'act3' || isFoundationRealm(s.realm)) {
        return [
          '青州秘窟之中，当年贪服残烬速成丹埋下的燥烈暗伤骤然爆发，失控灵流倒冲气海，令两百载道基功亏一篑。',
          `${formatCalendarDate(s.year, s.seasonIndex)}，筑基真人${s.profile.name}结丹走火入魔，遗憾坐化于青州静室。`,
        ];
      }
      return [
        '劣质残烬速成丹入腹那夜，燥烈异韵轰开气海，未经炼化的高天焦灰灼伤经脉，狂躁杂念淹没了灵台清明。',
        `${formatCalendarDate(s.year, s.seasonIndex)}，青岚静室灵火失控，炼气修士${s.profile.name}走火入魔而终。若有来世，切莫轻信暗市速成捷径。`,
      ];
    },
  },

  ending_fallen_path: {
    id: 'ending_fallen_path',
    title: '道途折戟',
    subtitle: '结局 · 破境身陨',
    tier: '陨落',
    poem: '强叩仙关霜满剑，气海倾颓意难平。他年若有重来日，先养寒锋再听风。',
    epilogue: (s) => {
      if (
        s.act === 'act4' ||
        s.act === 'act5' ||
        isGoldenCoreRealm(s.realm) ||
        isNascentSoulRealm(s.realm)
      ) {
        return [
          '九霄紫雷斩落时，最验数百年沉淀是否扎实。无丹无阵强行迎雷，紫金劫火劈碎护体灵光，尚未成形的道果连同经脉一并溃散。',
          `${formatCalendarDate(s.year, s.seasonIndex)}，${toChineseYearNumber(getAgeYears(s.ageMonths))}岁的${s.profile.name}折戟绝巅青石台。孤剑指向长空，只差几分火候。`,
        ];
      }
      if (s.act === 'act3' || isFoundationRealm(s.realm)) {
        return [
          '灵液凝丹，最忌底气未足。无丹无阵强催真元坍缩，狂暴灵流在静室倒冲经脉，两百载道基顷刻倾颓。',
          `${formatCalendarDate(s.year, s.seasonIndex)}，${toChineseYearNumber(getAgeYears(s.ageMonths))}岁的${s.profile.name}坐化于石窟孤灯下，终归败给了急切。`,
        ];
      }
      return [
        '破境天堑从不怜悯仓促叩关之人。无丹无阵、底蕴尚浅之下硬冲关口，灵流反噬经脉，气海轰然崩裂。',
        `${formatCalendarDate(s.year, s.seasonIndex)}，${toChineseYearNumber(getAgeYears(s.ageMonths))}岁的${s.profile.name}静坐于青岚孤灯之下，气息渐绝。这一世，差了半寸火候。`,
      ];
    },
  },

  ending_silenced: {
    id: 'ending_silenced',
    title: '怀璧遇险',
    subtitle: '结局 · 轻敌遭伏',
    tier: '陨落',
    poem: '孤纸何堪叩虎前，无锋空作掌中烟。长生路上多风浪，先淬寒芒再问天。',
    epilogue: (s) => {
      const killer = String(s.flags.silencing_killer ?? '高阶执事');
      return [
        `${formatCalendarDate(s.year, s.seasonIndex)}，${s.profile.name}年届${toChineseYearNumber(getAgeYears(s.ageMonths))}岁。身怀脏账实据，然既无暗网死手牵制，亦乏越阶抗衡之锋，孤身直叩${killer}之门。`,
        '暗处逐利之徒见财起意、狗急跳墙，高境出手毫不留情。一掌压落，密账成灰；次日城中依旧车马喧阗，无人知晓昨夜曾有一名年轻修士孤勇撞破黑幕。',
        '若有来世，须先于暗处留妥牵制死手，或于洞府潜修淬炼越阶锋芒，再推强敌之扉。',
      ];
    },
  },

  ending_qingzhou_hearth: {
    id: 'ending_qingzhou_hearth',
    title: '青州烟火',
    subtitle: '红尘结局 · 停步杏林',
    tier: '红尘',
    poem: '漫天仙门三千载，不如杏林一盏灯。莫问长生何处去，人间白首亦成真。',
    epilogue: (s) => [
      `${formatCalendarDate(s.year, s.seasonIndex)}，青州细雨微温。${s.profile.name}解下多年佩剑，收拢一身锋芒，留在了城外飘着当归与桂花香的小院里。`,
      '远离商海纷争，不问九霄星途。往后岁月，你替苏知微劈柴煎药、誊抄《青囊医典》，看杏花开了又落，时光温柔地染白了两人的鬓角。',
      isFoundationRealm(s.realm)
        ? '多年后，青州老人仍记得城外那对极恩爱的医馆伴侣。谁也不知，院里那位爱在冬夜温酒的人，曾手握两百余载筑基大道。'
        : '多年后，青州老人仍记得城外那对极恩爱的医馆伴侣。谁也不知，院里那位爱在冬夜温酒的人，曾距筑基仙门只差半步。',
    ],
  },

  ending_merchant_lord: {
    id: 'ending_merchant_lord',
    title: '灵石通神',
    subtitle: '商道结局 · 青岚巨贾',
    tier: '商道',
    poem: '世人空逐云间鹤，唯我袖藏万里金。算尽灵潮兴替事，一城灯火系吾心。',
    epilogue: (s) => [
      `手握${toChineseYearNumber(s.spiritStones)}枚灵石与纵横青岚的商脉，你看清了漫漫长途的清苦。何必苦苦闭关数百年？不如把实实在在的人间繁华攥在掌心。`,
      `${formatCalendarDate(s.year, s.seasonIndex)}，${s.profile.name}盘下青岚城三座核心灵阁，与百宝斋互为犄角。此后余生，宗门买丹礼敬三分，散修求宝络绎不绝。你止步炼气，却活得比寻常长老还要快活自在。`,
      '暮年之时，青岚商号根深叶茂，你在满城灯火与茶香里安然终老。',
    ],
  },

  // ==================== 卷五 / 卷六七大明亮浪漫终局 ====================
  ending_sever_sky_bonded: {
    id: 'ending_sever_sky_bonded',
    title: '双星通长明',
    subtitle: '真结局 · 星桥迎归',
    tier: '真结局',
    poem: '三千星灰寄家书，并剑燃灯照归途。长明自此通沧溟，云海风清有归人。',
    epilogue: (s) => {
      const displayName = (id: CompanionId) => {
        const base =
          id === 'shen_qingshuang'
            ? '沈清霜'
            : id === 'xie_wujiu'
            ? '谢无咎'
            : id === 'su_zhiwei'
            ? '苏知微'
            : '苍溟';
        return isDaoPartner(s, id) ? `道侣${base}` : base;
      };
      const allBonded = (
        ['shen_qingshuang', 'xie_wujiu', 'su_zhiwei', 'cang_ming'] as CompanionId[]
      ).filter((id) => {
        if (id === 'su_zhiwei' && !s.flags.su_zhiwei_immortal_dao) return false;
        return isBonded(s, id);
      });
      // 道侣排在最后，免得「道侣某某、某某」读成有两位道侣
      allBonded.sort((a, b) => Number(isDaoPartner(s, a)) - Number(isDaoPartner(s, b)));
      const partnerText =
        allBonded.length > 0 ? formatNames(allBonded.map(displayName)) : '生死同道';
      const physicalBonded = allBonded
        .filter((id) => id !== 'cang_ming' || s.tags.includes('cangming_reborn'))
        .map(displayName);
      const jadeBondedOnly =
        physicalBonded.length === 0 &&
        allBonded.includes('cang_ming') &&
        !s.tags.includes('cangming_reborn');
      const span = journeySpanZai(s);
      const clueLine =
        s.truthClues.length >= 9
          ? `${span}慢修问道，你集齐${toChineseYearNumber(s.truthClues.length)}卷九州与星海实证，终于拼全三千年前初代先贤的归航星图。`
          : `${span}慢修问道，你凭手中实证与古阵星标点亮了沉睡三千载的归航古阵。`;
      const dhLine = daoHeartClosingLine(s, 'sky_broken');
      const thirdPara = jadeBondedOnly
        ? `银白星桥稳稳架过域外罡风。你摊开掌心，焦黑断玉化作一缕清越青虹迎向破云而来的三千年前老友剑光，笑声震动云海。盛典过后，${
            isDaoPartner(s, 'cang_ming')
              ? '那缕青虹绕过几位老友，又落回你掌心。你辞去盟主虚名，揣着这枚温热的断玉走下天柱峰，准备稍作整顿，便带他去看遍浩瀚沧溟星海。'
              : '你辞去盟主虚名，独步走下天柱峰，准备稍作整顿便启程游历浩瀚沧溟星海。'
          }${dhLine}`
        : `银白星桥稳稳架过域外罡风，万丈白玉古天门发出清越钟鸣！数道跨越三千年光阴的剑虹自浩瀚沧溟星海破云归来——「长明三千年，天门终有归人」！盛典过后，你辞去盟主虚名，与${
            physicalBonded.length > 0 ? formatNames(physicalBonded) : partnerText
          }并肩立于星桥入口，既可随时归来青州喝茶，亦可携手共游无垠星海。${dhLine}`;
      const lines = [
        `${formatCalendarDate(s.year, s.seasonIndex)}，化神修士${s.profile.name}年届${toChineseYearNumber(getAgeYears(s.ageMonths))}岁，与${partnerText}合力催动九州九座接引古阵及天门星枢，化作一道贯通九霄的璀璨星桥。`,
        `${clueLine}曾经穿越罡风燃成灰白余烬的星海家书，自此化作完好无损的玉简往来不绝；三千年前远航的前辈带回星海灵晶，九州山川灵潮随之焕然复苏。`,
        thirdPara,
      ];
      const comp = buildCompanionAftermath(s, 'sky_broken', {
        skipJadeCangMingNote: jadeBondedOnly,
      });
      if (comp) lines.push(comp);
      lines.push(buildNewEraCentennialChronicle(s, 'sky_broken'));
      return lines;
    },
  },

  ending_sever_sky_solo: {
    id: 'ending_sever_sky_solo',
    title: '孤舟渡沧溟',
    subtitle: '真结局 · 星海先驱',
    tier: '真结局',
    poem: '孤舟独渡九重烟，一纸星书寄旧山。莫道沧溟万里远，归航明灯已先燃。',
    epilogue: (s) => {
      const clueLine =
        s.truthClues.length >= 9
          ? `从青岚微末历经${journeySpanZai(s)}慢修走到此处，你亲手稽考${toChineseYearNumber(s.truthClues.length)}卷秘闻实证，洞明了沧溟星海的浩瀚真容。`
          : `从青岚微末历经${journeySpanZai(s)}慢修走到此处，你一步步揭开了三千年天门无归音的浪漫谜底。`;
      const dhLine = daoHeartClosingLine(s, 'sky_broken_solo');
      const lines = [
        `九霄云海绽开璀璨星芒那日，正是${formatCalendarDate(s.year, s.seasonIndex)}。${toChineseYearNumber(getAgeYears(s.ageMonths))}岁的化神修士${s.profile.name}孤身驾剑冲入古天门，凭数百年淬炼的无瑕道果硬渡域外罡风，亲手将第一封包裹在星枢玉匣中、完好无损的归书与星海坐标投回九州！`,
        `${clueLine}${dhLine}那一封字迹清晰的星海来信落入天柱峰时，九州群修沸腾欢呼，三千年来的疑惧一扫而空。`,
        '百年后，九州各大山门皆在观星台刻下你的名姓与坐标。归航星路夜夜通明，一批批年轻剑修循着你点亮的星标驾舟出海，头一桩心愿，便是去沧溟星海寻这位先驱把酒言欢。',
      ];
      const comp = buildCompanionAftermath(s, 'sky_broken_solo');
      if (comp) lines.push(comp);
      lines.push(buildNewEraCentennialChronicle(s, 'sky_broken_solo'));
      return lines;
    },
  },

  ending_mortal_new_era: {
    id: 'ending_mortal_new_era',
    title: '灵潮归人间',
    subtitle: '真结局 · 山河永润',
    tier: '真结局',
    poem: '何须焚尽九霄路，自有春风润大千。仙凡同享长明月，岁岁杏花照麦田。',
    epilogue: (s) => {
      const span = journeySpanZai(s);
      const clueLine =
        s.truthClues.length >= 9
          ? `${span}慢修所集的${toChineseYearNumber(s.truthClues.length)}卷秘闻与古碑真义，终化作泽被九州的春风。`
          : `${span}慢修所悟的天地生息之理，终化作泽被九州的春风。`;
      const dhLine = daoHeartClosingLine(s, 'mortal_era');
      const suImmortal = Boolean(s.flags.su_zhiwei_immortal_dao);
      const suAlivePartner = isDaoPartner(s, 'su_zhiwei') && isSuZhiweiAlive(s);
      const suDeceasedPartner = isDaoPartner(s, 'su_zhiwei') && !suAlivePartner;
      const suDistant =
        s.companions.su_zhiwei.stance === 'estranged' ||
        s.companions.su_zhiwei.stance === 'rival' ||
        (Boolean(s.flags.left_qingzhou_coldly) && s.companions.su_zhiwei.affection < 10);
      const hasMedicalCodex = Boolean(
        s.companions.su_zhiwei.met &&
          !suDistant &&
          (s.flags.act3_hearth_done ||
            s.relics.includes('mortal_hearth_talisman') ||
            s.truthClues.includes('clue_mortal_blindspot'))
      );
      const transitionLine = hasMedicalCodex
        ? '合《青囊医典》草木养息之法与九州九座古脉阵图，大地沉睡的灵脉自发苏醒循环，再不必苦等三千年低谷；修士问道安然有序，寻常凡人亦受温和灵气滋养而少病长寿。'
        : '借槐阴古碑生息古阵引动九州地脉循环，干涸多年的灵矿与山泉纷纷重涌清气，仙门与凡尘从此共生共荣、各安其乐。';
      const closingPara =
        suAlivePartner && !suImmortal
          ? `你婉拒远赴星海的邀约，敛去满身惊世威压回到青州城外，推开那扇飘着桂花香的竹篱。药炉的火没灭，老杏树下坐着满头银丝的苏知微。听见你的脚步声，她慢慢抬起头，看清你眼中褪尽锋芒后的温柔笑意，忽然红了眼眶：“这回……你可算能陪我一起慢慢老了。”你在杏林旁筑起三间竹舍，晨看炊烟，暮煎药茶。${dhLine}`
          : suAlivePartner && suImmortal
          ? `你婉拒远赴星海的邀约，与青囊证道的苏知微携手回到青州城外，推开那扇飘着桂花香的竹篱。她笑着将一盏温茶递到你手心，轻声叹道：“山河复青、岁岁相伴，这回……你可算能陪我一起慢慢老了。”两人在杏林旁筑起新舍，看春杏秋桂绵延数百载。${dhLine}`
          : suDeceasedPartner
          ? `你婉拒远赴星海的邀约，回到青州城外老杏树下，替故去道侣拂去青石碑上的落花，将那枚贴身珍藏了数百年的桂花结发锦囊轻轻放在碑前。你在杏林旁筑起三间竹舍，陪着阿芸一脉守住这炉温暖人间的药火。${dhLine}`
          : `你婉拒远赴星海的邀约，在青州杏林旁筑起三间竹舍，晨观农人耕麦，暮看年轻剑修御风掠过云霞。${dhLine}山河永润，仙凡共生，这便是你给九州留下的最好答案。`;
      const lines = [
        `一道温润青辉掠过九州万里山河，干涸多年的古老灵泉应声喷涌清雾，荒原草木一夜间抽出新绿。${formatCalendarDate(s.year, s.seasonIndex)}，${s.profile.name}年届${toChineseYearNumber(getAgeYears(s.ageMonths))}岁，于绝巅以化神大道引动古脉生息阵图，并未斩绝仙路，而是亲手唤醒了九州自生循环的新灵潮！`,
        `${clueLine}${transitionLine}`,
        closingPara,
      ];
      const comp = buildCompanionAftermath(s, 'mortal_era');
      if (comp) lines.push(comp);
      lines.push(buildNewEraCentennialChronicle(s, 'mortal_era'));
      return lines;
    },
  },

  ending_gilded_realm: {
    id: 'ending_gilded_realm',
    title: '万金通万界',
    subtitle: '商道终局 · 两界星港',
    tier: '商道',
    poem: '莫道算珠唯俗物，公契能架九霄桥。灵石星材通两界，万城灯火照云潮。',
    epilogue: (s) => {
      const hasDeed = s.relics.includes('spirit_vein_deed');
      const hasCharter = Boolean(s.flags.act4_chamber_collapsed);
      const useBaibaoNet =
        s.companions.xie_wujiu.met &&
        !isXieHostile(s) &&
        s.companions.xie_wujiu.affection >= 30;
      const netName = useBaibaoNet ? '百宝商盟公契网' : '七十二城商帮公盟';
      const ageCn = toChineseYearNumber(getAgeYears(s.ageMonths));
      const deedLine = hasDeed
        ? `${formatCalendarDate(s.year, s.seasonIndex)}，${s.profile.name}以${ageCn}岁化神之身挥动【九州灵脉契】，聚七十二城灵石资粮托起天柱绝巅，硬生生在古天门畔筑起第一座「两界通商星港」！`
        : `${formatCalendarDate(s.year, s.seasonIndex)}，${s.profile.name}以${ageCn}岁化神之身调动${netName}筹集万千灵石资粮，于古天门畔筑起第一座「两界通商星港」！`;
      const secondPara =
        hasDeed && hasCharter
          ? '手握青州灵矿地权与九州通兑公契，你以丹粮星材实物托底重定通商公律。昔日单向封锁的天门化作繁华驿港，沧溟星海的珍稀星晶与九州灵茶丹药日夜往来，连三千年前远行前辈的家书也能平价寄回故乡。'
          : '星港落成之后，沧溟星海与九州商船往来不绝，曾经稀缺的灵石与奇珍在通商流转中重新充盈九州，各大宗门与散修皆感念你开辟万界商途的奇功。';
      const dhLine = daoHeartClosingLine(s, 'gilded');
      const lines = [
        `三十六座大城同时点亮商盟星灯，万千灵石汇成托举星阵的浩荡金河。${deedLine}`,
        secondPara,
        `世人笑称你连沧溟星海都写进了账本。你倚在星港总楼栏杆边轻拨算珠，俯瞰九州通衢与头顶银河灯火相映。${dhLine}`,
      ];
      const comp = buildCompanionAftermath(s, 'gilded');
      if (comp) lines.push(comp);
      lines.push(buildNewEraCentennialChronicle(s, 'gilded'));
      return lines;
    },
  },

  ending_demonic_devour: {
    id: 'ending_demonic_devour',
    title: '玄渊独尊',
    subtitle: '霸道终局 · 独断星门',
    tier: '魔道',
    poem: '九州灵脉归一掌，万里星门任我开。莫问世间公议事，玄渊孤影镇云台。',
    epilogue: (s) => {
      const dhLine = daoHeartClosingLine(s, 'demonic');
      const clearMind = s.mind >= 240;
      const thirdPara = clearMind
        ? `后世史书毁誉参半。有人畏你铁腕专断，也有人承认在你清醒执掌九州的两千载里，各宗再无内耗矿争，凡尘百姓安居乐业，九州灵脉亦在严明律令下稳步复苏。${dhLine}`
        : `后世史书毁誉参半。独掌天门出入名额的威权渐渐磨冷了你昔年的初心，玄渊殿高悬云海，四方宗门谨小慎微；两百年后，一名仰望星海的年轻剑客提剑踏上了玄渊石阶。${dhLine}`;
      const lines = [
        `磅礴霸道真元直贯九霄，你以一己之力镇服天柱峰群修、独掌古天门星枢关防与九州大矿。${formatCalendarDate(s.year, s.seasonIndex)}，${toChineseYearNumber(getAgeYears(s.ageMonths))}岁的${s.profile.name}自立玄渊共主，万宗俯首、四海听令。`,
        '自此九州灵脉分配、星海远行名额尽出你手，两千载化神寿元漫长如山，无人敢违玄渊法旨。',
        thirdPara,
      ];
      const comp = buildCompanionAftermath(s, 'demonic');
      if (comp) lines.push(comp);
      lines.push(buildNewEraCentennialChronicle(s, 'demonic'));
      return lines;
    },
  },

  ending_earth_immortal: {
    id: 'ending_earth_immortal',
    title: '红尘逍遥仙',
    subtitle: '隐世终局 · 自在长生',
    tier: '隐世',
    poem: '不恋星门万里名，一蓑烟雨下孤峰。青衫长伴春风老，醉看山河千载青。',
    epilogue: (s) => {
      const dhLine = daoHeartClosingLine(s, 'hidden');
      const isDeity = s.realm === 'deity_transform';
      const lifespanClause = isDeity
        ? '两千载化神清净道果在握'
        : '千载元婴清净道果在握';
      const lines = [
        `天门星潮最盛那日，你微笑婉拒了远航领路之请与盟主印信，换上一身素净${robeOf(s)}，悄然走下天柱绝巅。${formatCalendarDate(s.year, s.seasonIndex)}，${toChineseYearNumber(getAgeYears(s.ageMonths))}岁的${s.profile.name}从此隐姓埋名，做一名逍遥山河的红尘散仙。`,
        `行囊揣着半生茶资，胸中藏着数百年风月。你每逢甲子便换座青山小住，时而在小镇茶肆听书品茗，时而在古寺月下独酌抚剑。${lifespanClause}，不必替宗门操劳，也不必受星途风霜。${dhLine}`,
        `数百年后，南岭水镇茶楼野史常记：靠窗那位眉目温润的${robeOf(s)}酒客，听人讲起三千年天门与沧溟星海旧事时，总端着粗瓷茶碗笑而不语。`,
      ];
      const comp = buildCompanionAftermath(s, 'hidden');
      if (comp) lines.push(comp);
      lines.push(buildNewEraCentennialChronicle(s, 'hidden'));
      return lines;
    },
  },

  ending_false_ascension: {
    id: 'ending_false_ascension',
    title: '云海远行客',
    subtitle: '飞升终局 · 孤影星海',
    tier: '飞升',
    poem: '白日霓裳御鹤去，沧溟星海路悠长。唯有秋风飘玉烬，替君千里报安康。',
    epilogue: (s) => {
      const dhLine = daoHeartClosingLine(s, 'ascended');
      const isQingyun =
        s.tags.includes('qingyun_outer') || s.flags.act2_primary_route === 'qingyun';
      const thirdPara = isQingyun
        ? '百年后，青云剑宗在飞升崖替你立起新碑，颂你“御风远赴沧溟星海”。每逢清朗秋夜，山崖总有几片微温银灰随风飘落——那是你在彼岸新界安然问道、跨越万里寄回故乡的星灰残笺。'
        : '百年后，九州仙盟在天柱峰替你立起石碑，记你独自远赴沧溟星海的飘逸身影。每逢清朗秋夜，群山间偶有微温银灰随风飘落——那是你在彼岸新界安然问道、跨越万里寄回故乡的星灰残笺。';
      const lines = [
        `清越仙乐与漫天星辉里，${toChineseYearNumber(getAgeYears(s.ageMonths))}岁的化神修士${s.profile.name}于${formatCalendarDate(s.year, s.seasonIndex)}循古法独自踏入白玉古天门。${journeySpanZai(s)}潜修道果护身渡过云雾，门外赫然是一片灵气如海、仙岛林立的浩瀚「沧溟星海」，历代远行前辈皆在彼岸安然问道！`,
        `因九州灵潮尚在低谷、古门仍只够单向远行，你一时未能逆航归返，唯有在新界仙城频频提笔写信寄向故土——哪怕书笺穿越域外罡风时大都燃成点点「长生烬」，你也盼着九州故人能读懂那份平安。${dhLine}`,
        thirdPara,
      ];
      const comp = buildCompanionAftermath(s, 'ascended');
      if (comp) lines.push(comp);
      lines.push(buildNewEraCentennialChronicle(s, 'ascended'));
      return lines;
    },
  },
};

// 结局承载场景（确保引擎路由图100%闭环）
export const ENDING_SCENES: Record<string, SceneDefinition> = Object.fromEntries(
  Object.values(ENDINGS).map((ending) => [
    ending.id,
    {
      id: ending.id,
      act: EARLY_ENDING_IDS.has(ending.id) ? 'act2' : 'act6',
      title: ending.title,
      subtitle: ending.subtitle,
      location: '长生烬 · 命盘收束',
      isEndingTrigger: ending.id,
      paragraphs: [ending.poem],
      choices: [],
    } satisfies SceneDefinition,
  ])
);
