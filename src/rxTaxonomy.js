'use strict';

// Study routes authored for this edition. Categories may overlap in practice.
// drug_names.tsv and drug_families.tsv assign one comparison group per molecule.
const rxTaxonomy = (() => {
  const routes = {
    '抗菌':['抗感染药物','抗细菌药物'],
    '抗病毒':['抗感染药物','抗病毒药物'],
    '真菌与寄生虫':['抗感染药物','真菌与寄生虫'],
    '激酶与信号':['激酶与肿瘤生物学','激酶与信号'],
    '细胞增殖与修复':['激酶与肿瘤生物学','细胞增殖与修复'],
    '气道与过敏':['炎症与过敏','气道与过敏'],
    '炎症与痛觉':['炎症与过敏','炎症与痛觉'],
    '血小板与凝血':['循环系统','血小板与凝血'],
    '心肌与血管':['循环系统','心肌与血管'],
    '脂质与糖代谢':['代谢调控与激素','脂质与糖代谢'],
    '激素与骨代谢':['代谢调控与激素','激素与骨代谢'],
    '神经递质与感知':['神经信号','神经递质与感知'],
    '神经兴奋与运动':['神经信号','神经兴奋与运动'],
    '水盐与平滑肌':['水盐与平滑肌'],
    '消化与胃肠信号':['消化与胃肠信号']
  };
  const groups = new Map();
  function add(name, families) {
    for(const family of families.split('|')) {
      if(groups.has(family)) throw new Error('Duplicate family '+family);
      groups.set(family,name);
    }
  }
  add('β-内酰胺类','青霉素类|单环 β-内酰胺类|头孢菌素类|头霉素类|碳青霉烯类');
  add('核糖体相关骨架','氨基糖苷类|四环素类|噁唑烷酮类|林可酰胺类|大环内酯类|酰胺醇类');
  add('叶酸通路','磺胺类|砜类|二氢叶酸还原酶抑制剂');
  add('受体激酶','EGFR 酪氨酸激酶抑制剂|HER 家族激酶抑制剂|ALK 酪氨酸激酶抑制剂|RET 抑制剂|FGFR 抑制剂|TRK 抑制剂|MET 抑制剂|VEGFR 抑制剂');
  add('胞内酪氨酸激酶','BCR-ABL 酪氨酸激酶抑制剂|BTK 抑制剂|JAK 抑制剂');
  add('RAS 与下游信号','KRAS G12C 抑制剂|BRAF 抑制剂|MEK 抑制剂|PI3K 抑制剂');
  add('内分泌与受体','雄激素受体拮抗剂|选择性雌激素受体调节剂|芳香化酶抑制剂|CYP17 抑制剂|5α-还原酶抑制剂');
  add('甾体激素与类似物','雌激素类|雄激素类|孕激素类|孕激素受体调节剂|糖皮质激素类|吸入性糖皮质激素类|盐皮质激素类');
  add('脂质通路','他汀类|贝特类|胆固醇吸收抑制剂|ATP 柠檬酸裂解酶靶点|脂肪酶抑制剂');
  add('细胞膜与血糖调节','DPP-4 抑制剂|SGLT2 抑制剂|磺脲类|格列奈类');
  add('肾小管转运','袢利尿剂|噻嗪类利尿剂|噻嗪样利尿剂|盐皮质激素受体拮抗剂|上皮钠通道阻滞剂|加压素 V2 受体拮抗剂');
  add('眼压与瞳孔','碳酸酐酶抑制剂|前列腺素相关骨架|毛果芸香碱类|散瞳药|α2 受体激动剂');
  add('肾上腺素受体','选择性 β1 受体阻滞剂|非选择性 β 受体阻滞剂|α1、β 受体阻滞剂|α1 受体阻滞剂');
  add('钙通道的三种骨架','二氢吡啶类|苯烷胺类|苯并硫氮䓬类');
  add('多巴胺与代谢','多巴胺受体激动剂|多巴胺前体|多巴脱羧酶抑制剂|MAO-B 抑制剂|COMT 抑制剂');
  add('单胺信号','SSRI 类抗抑郁药|三环类抗抑郁药|SNRI 类抗抑郁药|单胺信号调节分子|5-HT1A 受体部分激动剂|典型抗精神病药|非典型抗精神病药');
  add('环氧合酶与炎症','芳基丙酸类|苯乙酸衍生物|吲哚乙酸衍生物|芬那酸类|昔布类|昔康类|非甾体抗炎药|非甾体抗炎前药|昔布前药');
  return ({category, family})=>{
    const route=routes[category];
    if(!route)throw new Error('Missing study route '+category);
    return [...route, groups.get(family), family].filter(Boolean);
  };
})();
