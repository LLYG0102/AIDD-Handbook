'use strict';
// Offline topic index. A topic points to relevant molecules (including active forms,
// prodrugs and combination components), not to interchangeable product indications.
// Use exact ingredient names, never substring matching or entire therapeutic classes.
const {diseaseList,drugProfile}=(()=>{
  const nlm='https://medlineplus.gov/',nci='https://www.cancer.gov/about-cancer/treatment/drugs/';
  const msd='https://www.msdmanuals.com/professional/',ab=msd+'infectious-diseases/bacteria-and-antibacterial-medications/';
  const topics=[],byName=new Map(),byFamily=new Map();
  const names=s=>s.trim().split(/\s+/).map(n=>n.replaceAll('_',' '));
  const tags=s=>s?s.split('|'):[];
  function item(n){
    if(!byName.has(n))byName.set(n,{diseases:[],sources:[]});
    return byName.get(n);
  }
  let section;
  function topic(id,name,brief,targets,page,ingredients){
    const url=page.startsWith('https:')?page:nlm+page+'.html';
    topics.push({id,name,brief,targets:tags(targets),section,url});
    for(const en of names(ingredients))item(en).diseases.push(id);
  }
  section='感染性疾病';
  topic('pneumonia','细菌性肺炎','细菌引起肺组织炎症。社区获得性、医院获得性等不同情境需分别考虑病原与药敏。','PBP|30S|50S','pneumonia',
    'amoxicillin ampicillin cefuroxime cefotaxime ceftriaxone cefepime ceftaroline cefiderocol ceftazidime meropenem imipenem aztreonam azithromycin clarithromycin erythromycin omadacycline levofloxacin moxifloxacin linezolid');
  topic('uti','尿路感染','感染可累及膀胱、肾脏等部位。单纯性、复杂性及不同感染部位的适应证须分别核对。','PBP|MurA|DNA 旋转酶','urinarytractinfections',
    'amoxicillin ampicillin cephalexin cefadroxil cefazolin cefuroxime cefixime ceftriaxone cefepime ceftazidime cefotaxime cefiderocol cefpodoxime aztreonam ertapenem ciprofloxacin levofloxacin ofloxacin trimethoprim nitrofurantoin fosfomycin amikacin');
  topic('skin','皮肤及软组织感染','皮肤和皮下组织发生感染，病原与损伤类型有关。此处索引部分细菌感染相关药物。','PBP|50S','cellulitis',
    'oxacillin nafcillin dicloxacillin flucloxacillin cloxacillin cephalexin cefazolin cefadroxil cefuroxime ceftriaxone ceftaroline clindamycin linezolid tedizolid mupirocin omadacycline');
  topic('sinus','急性细菌性鼻窦炎','鼻窦黏膜发生细菌感染。多数急性鼻窦炎由病毒引起，不能仅凭症状判定病原。','PBP','sinusitis',
    'amoxicillin clavulanic_acid cefuroxime cefdinir cefpodoxime levofloxacin moxifloxacin');
  topic('otitis','急性中耳炎','中耳积液伴急性炎症，可能与病毒或细菌感染有关。索引聚焦细菌相关情形。','PBP|50S','earinfections',
    'amoxicillin clavulanic_acid cefuroxime cefaclor cefprozil cefdinir cefixime ceftriaxone azithromycin clarithromycin');
  topic('tb','结核病','结核分枝杆菌感染可累及肺和其他器官。相关药物常在联合方案中出现。','RNA 聚合酶|InhA','tuberculosis',
    'isoniazid rifampicin rifapentine ethambutol pyrazinamide streptomycin bedaquiline delamanid pretomanid');
  topic('flu','流行性感冒','流感病毒引起的急性呼吸道感染。可比较干预病毒释放与转录的不同机制。','神经氨酸酶',msd+'infectious-diseases/respiratory-viruses/influenza',
    'oseltamivir zanamivir peramivir baloxavir_marboxil');
  topic('hsv','单纯疱疹','单纯疱疹病毒可潜伏并再激活。不同部位和制剂的适用范围各异。','病毒 DNA 聚合酶','coldsores','acyclovir valacyclovir penciclovir famciclovir');
  topic('hbv','慢性乙型肝炎','乙肝病毒持续感染可引起肝脏炎症和纤维化。部分核苷或核苷酸类似物影响病毒复制。','HBV 聚合酶','hepatitisb','entecavir lamivudine tenofovir adefovir telbivudine');
  topic('hcv','丙型肝炎','丙肝病毒通过 RNA 复制维持感染。不同直接抗病毒药作用于复制复合体的不同成员。','NS5A|NS5B','hepatitisc','sofosbuvir daclatasvir ledipasvir velpatasvir');
  topic('hiv','HIV 感染','HIV 主要影响 CD4 阳性免疫细胞。逆转录、整合和病毒成熟是不同干预环节。','HIV 逆转录酶|HIV 整合酶|HIV 蛋白酶','hivmedicines',
    'lamivudine tenofovir dolutegravir raltegravir ritonavir efavirenz emtricitabine nevirapine abacavir zidovudine bictegravir darunavir lopinavir rilpivirine atazanavir didanosine stavudine etravirine doravirine elvitegravir cabotegravir saquinavir indinavir nelfinavir maraviroc');
  topic('candida','念珠菌感染','念珠菌可引起黏膜或侵袭性感染，不同部位相关的剂型、菌种和敏感性差异很大。','CYP51','yeastinfections','fluconazole itraconazole voriconazole posaconazole clotrimazole miconazole');
  topic('malaria','疟疾','疟原虫经蚊媒传播，可引起周期性发热。此处包括联合制剂成分及药化研究母体。','','malaria','artemisinin artemether artesunate chloroquine primaquine quinine mefloquine lumefantrine');
  topic('derm','皮肤癣菌感染','皮肤癣菌可感染角质层、毛发或指趾甲。不同感染部位的剂型各异。','CYP51|角鲨烯环氧酶',msd+'infectious-diseases/fungal-infections/antifungal-medications','clotrimazole ketoconazole miconazole terbinafine griseofulvin fluconazole itraconazole efinaconazole econazole bifonazole luliconazole naftifine ciclopirox');
  topic('trich','滴虫病','阴道毛滴虫引起的感染，可无症状。','','trichomoniasis','metronidazole tinidazole secnidazole');
  topic('giardia','贾第虫病','肠道寄生原虫感染可引起腹泻和腹痛。','','giardiainfections','metronidazole tinidazole');
  topic('parasite','蠕虫感染','不同蠕虫的寄生部位和生活史各异，此处以部分驱虫药为例。','微管蛋白','parasiticdiseases','albendazole mebendazole praziquantel');
  section='心血管与血脂';
  topic('pah','肺动脉高压','肺小动脉病变可增加肺血管阻力，使右心负荷加重。','内皮素受体|PDE5','pulmonaryhypertension','sildenafil tadalafil bosentan ambrisentan macitentan');
  topic('arrhythmia','心律失常','心脏电活动异常可影响心跳的节律、频率或传导。各类药物适用的心律失常类型不同。','β1|L 型钙通道','arrhythmia','amiodarone dronedarone propafenone flecainide sotalol mexiletine procainamide dofetilide quinidine metoprolol esmolol verapamil diltiazem');
  topic('htn','高血压','动脉血压持续升高。可从血管张力、心脏输出和肾脏钠水调节三个环节比较作用机制。','ACE|AT1|L 型钙通道|β1|NCC','highbloodpressuremedicines',
    'amlodipine nifedipine felodipine lercanidipine isradipine nicardipine lacidipine benidipine verapamil diltiazem captopril enalapril lisinopril ramipril perindopril benazepril trandolapril quinapril losartan valsartan telmisartan irbesartan candesartan olmesartan azilsartan eprosartan metoprolol bisoprolol atenolol nebivolol propranolol carvedilol labetalol hydrochlorothiazide indapamide chlorthalidone furosemide torsemide spironolactone eplerenone amiloride prazosin terazosin doxazosin clonidine methyldopa hydralazine minoxidil');
  topic('hf','心力衰竭','心脏充盈或泵血功能受损，可引起乏力、气促和液体潴留。不同分型的用药证据有别。','ACE|AT1|MR|SGLT2|NKCC2','heartfailure',
    'captopril enalapril lisinopril ramipril valsartan candesartan metoprolol bisoprolol carvedilol furosemide torsemide bumetanide spironolactone eplerenone dapagliflozin empagliflozin ivabradine digoxin hydralazine');
  topic('angina','心绞痛','心肌氧供与需求失衡可引起胸部不适。冠状动脉狭窄及痉挛均可能参与。','L 型钙通道|β1','angina',
    'amlodipine nifedipine metoprolol diltiazem verapamil atenolol propranolol bisoprolol isosorbide_mononitrate isosorbide_dinitrate ranolazine ivabradine nicorandil');
  topic('lipids','血脂异常','血脂异常可表现为 LDL 胆固醇或甘油三酯升高。药物可影响胆固醇合成、吸收和脂蛋白代谢。','HMGCR|NPC1L1|PPARα',msd+'endocrine-and-metabolic-disorders/lipid-disorders/dyslipidemia',
    'atorvastatin rosuvastatin simvastatin pravastatin pitavastatin lovastatin fluvastatin ezetimibe fenofibrate gemfibrozil bezafibrate bempedoic_acid');
  topic('cad','冠心病','冠状动脉粥样硬化可导致心肌缺血。关联药物分别涉及血小板、血脂和缺血症状等环节。','COX-1|P2Y12|HMGCR','coronaryarterydisease',
    'aspirin clopidogrel prasugrel ticagrelor atorvastatin rosuvastatin simvastatin pravastatin ezetimibe metoprolol amlodipine');
  topic('af','心房颤动','心房电活动紊乱，可增加血栓栓塞风险。控制心率、维持节律及预防血栓的作用目的不同。','凝血因子 Xa|VKORC1|β1','atrialfibrillation',
    'warfarin rivaroxaban apixaban edoxaban dabigatran metoprolol diltiazem verapamil digoxin amiodarone dronedarone propafenone flecainide sotalol');
  topic('vte','深静脉血栓形成','深静脉内血液凝固形成血栓，部分可脱落并导致肺栓塞。','凝血因子 Xa|VKORC1','deepveinthrombosis','warfarin rivaroxaban apixaban edoxaban dabigatran');
  section='肿瘤';
  topic('nsclc','非小细胞肺癌','包括肺腺癌和鳞癌等亚型。部分肿瘤具有驱动基因改变，查阅时需区分突变、融合和具体分期。','EGFR|ALK|KRAS G12C|MET|RET',nci+'lung',
    'gefitinib erlotinib afatinib osimertinib icotinib dacomitinib almonertinib furmonertinib lazertinib crizotinib alectinib ceritinib brigatinib lorlatinib ensartinib sotorasib adagrasib capmatinib tepotinib savolitinib selpercatinib entrectinib dabrafenib trametinib encorafenib binimetinib pemetrexed paclitaxel docetaxel gemcitabine');
  topic('aml','急性髓系白血病','骨髓内异常髓系细胞迅速增殖，正常造血受到抑制。药物的适用范围随分子特征等因素变化。','拓扑异构酶 II','https://www.cancer.gov/types/leukemia/hp/adult-aml-treatment-pdq','cytarabine azacitidine decitabine thioguanine daunorubicin idarubicin');
  topic('cml','慢性髓性白血病','BCR-ABL1 融合使激酶活性持续升高，促进髓系细胞异常增殖。不同抑制剂的结合位点可有差异。','BCR-ABL','https://www.cancer.gov/types/leukemia/hp/cml-treatment-pdq',
    'imatinib dasatinib nilotinib bosutinib ponatinib asciminib olverembatinib');
  topic('gist','胃肠道间质瘤','部分间质瘤由 KIT 或 PDGFRA 的异常信号驱动。不同突变的药物敏感性各异。','KIT|PDGFRA',nci+'gist','imatinib sunitinib regorafenib');
  topic('breast','乳腺癌','激素受体状态、HER2 及其他分子标志物可用于划分亚型，相关药物的适用范围不同。','ER|HER2|CDK4/6|PARP',nci+'breast',
    'tamoxifen letrozole anastrozole exemestane palbociclib ribociclib abemaciclib dalpiciclib olaparib talazoparib lapatinib neratinib tucatinib pyrotinib alpelisib paclitaxel docetaxel cyclophosphamide doxorubicin epirubicin capecitabine fluorouracil gemcitabine methotrexate');
  topic('ovary','卵巢癌','部分卵巢癌存在同源重组修复缺陷，可从 DNA 修复和细胞分裂角度理解相关药物。','PARP|微管蛋白',nci+'ovarian','olaparib niraparib rucaparib paclitaxel docetaxel gemcitabine topotecan');
  topic('renal','肾细胞癌','肾小管上皮来源的肿瘤。部分亚型血管生成信号增强。','VEGFR',nci+'kidney','sorafenib sunitinib lenvatinib pazopanib cabozantinib axitinib');
  topic('hcc','肝细胞癌','起源于肝细胞，常有慢性肝病背景。肿瘤血管生成是部分靶向药的干预环节。','VEGFR',nci+'liver','sorafenib lenvatinib regorafenib cabozantinib');
  topic('crc','结直肠癌','发生于结肠或直肠的恶性肿瘤。分子分型会影响靶向治疗的适用范围。','VEGFR|BRAF|KRAS G12C',nci+'colorectal','fluorouracil capecitabine irinotecan regorafenib fruquintinib encorafenib adagrasib sotorasib tucatinib');
  topic('pca','前列腺癌','雄激素受体信号可驱动部分前列腺癌生长，可比较抑制雄激素合成与阻断受体两种途径。','AR|CYP17A1',nci+'prostate','bicalutamide enzalutamide apalutamide abiraterone docetaxel cabazitaxel olaparib');
  topic('mel','黑色素瘤','部分黑色素瘤携带 BRAF 变异，导致 MAPK 通路异常激活。','BRAF|MEK',nci+'melanoma','vemurafenib dabrafenib encorafenib trametinib cobimetinib binimetinib dacarbazine');
  topic('cll','慢性淋巴细胞白血病','异常淋巴细胞逐渐积累，B 细胞受体下游信号和细胞凋亡调控是研究重点。','BTK',nci+'leukemia','ibrutinib acalabrutinib zanubrutinib pirtobrutinib idelalisib fludarabine bendamustine chlorambucil');
  topic('mm','多发性骨髓瘤','克隆性浆细胞在骨髓内异常增殖，可伴骨损害及器官功能异常。','CRBN',nci+'multiple-myeloma','thalidomide lenalidomide pomalidomide melphalan dexamethasone');
  section='内分泌与代谢';
  topic('t2dm','2 型糖尿病','胰岛素抵抗和胰岛 β 细胞功能异常使血糖调节失衡。相关药物影响胰岛素分泌、糖吸收或肾糖重吸收等环节。','SGLT2|DPP-4|SUR1|PPARγ','diabetestype2',
    'metformin glipizide gliclazide tolbutamide glibenclamide glimepiride gliquidone chlorpropamide repaglinide nateglinide mitiglinide pioglitazone rosiglitazone sitagliptin linagliptin vildagliptin saxagliptin alogliptin teneligliptin gemigliptin anagliptin dapagliflozin empagliflozin canagliflozin ertugliflozin ipragliflozin luseogliflozin tofogliflozin miglitol voglibose');
  topic('hypothyroid','甲状腺功能减退','甲状腺激素不足可使机体代谢减慢。常见病因包括自身免疫性甲状腺炎。','甲状腺激素受体','hypothyroidism','levothyroxine liothyronine');
  topic('hyperthyroid','甲状腺功能亢进','甲状腺合成并分泌过量激素，可出现心率增快等表现。','TPO','hyperthyroidism','methimazole propylthiouracil');
  topic('gout','痛风','尿酸盐晶体沉积可触发关节炎症。抑制尿酸生成、促进排泄和缓解炎症有不同的作用目的。','黄嘌呤氧化酶|URAT1','gout',
    'allopurinol febuxostat probenecid benzbromarone colchicine indomethacin naproxen');
  topic('osteoporosis','骨质疏松症','骨量减少和骨微结构改变增加脆性骨折风险。部分药物通过抑制骨吸收发挥作用。','FDPS|ER','osteoporosis',
    'alendronic_acid risedronic_acid zoledronic_acid ibandronic_acid raloxifene');
  topic('obesity','肥胖症','体脂过度积累与能量平衡、遗传及环境等多种因素相关。','胃肠脂肪酶','obesity','orlistat');
  topic('adrenal','肾上腺皮质功能减退','皮质醇不足可影响应激反应，部分患者也有醛固酮不足。','糖皮质激素受体|MR','addisonsdisease','hydrocortisone cortisone prednisone prednisolone fludrocortisone');
  topic('menopause','更年期相关症状','卵巢激素水平改变可伴潮热等症状。不同制剂的用途和风险需分别核对。','ER|PR','menopause','estradiol progesterone medroxyprogesterone_acetate norethisterone');
  section='消化系统';
  topic('diarrhea','腹泻','腹泻可由感染、炎症等多种原因引起。对症药物的作用与病因处理有别。','','diarrhea','loperamide racecadotril');
  topic('constipation','便秘','肠道转运或排便功能异常可导致排便困难，部分药物可影响胃肠动力。','5-HT4','constipation','prucalopride bisacodyl');
  topic('gerd','胃食管反流病','胃内容物反流入食管并引起不适或黏膜损伤。抑酸药影响胃酸分泌。','H⁺/K⁺-ATP酶|H2','gerd',
    'omeprazole esomeprazole lansoprazole pantoprazole rabeprazole dexlansoprazole vonoprazan famotidine cimetidine nizatidine');
  topic('ulcer','消化性溃疡','胃或十二指肠黏膜发生溃疡。幽门螺杆菌感染和非甾体抗炎药均可能参与。','H⁺/K⁺-ATP酶|H2','pepticulcer',
    'omeprazole esomeprazole lansoprazole pantoprazole rabeprazole vonoprazan famotidine cimetidine nizatidine');
  topic('uc','溃疡性结肠炎','结肠黏膜的慢性炎症性疾病，常呈复发和缓解交替的病程。','JAK|糖皮质激素受体','ulcerativecolitis','mesalamine prednisolone budesonide tofacitinib upadacitinib');
  topic('emesis','恶心与呕吐','多种刺激可激活呕吐反射。不同药物作用于中枢和外周的不同受体。','5-HT3|NK1|D2','nauseaandvomiting','ondansetron palonosetron aprepitant netupitant domperidone metoclopramide promethazine');
  section='呼吸与过敏';
  topic('cough','咳嗽与咳痰','咳嗽是气道保护性反射。镇咳、稀释痰液和促进排痰的药物作用目的不同。','','cough','ambroxol bromhexine acetylcysteine carbocisteine levodropropizine guaifenesin');
  topic('asthma','支气管哮喘','气道慢性炎症伴可变的气流受限。抗炎、扩张支气管和白三烯通路调节各有不同角色。','β2|CysLT1|糖皮质激素受体','asthma',
    'salbutamol terbutaline formoterol salmeterol vilanterol montelukast zafirlukast theophylline budesonide fluticasone_propionate mometasone_furoate beclomethasone_dipropionate ciclesonide');
  topic('copd','慢性阻塞性肺疾病','气道或肺泡的慢性改变造成持续气流受限，常有咳嗽、咳痰和气短。','β2|M3|PDE4','copd',
    'salbutamol aclidinium formoterol salmeterol indacaterol olodaterol vilanterol roflumilast theophylline budesonide fluticasone_propionate');
  topic('rhinitis','过敏性鼻炎','过敏原诱发鼻黏膜免疫反应，组胺等炎症介质参与喷嚏和流涕。','H1|CysLT1','allergy',
    'loratadine desloratadine cetirizine levocetirizine fexofenadine ebastine azelastine montelukast diphenhydramine chlorpheniramine bilastine rupatadine budesonide mometasone_furoate fluticasone_propionate');
  topic('hives','荨麻疹','肥大细胞释放的组胺等介质可导致短暂的风团和瘙痒。','H1','hives','loratadine desloratadine cetirizine levocetirizine fexofenadine bilastine rupatadine hydroxyzine');
  section='神经与精神';
  topic('pd','帕金森病','黑质多巴胺能神经元丢失与动作迟缓、肌强直等症状有关。','D2|MAO-B|COMT','parkinsonsdisease',
    'levodopa carbidopa entacapone rasagiline pramipexole ropinirole rotigotine bromocriptine selegiline safinamide tolcapone opicapone');
  topic('ad','阿尔茨海默病','以认知功能逐渐下降为特征的神经退行性疾病。部分药物调节胆碱能或谷氨酸能信号。','AChE|NMDA','alzheimersdisease','donepezil galantamine rivastigmine memantine');
  topic('epilepsy','癫痫','大脑神经元异常同步放电可引起反复发作。具体发作类型会影响药物适用性。','电压门控钠通道|SV2A','epilepsy',
    'carbamazepine oxcarbazepine lamotrigine levetiracetam topiramate valproic_acid phenytoin lacosamide zonisamide ethosuximide perampanel brivaracetam vigabatrin rufinamide tiagabine gabapentin pregabalin');
  topic('migraine','偏头痛','反复发作的神经系统疾病，三叉神经血管通路和 CGRP 信号参与其中。急性期和预防用药有别。','5-HT1B|5-HT1D|CGRP 受体','migraine',
    'sumatriptan rizatriptan zolmitriptan naratriptan eletriptan rimegepant ubrogepant atogepant topiramate propranolol naproxen ibuprofen acetaminophen');
  topic('ms','多发性硬化','免疫介导的中枢神经系统脱髓鞘疾病。部分干预涉及免疫细胞迁移或增殖。','S1P 受体|DHODH','multiplesclerosis','fingolimod teriflunomide dimethyl_fumarate cladribine');
  topic('mdd','抑郁症','持续的情绪低落或兴趣减退可影响日常活动。多种抗抑郁药影响单胺信号传递。','SERT|NET','depression',
    'fluoxetine sertraline paroxetine citalopram escitalopram fluvoxamine venlafaxine duloxetine mirtazapine agomelatine amitriptyline imipramine nortriptyline doxepin desvenlafaxine milnacipran bupropion trazodone vortioxetine vilazodone');
  topic('gad','焦虑障碍','持续、过度的恐惧或担忧影响日常生活。不同焦虑障碍的用药范围并不相同。','SERT|5-HT1A','anxiety','escitalopram paroxetine venlafaxine duloxetine buspirone sertraline');
  topic('scz','精神分裂症','可影响思维、感知和社会功能。部分药物通过调节多巴胺和血清素信号改善症状。','D2|5-HT2A','schizophrenia',
    'aripiprazole risperidone olanzapine ziprasidone paliperidone lurasidone clozapine quetiapine amisulpride asenapine brexpiprazole haloperidol chlorpromazine fluphenazine perphenazine');
  section='疼痛与炎症';
  topic('pain','疼痛','疼痛可涉及外周组织损伤、炎症或神经系统变化。镇痛与局部麻醉有不同用途。','COX-1|COX-2|电压门控钠通道','painrelievers',
    'aspirin acetaminophen ibuprofen naproxen diclofenac indomethacin ketoprofen flurbiprofen meloxicam piroxicam celecoxib etoricoxib mefenamic_acid sulindac lornoxicam etodolac oxaprozin dexketoprofen fenoprofen loxoprofen aceclofenac tenoxicam parecoxib ketorolac nabumetone nimesulide lidocaine procaine ropivacaine bupivacaine mepivacaine tetracaine prilocaine articaine benzocaine pregabalin gabapentin duloxetine');
  topic('oa','骨关节炎','关节软骨及周围组织发生慢性改变，可出现疼痛、僵硬和运动受限。','COX-2','osteoarthritis','ibuprofen naproxen diclofenac meloxicam piroxicam celecoxib etoricoxib sulindac etodolac oxaprozin acetaminophen');
  topic('ra','类风湿关节炎','自身免疫相关的慢性滑膜炎可造成关节损伤。控制炎症和改善病程的药物作用不同。','JAK|DHODH','rheumatoidarthritis','methotrexate leflunomide tofacitinib baricitinib upadacitinib naproxen celecoxib meloxicam prednisone');
  section='眼科与泌尿';
  topic('ed','勃起功能障碍','血管、神经及心理因素均可能影响勃起功能。部分药物作用于一氧化氮与环磷酸鸟苷信号通路。','PDE5','erectiledysfunction','sildenafil tadalafil vardenafil avanafil');
  topic('glaucoma','青光眼','视神经损伤可导致视野缺损。部分药物通过减少房水生成或增加房水流出来降低眼压。','碳酸酐酶|β1|α2','glaucoma',
    'acetazolamide dorzolamide brinzolamide timolol brimonidine latanoprost travoprost bimatoprost betaxolol tafluprost pilocarpine');
  topic('bph','良性前列腺增生','前列腺增大和平滑肌张力变化可导致下尿路症状。','5α-还原酶|α1',nlm+'ency/article/000381.htm','finasteride dutasteride tamsulosin silodosin alfuzosin terazosin doxazosin tadalafil');
  topic('oab','膀胱过度活动症','以尿急为主要症状，可伴尿频、夜尿或急迫性尿失禁。','M3|β3','overactivebladder','solifenacin tolterodine mirabegron oxybutynin darifenacin fesoterodine vibegron');

  // Keep family mechanisms separate from topic membership. Targets are representative,
  // not exhaustive. Compound-specific records override family-level summaries.
  function family(group,target,mechanism,url){
    for(const f of tags(group))byFamily.set(f,{targets:tags(target),mechanism,url});
  }
  function specific(molecules,target,mechanism,url){
    for(const en of names(molecules))Object.assign(item(en),{targets:tags(target),mechanism,url});
  }
  function generation(molecules,g,url){
    for(const en of names(molecules)){
      const d=item(en);
      d.generation=g;
      d.sources.push({title:'代际资料',url});
    }
  }
  const pub=id=>'https://pubmed.ncbi.nlm.nih.gov/'+id+'/';
  const ceph='https://www.ncbi.nlm.nih.gov/books/NBK548666/';
  generation('cephalexin cefadroxil cefazolin cefradine cephalothin','第一代',ceph);
  generation('cefuroxime cefaclor cefprozil cefamandole','第二代',ceph);
  generation('cefotiam','第二代',pub(32251152));
  generation('cefixime ceftriaxone cefotaxime ceftazidime cefdinir cefoperazone cefpodoxime ceftibuten cefditoren ceftizoxime','第三代',ceph);
  generation('cefepime','第四代',ceph);
  generation('cefpirome','第四代',pub(8626256));
  generation('gefitinib erlotinib icotinib','第一代',pub(31496745));
  generation('afatinib dacomitinib','第二代',pub(31496745));
  generation('osimertinib almonertinib furmonertinib lazertinib','第三代',pub(41211184));
  generation('crizotinib','第一代',pub(30251885));
  generation('alectinib ceritinib brigatinib','第二代',pub(30251885));
  generation('lorlatinib','第三代',pub(30251885));
  generation('imatinib','第一代',pub(34529784));
  generation('dasatinib nilotinib bosutinib','第二代',pub(34529784));
  generation('ponatinib','第三代',pub(34529784));
  const allergy=msd+'immunology-allergic-disorders/allergic-autoimmune-and-other-hypersensitivity-disorders/overview-of-allergic-and-atopic-disorders';
  generation('diphenhydramine chlorpheniramine hydroxyzine promethazine cyproheptadine meclizine','第一代',allergy);
  generation('loratadine cetirizine desloratadine levocetirizine fexofenadine bilastine ebastine rupatadine','第二代',allergy);
  // Spectrum tags indicate activity against SOME susceptible members of a group.
  // An absent tag means not indexed. These are not strain-level susceptibility results.
  const pos='革兰阳性菌',neg='革兰阴性菌',ana='厌氧菌',atyp='非典型病原体';
  function spectrum(molecules,labels){
    for(const en of names(molecules))item(en).spectrum=labels;
  }
  spectrum('oxacillin nafcillin dicloxacillin cloxacillin flucloxacillin benzylpenicillin phenoxymethylpenicillin linezolid tedizolid',[pos]);
  spectrum('ampicillin amoxicillin piperacillin cefazolin cephalexin cefadroxil cefuroxime cefprozil cefaclor cefdinir cefixime ceftriaxone cefotaxime cefpodoxime cefepime ceftaroline ceftobiprole',[pos,neg]);
  spectrum('aztreonam ceftazidime cefiderocol ceftolozane ceftibuten amikacin tobramycin',[neg]);
  spectrum('cefoxitin meropenem imipenem ertapenem doripenem',[pos,neg,ana]);
  spectrum('clindamycin',[pos,ana]);
  spectrum('metronidazole tinidazole',[ana]);
  spectrum('azithromycin clarithromycin levofloxacin moxifloxacin',[pos,neg,atyp]);
  spectrum('ciprofloxacin ofloxacin',[pos,neg]);
  const wall='结合青霉素结合蛋白，干扰细菌细胞壁肽聚糖交联。';
  for(const [f,page] of [['青霉素类','penicillins'],['头孢菌素类|头霉素类','cephalosporins'],['碳青霉烯类','carbapenems'],['单环 β-内酰胺类','monobactams']])
    family(f,'PBP',wall,ab+page);
  family('β-内酰胺酶抑制剂','β-内酰胺酶','抑制部分 β-内酰胺酶对配伍抗菌药的水解。',ab+'overview-of-antibacterial-medications');
  for(const [f,target,page] of [['大环内酯类','50S','macrolides'],['四环素类','30S','tetracyclines'],['噁唑烷酮类','50S','linezolid-and-tedizolid'],['氨基糖苷类','30S','aminoglycosides'],['林可酰胺类','50S','clindamycin'],['酰胺醇类','50S','chloramphenicol']])
    family(f,target,'作用于细菌核糖体 '+target+' 亚基，干扰蛋白质合成。',ab+page);
  family('氟喹诺酮类','DNA 旋转酶|拓扑异构酶 IV','干扰细菌 DNA 拓扑调节，影响 DNA 复制。',ab+'fluoroquinolones');
  family('磺胺类','DHPS','抑制细菌二氢蝶酸合成酶，干扰叶酸合成。',ab+'sulfonamides');
  family('二氢叶酸还原酶抑制剂','DHFR','抑制细菌二氢叶酸还原酶。',ab+'trimethoprim-and-sulfamethoxazole');
  family('硝基咪唑类','','在敏感微生物内还原活化，形成可损伤 DNA 的活性中间体。',ab+'metronidazole-and-tinidazole');
  family('利福霉素类','RNA 聚合酶','抑制细菌 DNA 依赖性 RNA 聚合酶。');
  family('磷霉素类','MurA','干扰肽聚糖合成的早期反应。');
  specific('isoniazid','InhA','活化后干扰分枝菌酸合成。');
  const hiv='https://clinicalinfo.hiv.gov/en/guidelines/hiv-clinical-guidelines-adult-and-adolescent-arv/principles-antiretroviral-therapy';
  family('非核苷类逆转录酶抑制剂|核苷类逆转录酶抑制剂','HIV 逆转录酶','抑制 HIV 逆转录过程。',hiv);
  family('整合酶抑制剂','HIV 整合酶','干扰病毒 DNA 整合。',hiv);
  family('HIV 蛋白酶抑制剂','HIV 蛋白酶','抑制病毒多聚蛋白加工，影响病毒成熟。',hiv);
  specific('acyclovir valacyclovir penciclovir famciclovir ganciclovir valganciclovir','病毒 DNA 聚合酶','转化为活性磷酸化产物后抑制病毒 DNA 合成。');
  specific('lamivudine tenofovir','HBV 聚合酶|HIV 逆转录酶','活性磷酸化产物干扰病毒核酸合成。');
  specific('entecavir telbivudine adefovir','HBV 聚合酶','活性磷酸化产物抑制 HBV 聚合酶。');
  family('神经氨酸酶抑制剂','神经氨酸酶','抑制流感病毒从感染细胞释放。',msd+'infectious-diseases/respiratory-viruses/influenza');
  family('NS5B 聚合酶抑制剂','NS5B','活性代谢物干扰丙肝病毒 RNA 合成。');
  family('NS5A 抑制剂','NS5A','影响丙肝病毒复制复合体功能。');
  family('三唑类|咪唑类','CYP51','抑制真菌甾醇 14α-去甲基酶，影响麦角固醇合成。',msd+'infectious-diseases/fungal-infections/antifungal-medications');
  family('烯丙胺类','角鲨烯环氧酶','干扰真菌甾醇合成。',msd+'infectious-diseases/fungal-infections/antifungal-medications');
  const htn=msd+'cardiovascular-disorders/hypertension/medications-for-hypertension';
  family('二氢吡啶类|苯烷胺类|苯并硫氮䓬类','L 型钙通道','抑制 L 型钙通道介导的钙内流。',htn);
  family('ACE 抑制剂','ACE','减少血管紧张素Ⅱ生成，抑制缓激肽降解。',htn);
  family('血管紧张素Ⅱ受体拮抗剂','AT1','阻断血管紧张素Ⅱ与 AT1 受体相关的效应。',htn);
  family('选择性 β1 受体阻滞剂','β1','优先阻断 β1 肾上腺素受体。',htn);
  family('非选择性 β 受体阻滞剂','β1|β2','阻断 β 肾上腺素受体。',htn);
  family('α1、β 受体阻滞剂','α1|β1|β2','阻断 α1 和 β 肾上腺素受体。',htn);
  family('α1 受体阻滞剂','α1','阻断 α1 肾上腺素受体，降低相应平滑肌张力。',htn);
  family('袢利尿剂','NKCC2','抑制髓袢升支粗段的钠钾氯协同转运。',htn);
  family('噻嗪类利尿剂|噻嗪样利尿剂','NCC','减少远曲小管的氯化钠重吸收。',htn);
  family('上皮钠通道阻滞剂','ENaC','阻断上皮钠通道。',htn);
  family('盐皮质激素受体拮抗剂','MR','拮抗盐皮质激素受体。',htn);
  const lipid=msd+'endocrine-and-metabolic-disorders/lipid-disorders/dyslipidemia';
  family('他汀类','HMGCR','抑制 HMG-CoA 还原酶，减少胆固醇合成。',lipid);
  family('贝特类','PPARα','激活 PPARα，改变脂蛋白代谢。',lipid);
  family('胆固醇吸收抑制剂','NPC1L1','减少小肠对胆固醇的吸收。',lipid);
  family('P2Y12 受体拮抗剂','P2Y12','阻断 ADP 介导的血小板激活。');
  family('维生素 K 拮抗剂','VKORC1','干扰维生素 K 循环，影响多种凝血因子的活化。');
  family('直接 Xa 因子抑制剂','凝血因子 Xa','直接抑制活化凝血因子 X，减少凝血酶生成。');
  const diabetes=msd+'endocrine-and-metabolic-disorders/diabetes-mellitus-and-hypoglycemia/type-2-diabetes-mellitus';
  family('DPP-4 抑制剂','DPP-4','延缓内源性肠促胰素的降解。',diabetes);
  family('SGLT2 抑制剂','SGLT2','减少肾近端小管葡萄糖重吸收。',diabetes);
  family('磺脲类|格列奈类','SUR1','作用于胰岛 β 细胞 ATP 敏感性钾通道，促进胰岛素释放。',diabetes);
  family('噻唑烷二酮类','PPARγ','激活 PPARγ，改善胰岛素敏感性。',diabetes);
  family('双胍类','','减少肝糖输出等，多种机制共同参与。',diabetes);
  family('α-葡萄糖苷酶抑制剂','α-葡萄糖苷酶','延缓肠道碳水化合物的分解。',diabetes);
  const acid=msd+'gastrointestinal-disorders/gastritis-and-peptic-ulcer-disease/medications-for-the-treatment-of-gastric-acidity';
  family('质子泵抑制剂','H⁺/K⁺-ATP酶','酸性环境活化后抑制胃壁细胞质子泵。',acid);
  family('钾竞争性酸阻滞剂','H⁺/K⁺-ATP酶','通过钾竞争性机制抑制胃酸分泌。',acid);
  family('H2 受体拮抗剂','H2','阻断组胺 H2 受体介导的胃酸分泌。',acid);
  family('H1 受体拮抗剂','H1','减弱组胺 H1 受体介导的反应。',allergy);
  family('白三烯受体拮抗剂','CysLT1','阻断半胱氨酰白三烯受体介导的效应。');
  family('β2 受体激动剂','β2','激活 β2 肾上腺素受体，舒张支气管平滑肌。');
  family('季铵型抗胆碱药|M 胆碱受体拮抗剂','M3','拮抗毒蕈碱型乙酰胆碱受体，可影响平滑肌张力。');
  family('糖皮质激素类|吸入性糖皮质激素类','糖皮质激素受体','通过糖皮质激素受体调节基因表达。');
  const nciDict='https://www.cancer.gov/publications/dictionaries/cancer-terms/def/kinase-inhibitor';
  for(const [f,target] of [['EGFR 酪氨酸激酶抑制剂','EGFR'],['BCR-ABL 酪氨酸激酶抑制剂','BCR-ABL'],['ALK 酪氨酸激酶抑制剂','ALK'],['HER 家族激酶抑制剂','HER2'],['BRAF 抑制剂','BRAF'],['MEK 抑制剂','MEK'],['CDK4/6 抑制剂','CDK4/6'],['BTK 抑制剂','BTK'],['VEGFR 抑制剂','VEGFR'],['RET 抑制剂','RET'],['FGFR 抑制剂','FGFR'],['MET 抑制剂','MET'],['TRK 抑制剂','TRK'],['JAK 抑制剂','JAK'],['PI3K 抑制剂','PI3K']])
    family(f,target,'抑制 '+target+' 激酶相关信号。',nciDict);
  specific('imatinib','BCR-ABL|KIT|PDGFRA','抑制 BCR-ABL、KIT 和 PDGFR 等酪氨酸激酶。','https://www.cancer.gov/about-cancer/treatment/drugs/imatinibmesylate');
  specific('asciminib','BCR-ABL','结合 ABL 肉豆蔻酰口袋，变构抑制激酶。');
  specific('crizotinib','ALK|ROS1|MET','抑制 ALK、ROS1 和 MET 等激酶。');
  specific('sorafenib sunitinib regorafenib pazopanib','VEGFR|KIT|PDGFRA','抑制多种酪氨酸激酶信号，包括血管生成相关通路。');
  specific('lenvatinib axitinib cabozantinib vandetanib anlotinib','VEGFR','抑制 VEGF 受体等激酶的信号。');
  family('PARP 抑制剂','PARP','抑制 PARP 介导的 DNA 损伤应答。');
  family('KRAS G12C 抑制剂','KRAS G12C','靶向突变型 KRAS G12C，干扰下游信号。');
  family('紫杉烷类','微管蛋白','稳定微管，干扰正常的微管动态变化。');
  family('蒽环类|鬼臼毒素衍生物','拓扑异构酶 II','干扰拓扑异构酶 II 相关的 DNA 复接过程。');
  family('喜树碱类','拓扑异构酶 I','稳定拓扑异构酶 I 与 DNA 的切割复合物。');
  family('氮芥类|烷化剂','DNA','通过烷化反应引起 DNA 损伤。');
  family('免疫调节剂','CRBN','结合 cereblon，改变特定蛋白的降解。');
  family('芳香化酶抑制剂','CYP19A1','抑制芳香化酶，减少雌激素合成。');
  family('选择性雌激素受体调节剂','ER','对雌激素受体的调节具有组织选择性。');
  family('雄激素受体拮抗剂','AR','阻断雄激素受体信号。');
  const pd=msd+'neurologic-disorders/movement-and-cerebellar-disorders/parkinson-disease';
  family('多巴胺受体激动剂','D2','激活多巴胺 D2 样受体。',pd);
  family('多巴胺前体','','可转化为多巴胺。',pd);
  family('多巴脱羧酶抑制剂','AADC','抑制左旋多巴在外周脱羧。',pd);
  family('COMT 抑制剂','COMT','抑制儿茶酚氧位甲基转移酶。',pd);
  family('MAO-B 抑制剂','MAO-B','抑制单胺氧化酶 B，减少多巴胺分解。',pd);
  family('胆碱酯酶抑制剂','AChE','抑制乙酰胆碱水解。');
  const psych=msd+'psychiatric-disorders/mood-disorders/medications-for-treatment-of-depression';
  family('SSRI 类抗抑郁药','SERT','抑制血清素再摄取。',psych);
  family('SNRI 类抗抑郁药','SERT|NET','抑制血清素和去甲肾上腺素再摄取。',psych);
  family('三环类抗抑郁药','SERT|NET','影响单胺递质再摄取，各药选择性不同。',psych);
  family('典型抗精神病药','D2','阻断多巴胺 D2 受体。');
  family('非典型抗精神病药','D2','调节多巴胺 D2 受体信号，部分品种为部分激动剂。');
  family('曲普坦类','5-HT1B|5-HT1D','激动部分血清素受体，调节三叉神经血管通路。');
  specific('carbamazepine oxcarbazepine phenytoin lamotrigine lacosamide','电压门控钠通道','调节神经元钠通道，抑制异常重复放电。');
  specific('levetiracetam brivaracetam','SV2A','结合突触囊泡蛋白 SV2A，调节递质释放。');
  family('局部麻醉药','电压门控钠通道','阻断神经冲动的产生和传导。');
  family('芳基丙酸类|苯乙酸衍生物|吲哚乙酸衍生物|昔康类|芬那酸类|茚乙酸衍生物|吡喃并吲哚乙酸类|丙酸类|非甾体抗炎药|眼用非甾体抗炎药','COX-1|COX-2','抑制环氧合酶，减少前列腺素合成。不同品种选择性有别。');
  family('昔布类','COX-2','选择性抑制 COX-2，减少前列腺素合成。');
  specific('aspirin','COX-1|COX-2','通过乙酰化不可逆抑制环氧合酶。');
  family('黄嘌呤氧化酶抑制剂','黄嘌呤氧化酶','抑制嘌呤分解过程中尿酸的生成。',msd+'musculoskeletal-and-connective-tissue-disorders/crystal-induced-arthritides/gout');
  family('促尿酸排泄剂','URAT1','影响肾小管尿酸重吸收。');
  family('双膦酸盐类','FDPS','含氮双膦酸盐抑制法尼基焦磷酸合成酶，影响破骨细胞。');
  family('碳酸酐酶抑制剂','碳酸酐酶','减少碳酸氢根生成，影响房水分泌等过程。',msd+'eye-disorders/glaucoma/primary-open-angle-glaucoma');
  family('甲状腺激素类','甲状腺激素受体','调节甲状腺激素受体介导的转录。');
  specific('methimazole propylthiouracil','TPO','抑制甲状腺过氧化物酶参与的激素合成。');
  for(const [f,t] of [['5α-还原酶抑制剂','5α-还原酶'],['直接凝血酶抑制剂','凝血酶'],['5-HT3 受体拮抗剂','5-HT3'],['多巴胺 D2 受体拮抗剂','D2'],['5-HT4 受体激动剂','5-HT4'],['NK1 受体拮抗剂','NK1'],['NMDA 受体拮抗剂','NMDA'],['脂肪酶抑制剂','胃肠脂肪酶'],['PDE3 抑制剂','PDE3'],['PDE4 抑制剂','PDE4'],['PDE5 抑制剂','PDE5'],['β3 受体激动剂','β3'],['α2 受体激动剂','α2'],['CYP17 抑制剂','CYP17A1'],['HDAC 抑制剂','HDAC'],['CCR5 受体拮抗剂','CCR5'],['3CL 蛋白酶抑制剂','3CL 蛋白酶'],['CGRP 受体拮抗剂','CGRP 受体'],['加压素 V2 受体拮抗剂','V2'],['5-HT1A 受体部分激动剂','5-HT1A']])
    family(f,t,f+'。');
  specific('fingolimod','S1P 受体','活性磷酸化产物调节 S1P 受体，影响淋巴细胞迁移。');
  specific('leflunomide teriflunomide','DHODH','通过特立氟胺抑制二氢乳清酸脱氢酶，影响嘧啶从头合成。');
  specific('risperidone olanzapine paliperidone','D2|5-HT2A','拮抗多巴胺 D2 和血清素 5-HT2A 受体。');
  specific('colchicine','微管蛋白','结合微管蛋白，影响微管组装。');
  family('苯并咪唑类','微管蛋白','干扰寄生虫的微管组装。');
  family('雌激素类','ER','激活雌激素受体。');
  family('雄激素类','AR','激活雄激素受体。');
  family('孕激素类','PR','作用于孕激素受体。');
  family('孕激素受体调节剂','PR','调节孕激素受体信号。');
  family('盐皮质激素类','MR','激活盐皮质激素受体。');
  family('内皮素受体拮抗剂','内皮素受体','拮抗内皮素受体介导的信号。');
  family('维生素 D 类似物','VDR','活性形式调节维生素 D 受体介导的转录。');
  family('褪黑素受体激动剂','MT1|MT2','激动褪黑素受体。');
  family('α2δ 亚基配体','α2δ','结合电压门控钙通道的 α2δ 辅助亚基。');
  family('散瞳药','M 受体','阻断毒蕈碱型乙酰胆碱受体。');
  family('毛果芸香碱类','M 受体','激动毒蕈碱型乙酰胆碱受体。');
  family('拟钙剂','CaSR','增强钙敏感受体对细胞外钙的反应。');
  family('If 电流抑制剂','HCN','抑制窦房结起搏电流。');
  function drugProfile(r){
    const en=r.lookupName||r.en.toLowerCase(),d=byName.get(en)||{},f=byFamily.get(r.family)||{};
    const sources=[...(d.sources||[])],url=d.url||f.url;
    if(url)sources.push({title:d.spectrum?'抗菌药分类':'药理资料',url});
    // Link to the ingredient lookup explicitly, never imply a particular product label was reviewed.
    sources.push({title:'DailyMed 检索',url:'https://dailymed.nlm.nih.gov/dailymed/search.cfm?query='+encodeURIComponent(en)});
    return {diseases:d.diseases||[],targets:d.targets||f.targets||[],generation:d.generation||'',
            spectrum:d.spectrum||[],mechanism:d.mechanism||f.mechanism||'',sources};
  }
  return {diseaseList:topics,drugProfile};
})();
