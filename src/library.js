'use strict';
const records={}, groups={aa:[],extra:[],group:[],drug:[]};
function add(kind, key, obj){records[key]={kind,key,...obj};groups[kind].push(key)}
const classes={acid:'酸性',base:'碱性',polar:'极性',alk:'非极性',aro:'芳香族'};
// Side-chain pKa: doi:10.1110/ps.051840806 (D E H K C Y), doi:10.1002/pro.2647 (R).
// Kyte–Doolittle (kd) values verified against Biopython 1.85, ProtParamData.kd.
// Copyright 2003 Yair Benita. All rights reserved.
// Copyright (c) 1999-2024, The Biopython Contributors. All rights reserved.
// BSD-3-Clause applies to that column. Retain docs/chemistry-sources.md.
for(const [key,tri,cn,en,pka,kd,type,feature,related] of [
['D','Asp','天冬氨酸','Aspartate',3.67,-3.5,'acid','羧基','coo E N'],
['E','Glu','谷氨酸','Glutamate',4.25,-3.5,'acid','羧基','coo D Q'],
['H','His','组氨酸','Histidine',6.54,-3.2,'base','咪唑环','imi azm'],
['K','Lys','赖氨酸','Lysine',10.40,-3.9,'base','ε-氨基','R H'],
['R','Arg','精氨酸','Arginine',13.8,-4.5,'base','胍基','ibu K'],
['S','Ser','丝氨酸','Serine',null,-0.8,'polar','伯醇','T C'],
['T','Thr','苏氨酸','Threonine',null,-0.7,'polar','仲醇','S V'],
['C','Cys','半胱氨酸','Cysteine',8.55,2.5,'polar','巯基','S M'],
['N','Asn','天冬酰胺','Asparagine',null,-3.5,'polar','酰胺基','amd Q D'],
['Q','Gln','谷氨酰胺','Glutamine',null,-3.5,'polar','酰胺基','amd N E'],
['G','Gly','甘氨酸','Glycine',null,-0.4,'alk','侧链为氢','A P'],
['A','Ala','丙氨酸','Alanine',null,1.8,'alk','甲基','G V'],
['V','Val','缬氨酸','Valine',null,4.2,'alk','异丙基','L I'],
['L','Leu','亮氨酸','Leucine',null,3.8,'alk','异丁基','I V'],
['I','Ile','异亮氨酸','Isoleucine',null,4.5,'alk','仲丁基','L V'],
['P','Pro','脯氨酸','Proline',null,-1.6,'alk','吡咯烷环','G A'],
['M','Met','甲硫氨酸','Methionine',null,1.9,'alk','硫醚','C L'],
['F','Phe','苯丙氨酸','Phenylalanine',null,2.8,'aro','苯环','Y W'],
['Y','Tyr','酪氨酸','Tyrosine',9.84,-1.3,'aro','酚羟基','ibu F W'],
['W','Trp','色氨酸','Tryptophan',null,-0.9,'aro','吲哚环','F Y']
]) add('aa',key,{tri,cn,en,pka,kd,type,feature,related,extra:({D:'Aspartic acid',E:'Glutamic acid',M:'蛋氨酸',H:'HID HIE HIP'})[key]||''});
// These are subdivisions of the same reference shelf, not separate top-level tools.
// Each extended residue uses its PubChem CID as a link. At build time the
// formula, mass, model and drawing come from local molecular definitions.
const families={
  peptide:['orn','cit','dap','dab','hyp','abu','nva','nle','cha','hph','phg','sar','bal','gab','ahx'],
  modified:['f4f','f4cl','f4br','f4cn','f4me','nma','aib','tle'],
  mirror:['dal','dse','dth','dpr','dva','dle','dil','dly','dgl','dph','dty','dtr']
};
for(const [key,tri,prefix,base,en,feature,parent,cid,extra] of [
['orn','Orn','L-','鸟氨酸','L-Ornithine','δ-氨基','K',6262,'Ornithine 鸟氨酸'],
['cit','Cit','L-','瓜氨酸','L-Citrulline','脲基','R',9750,'Citrulline 瓜氨酸'],
['dap','Dap','2,3-二氨','基丙酸','L-2,3-Diaminopropionic acid','β-氨基','K',97328,'Dapa L-Dap 二氨基丙酸'],
['dab','Dab','2,4-二氨','基丁酸','L-2,4-Diaminobutyric acid','γ-氨基','K',134490,'Daba L-Dab 二氨基丁酸'],
['hyp','Hyp','反式-4-','羟脯氨酸','trans-4-Hydroxy-L-proline','4-羟基','P',5810,'4-Hyp 4Hyp hydroxyproline 羟脯氨酸 羟基脯氨酸'],
['abu','Abu','2-氨基','丁酸','L-2-Aminobutyric acid','乙基','A',80283,'L-Abu α-Abu α-氨基丁酸'],
['nva','Nva','L-','正缬氨酸','L-Norvaline','正丙基','V',65098,'Norvaline 正缬氨酸'],
['nle','Nle','L-','正亮氨酸','L-Norleucine','正丁基','L',21236,'Norleucine 正亮氨酸'],
['cha','Cha','环己基','丙氨酸','L-Cyclohexylalanine','环己基甲基','F',712421,'cyclohexylalanine β-环己基丙氨酸'],
['hph','hPhe','高','苯丙氨酸','L-Homophenylalanine','苯乙基','F',2724505,'homophenylalanine homoPhe Hph'],
['phg','Phg','L-','苯甘氨酸','L-Phenylglycine','苯基','F',99291,'phenylglycine 苯甘氨酸'],
['sar','Sar','肌','氨酸','Sarcosine','N-甲基化','G',1088,'N-Me-Gly NMeGly N-甲基甘氨酸 N-methylglycine'],
['bal','β-Ala','β-','丙氨酸','β-Alanine','β-氨基酸','A',239,'bAla beta-Ala beta-alanine β丙氨酸 3-氨基丙酸'],
['gab','GABA','γ-氨基','丁酸','γ-Aminobutyric acid','γ-氨基酸','A',119,'gamma-aminobutyric γ氨基丁酸 4-氨基丁酸'],
['ahx','Ahx','6-氨基','己酸','6-Aminohexanoic acid','ε-氨基酸','G',564,'Aca 6-Ahx aminocaproic ε-氨基己酸 氨基己酸'],
['f4f','4-F-Phe','对氟','苯丙氨酸','4-Fluoro-L-phenylalanine','对位氟','F',716312,'4FPhe Phe(4-F) p-F-Phe 对氟-L-苯丙氨酸'],
['f4cl','4-Cl-Phe','对氯','苯丙氨酸','4-Chloro-L-phenylalanine','对位氯','F',736190,'4ClPhe Phe(4-Cl) p-Cl-Phe 对氯-L-苯丙氨酸'],
['f4br','4-Br-Phe','对溴','苯丙氨酸','4-Bromo-L-phenylalanine','对位溴','F',671214,'4BrPhe Phe(4-Br) p-Br-Phe 对溴-L-苯丙氨酸'],
['f4me','4-Me-Phe','对甲基','苯丙氨酸','4-Methyl-L-phenylalanine','对位甲基','F',151513,'4MePhe Phe(4-Me) p-Me-Phe 对甲基-L-苯丙氨酸'],
['f4cn','4-CN-Phe','对氰基','苯丙氨酸','4-Cyano-L-phenylalanine','对位氰基','F',1501865,'4CNPhe Phe(4-CN) p-CN-Phe 对氰基-L-苯丙氨酸'],
['dph','D-Phe','D-','苯丙氨酸','D-Phenylalanine','苯环','F',71567,'DPhe D型苯丙氨酸'],
['dal','D-Ala','D-','丙氨酸','D-Alanine','甲基','A',71080,'DAla D型丙氨酸'],
['dse','D-Ser','D-','丝氨酸','D-Serine','伯醇','S',71077,'DSer D型丝氨酸'],
['dth','D-Thr','D-','苏氨酸','D-Threonine','仲醇','T',69435,'DThr D型苏氨酸'],
['dva','D-Val','D-','缬氨酸','D-Valine','异丙基','V',71563,'DVal D型缬氨酸'],
['dle','D-Leu','D-','亮氨酸','D-Leucine','异丁基','L',439524,'DLeu D型亮氨酸'],
['dil','D-Ile','D-','异亮氨酸','D-Isoleucine','仲丁基','I',76551,'DIle D型异亮氨酸'],
['dly','D-Lys','D-','赖氨酸','D-Lysine','ε-氨基','K',57449,'DLys D型赖氨酸'],
['dgl','D-Glu','D-','谷氨酸','D-Glutamic acid','羧基','E',23327,'DGlu D型谷氨酸 D-glutamate'],
['dtr','D-Trp','D-','色氨酸','D-Tryptophan','吲哚环','W',9060,'DTrp D型色氨酸'],
['dty','D-Tyr','D-','酪氨酸','D-Tyrosine','酚羟基','Y',71098,'DTyr D型酪氨酸'],
['dpr','D-Pro','D-','脯氨酸','D-Proline','吡咯烷环','P',8988,'DPro D型脯氨酸'],
['nma','N-Me-Ala','N-甲基','丙氨酸','N-Methyl-L-alanine','N-甲基化','A',5288725,'NMeAla MeAla N-甲基-L-丙氨酸'],
['aib','Aib','α-氨基','异丁酸','α-Aminoisobutyric acid','α,α-二甲基','A',6119,'氨基异丁酸 2-氨基异丁酸 2-aminoisobutyric alpha-aminoisobutyric'],
['tle','Tle','L-叔','亮氨酸','L-tert-Leucine','叔丁基','L',164608,'叔亮氨酸 tLeu tert-Leucine']
]){
  const family=Object.keys(families).find(f=>families[f].includes(key));
  const stereo=({hyp:'2S,4R',dil:'2R,3R',dth:'2R,3S'})[key]||
    (['aib','bal','gab','sar','ahx'].includes(key)?'无手性':family==='mirror'?'D (R)':'L (S)');
  const type=({cit:'polar',hyp:'polar',cha:'alk'})[key]||records[parent].type;
  add('extra',key,{kind:'aa',family,nonstandard:true,tri,cn:prefix+base,prefix,base,en,feature,parent,cid,extra,
    type,stereo,pka:null,kd:null});
}
for(const [key,cn,en,models,texts,related] of [
['imi','咪唑','Imidazole',['中性咪唑','咪唑鎓'],['两个环氮分工不同。带氢的氮可给出氢键，另一个氮可接受氢键或参与金属配位。','质子化后，两个氮都带氢。环上不再有可接受氢键的氮。'],'H azm'],
['coo','羧酸','Carboxylic acid',['乙酸','乙酸根'],['羰基氧可接受氢键，羟基可给出氢键。','负电荷分散在两个氧上，可与带正电的侧链形成盐桥。'],'D E ibu'],
['amd','酰胺','Amide',['乙酰胺','N,N-二甲基乙酰胺'],['羰基氧可接受氢键，酰胺氮上的氢可给出氢键。酰胺氮通常不作受体。','两个 N–H 都被甲基取代，供氢位点消失。羰基氧仍可接受氢键。'],'N Q sti'],
['sul','磺酰胺','Sulfonamide',['甲磺酰胺','去质子化态'],['两个磺酰氧可接受氢键，N–H 可给出氢键。取代基会影响解离平衡。','在乙酰唑胺与人碳酸酐酶 II 的复合物中，去质子化的磺酰胺氮直接与锌配位。'],'azm H'],
['pyr','吡啶','Pyridine',['吡啶','吡啶鎓'],['环氮的孤对电子可接受氢键。','质子化后的环氮带正电，N–H 可给出氢键，氮不再是氢键受体。'],'sti imi'],
['amn','叔胺','Tertiary amine',['三甲胺','三甲基铵'],['中性叔胺的氮可接受氢键，没有 N–H 供氢位点。','质子化形成铵离子后，N–H 可给出氢键，氮不再是氢键受体。'],'sti pyr']
])add('group',key,{cn,en,models,texts,related,extra:models.join(' ')});
for(const [key,cn,en,lig,pdb,target,note,related,extra] of [
['azm','乙酰唑胺','Acetazolamide','AZM','4G0C','人碳酸酐酶 II','His94、His96 和 His119 与锌配位。中子结构显示，乙酰唑胺去质子化的磺酰胺氮也与同一锌离子配位。','sul H amd','CA2 hCAII CA II 碳酸酐酶 Zn 锌'],
['ibu','布洛芬','(S)-Ibuprofen','IBP','4PH9','小鼠 COX-2','共结晶使用了消旋布洛芬，结构中只观察到 S 构型。通道入口的 Arg120 和 Tyr355 参与结合。','coo R Y','ibuprofen S-ibuprofen COX2 环氧合酶'],
['sti','伊马替尼','Imatinib','STI','1IEP','小鼠 c-Abl 激酶域','伊马替尼结合时，激酶的活化环处于特定的非活性构象。图示为游离碱。','pyr amd amn','STI-571 STI571 ABL1 Gleevec 格列卫']
]) add('drug',key,{cn,en,lig,pdb,target,note,related,extra});
