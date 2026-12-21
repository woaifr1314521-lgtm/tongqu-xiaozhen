/* 童趣小镇 3.7.7 子任务B：NPC 色彩与多样化修复补丁（可集成、幂等、无新资产）
 *
 * 根因（3.7.6 tongqu35-characters 的 NPC 模型池 buildModel）：
 *  Meshy 男女模型本身是带 baseColorTexture 贴图 + TEXCOORD_0 UV 的彩色模型，
 *  但模型池 buildModel 只读 POSITION/NORMAL/JOINTS/WEIGHTS，丢弃 UV 与贴图，
 *  材质只剩一个近白的 pastel tint；3.7.6 又把整身 material.color 染成单一
 *  职业色（脸/头发/衣服同色），所以 NPC 看起来是石灰色/单色雕像、都长一样。
 *  模型池只有男女 2 个模型轮流克隆，无职业服装/道具/个体差异。
 *
 * 本补丁（不改原池逻辑，叠加运行）：
 *  1) 给池中克隆补回 UV + 贴图，并按个体生成贴图变体（肤色/发色/下装色重染）；
 *  2) 按锚点 id 识别职业/场景，叠加合并几何的制服/帽子/发型/脸部配件/手持道具
 *     （22 种明显区别，见 ROLES），克隆被池子改派给别的 NPC 时自动换装；
 *  3) 个体差异：肤色、发色、发型、眼镜/胡子/腮红、身高、体型由锚点名确定性生成；
 *  4) 名字牌：缩小、按距离淡出、只显示最近若干个并错层，避免满屏重叠；
 *  5) 性能：装扮每人 3 个合并网格（头/躯干/道具）+ 身体 1 个；贴图变体 512px
 *     懒生成并缓存（上限 24）；扫描 4Hz，逐帧只做 ≤16 个克隆的缩放/染色。
 *
 * 集成：把本文件放到 site 根目录，在 english/hanzi/japanese.html 的 </body> 前加
 *  <script src="tongqu377-npc.js"></script>（或运行 apply_patch.py 自动完成）。
 *  依赖：THREE、scene、town、hero 全局量与 meshy-model.js / meshy-boy-model.js
 *  （原游戏已按需加载，本补丁会等它们就绪；缺失时静默跳过、不报错挡游戏）。
 *  调试：window.TONGQU_NPC377.state() / .roles() / .makePreviewFigure(roleId, seed)
 */
(function () {
'use strict';

/* ================= 职业/场景装扮定义（22 种） =================
 * top 上衣色 accent 点缀色 lower 下装色 hat 帽型 prop 手持道具
 * extra: coat长外套 apron围裙 vest马甲 skirt裙子 cross红十字 badge徽章
 *        stripes反光条 scarf围巾 tie领带 backpack书包/背包 belt腰带 bowtie领结
 *        overalls背带裤 reflective反光背心
 */
var ROLES = {
  doctor:   {name:'医生',     top:0xffffff, accent:0x2f9e8f, lower:0x3b6ea5, hat:'none',     prop:'stethoscope', extra:['coat','cross','badge'], height:1.02, body:1.0},
  nurse:    {name:'护士',     top:0xffd6e7, accent:0xffffff, lower:0xffffff, hat:'nurse',    prop:'thermometer', extra:['skirt','cross','apron'], height:0.99, body:0.95},
  police:   {name:'警察',     top:0x1c4f9c, accent:0xffd43b, lower:0x163a73, hat:'police',   prop:'whistle',     extra:['badge','belt','tie'],    height:1.05, body:1.06},
  traffic:  {name:'交警',     top:0xb6f09c, accent:0x1c4f9c, lower:0x163a73, hat:'police',   prop:'baton',       extra:['reflective','badge'],    height:1.04, body:1.02},
  fire:     {name:'消防员',   top:0xd93a2b, accent:0xffd43b, lower:0x8c2b1f, hat:'fire',     prop:'extinguisher',extra:['coat','stripes','belt'], height:1.05, body:1.1},
  teacher:  {name:'老师',     top:0x7b5ea7, accent:0xffe3ec, lower:0x4a3a6b, hat:'bun',      prop:'book',        extra:['skirt','scarf','glasses'],height:1.0, body:0.96},
  chef:     {name:'厨师',     top:0xffffff, accent:0xe8590c, lower:0x495057, hat:'chef',     prop:'ladle',       extra:['apron','scarf'],         height:1.0,  body:1.12},
  clerk:    {name:'店员',     top:0x37b24d, accent:0xfff3bf, lower:0x2b6a3e, hat:'visor',    prop:'basket',      extra:['apron','badge'],         height:0.98, body:0.97},
  boss:     {name:'老板',     top:0xff922b, accent:0x7048e8, lower:0x5f3dc4, hat:'none',     prop:'calculator',  extra:['vest','bowtie'],         height:1.0,  body:1.05},
  farmer:   {name:'农民',     top:0x94d82d, accent:0xffe8cc, lower:0x5c7c3a, hat:'straw',    prop:'basket',      extra:['overalls','scarf'],      height:0.99, body:1.04},
  elderM:   {name:'老爷爷',   top:0x8a6d4b, accent:0xd9c7a7, lower:0x5d4a33, hat:'flatcap',  prop:'cane',        extra:['vest','glasses','beard'], height:0.93, body:0.98},
  elderF:   {name:'老奶奶',   top:0xc2255c, accent:0xffd6e7, lower:0x862e4d, hat:'greybun',  prop:'basket',      extra:['skirt','scarf','glasses'],height:0.92, body:1.0},
  kidM:     {name:'小男孩',   top:0xffd43b, accent:0x1971c2, lower:0x1971c2, hat:'cap',      prop:'ball',        extra:['backpack'],              height:0.9,  body:0.92},
  kidF:     {name:'小女孩',   top:0xff8fab, accent:0xffffff, lower:0xff5d8f, hat:'bow',      prop:'ball',        extra:['skirt','backpack'],      height:0.9,  body:0.9},
  studentM: {name:'男学生',   top:0x4dabf7, accent:0xffffff, lower:0x1864ab, hat:'cap',      prop:'book',        extra:['backpack','scarf'],      height:0.94, body:0.94},
  studentF: {name:'女学生',   top:0xffc2dd, accent:0x7048e8, lower:0x7048e8, hat:'ponytail', prop:'book',        extra:['skirt','backpack'],      height:0.94, body:0.92},
  tourist:  {name:'游客',     top:0xb197fc, accent:0xffd43b, lower:0x5f3dc4, hat:'sunhat',   prop:'camera',      extra:['backpack','glasses'],    height:1.0,  body:1.0},
  cleaner:  {name:'清洁工',   top:0x12b5a5, accent:0xffd43b, lower:0x0b7a6e, hat:'cap',      prop:'broom',       extra:['reflective','apron'],    height:0.98, body:1.0},
  courier:  {name:'快递员',   top:0x22b8cf, accent:0xff922b, lower:0x146b7a, hat:'cap',      prop:'package',     extra:['vest','backpack'],       height:1.01, body:0.98},
  driver:   {name:'司机',     top:0x3b5bdb, accent:0xa5d8ff, lower:0x2b3a67, hat:'drivercap',prop:'wheel',       extra:['tie','badge'],           height:1.0,  body:1.06},
  residentF:{name:'居民阿姨', top:0xff6b9d, accent:0xffe3ec, lower:0xa61e4d, hat:'bun',      prop:'shoppingbag', extra:['skirt','scarf'],         height:0.98, body:1.02},
  customer: {name:'顾客',     top:0x66d9e8, accent:0xfff3bf, lower:0x1971c2, hat:'none',     prop:'shoppingbag', extra:[],                        height:1.0,  body:1.0}
};
/* 顾客/居民按种子换整套配色，避免同店三个顾客一个样 */
var CUSTOMER_PALETTES = [
  [0x66d9e8,0x1971c2],[0xffd43b,0xe8590c],[0x95d5b2,0x2b6a3e],[0xffa8a8,0xc2255c],
  [0xb197fc,0x5f3dc4],[0xffc078,0x8a5a2b],[0x63e6be,0x0b7a6e],[0xf783ac,0x862e4d]
];
/* 个体变体：肤色乘子 / 发色 / 脸部配件（确定性按锚点名取） */
var PERSONS = [
  {skin:[1.00,0.98,0.95], hair:0x2b2118, face:'none'},
  {skin:[1.00,0.90,0.80], hair:0x14100c, face:'glasses'},
  {skin:[0.94,0.80,0.68], hair:0x7a4a26, face:'cheeks'},
  {skin:[0.86,0.68,0.54], hair:0x1d1712, face:'mustache'},
  {skin:[1.02,0.95,0.88], hair:0x9a6a35, face:'cheeks'},
  {skin:[0.90,0.74,0.60], hair:0x5a3d24, face:'glasses'},
  {skin:[0.78,0.60,0.47], hair:0x241a12, face:'none'},
  {skin:[1.00,0.93,0.85], hair:0xb07a3f, face:'cheeks'}
];
function hashStr(s){var h=2166136261;for(var i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619)}return (h>>>0)}
function personFor(seed){return PERSONS[hashStr(seed)%PERSONS.length]}
function heightJitter(seed){return 0.96+(hashStr(seed+'h')%9)*0.01}   /* 0.96–1.04 */
function bodyJitter(seed){return 0.94+(hashStr(seed+'b')%11)*0.012}  /* 0.94–1.06 */

/* 锚点 id -> 职业。覆盖 3.7.6 全部 NPC 来源：
 * tongqu36-npc DEFS、tongqu36-life 的 boss_/clerk_/cust_/driver_<route> */
function roleForAnchor(name){
  var id=String(name||'').replace(/^tqNpc36_/,'').replace(/^tqLifeNpc36_/,'');
  var shop=id.match(/^(boss|clerk|cust)_([a-z]+)\d*$/);
  if(shop){
    if(shop[1]==='cust')return 'customer';
    if(shop[2]==='restaurant')return shop[1]==='boss'?'chef':'clerk';
    if(shop[2]==='farmshop')return shop[1]==='boss'?'farmer':'clerk';
    return shop[1]==='boss'?'boss':'clerk';
  }
  var drv=id.match(/^driver_([a-z]+)$/);
  if(drv){
    return {police:'traffic',fire:'fire',ambulance:'nurse',garbage:'cleaner',
            sprinkler:'cleaner',tricycle:'courier',bus:'driver',schoolbus:'driver',
            truck:'driver',taxi:'driver'}[drv[1]]||'driver';
  }
  return {police:'police',resident:'residentF',resident2:'elderF',kid:'kidM',kid2:'kidF',
    elder:'elderM',tourist:'tourist',cleaner:'cleaner',courier:'courier',driver:'driver',
    clerk:'clerk',teacher:'teacher',student:'studentM',student2:'studentF',
    doctor:'doctor',farmer:'farmer',nurse:'nurse',fire:'fire',chef:'chef'}[id]||null;
}
if(typeof module!=='undefined'&&module.exports){
  module.exports={ROLES:ROLES,PERSONS:PERSONS,roleForAnchor:roleForAnchor,
    hashStr:hashStr,personFor:personFor,CUSTOMER_PALETTES:CUSTOMER_PALETTES};
  return;
}
if(typeof THREE==='undefined')return;

/* ================= GLB 贴图/UV 提取（只解析一次） ================= */
var modelData={}; /* gender -> {uv:Float32Array, imgBlob, verts, json, bin} */
function b64buf(s){var bin=atob(s),u=new Uint8Array(bin.length);
  for(var i=0;i<bin.length;i++)u[i]=bin.charCodeAt(i);return u.buffer}
function parseGLB(buf){var dv=new DataView(buf),off=12,json=null,bin=null;
  while(off<buf.byteLength){var len=dv.getUint32(off,true),type=dv.getUint32(off+4,true);
    var chunk=buf.slice(off+8,off+8+len);
    if(type===0x4E4F534A)json=JSON.parse(new TextDecoder().decode(chunk));
    else if(type===0x004E4942)bin=chunk;off+=8+len}
  return{json:json,bin:bin}}
function accData(g,bin,idx){var a=g.accessors[idx],bv=g.bufferViews[a.bufferView];
  var comp={5120:Int8Array,5121:Uint8Array,5122:Int16Array,5123:Uint16Array,
    5125:Uint32Array,5126:Float32Array}[a.componentType];
  var ncomp={SCALAR:1,VEC2:2,VEC3:3,VEC4:4,MAT4:16}[a.type];
  var start=(bv.byteOffset||0)+(a.byteOffset||0);
  if(bv.byteStride&&bv.byteStride!==comp.BYTES_PER_ELEMENT*ncomp){
    var out=new comp(a.count*ncomp),src=new comp(bin,start);
    var stride=bv.byteStride/comp.BYTES_PER_ELEMENT;
    for(var i=0;i<a.count;i++)for(var j=0;j<ncomp;j++)out[i*ncomp+j]=src[i*stride+j];
    return{data:out,count:a.count,itemSize:ncomp}}
  return{data:new comp(bin,start,a.count*ncomp),count:a.count,itemSize:ncomp}}
function loadModelData(gender){
  if(modelData[gender])return modelData[gender];
  var b64=gender==='boy'?window.TONGQU_MESHY_BOY_GLB_B64:window.TONGQU_MESHY_GLB_B64;
  if(!b64)return null;
  try{
    var parsed=parseGLB(b64buf(b64)),g=parsed.json,bin=parsed.bin;
    var prim=g.meshes[0].primitives[0];
    var uv=accData(g,bin,prim.attributes.TEXCOORD_0);
    var mat=g.materials[prim.material||0]||{};
    var texIdx=mat.pbrMetallicRoughness&&mat.pbrMetallicRoughness.baseColorTexture
      ?mat.pbrMetallicRoughness.baseColorTexture.index:0;
    var img=g.images[g.textures[texIdx].source],bv=g.bufferViews[img.bufferView];
    var bytes=new Uint8Array(bin,bv.byteOffset||0,bv.byteLength);
    var d={uv:new Float32Array(uv.data),
      verts:g.accessors[prim.attributes.POSITION].count,
      imgBlob:new Blob([bytes],{type:img.mimeType||'image/jpeg'}),
      json:g,bin:bin,imgPromise:null};
    modelData[gender]=d;return d;
  }catch(e){return null}
}
function baseImage(gender){
  var d=loadModelData(gender);if(!d)return Promise.reject(new Error('no model'));
  if(!d.imgPromise)d.imgPromise=new Promise(function(res,rej){
    var url=URL.createObjectURL(d.imgBlob),im=new Image();
    im.onload=function(){URL.revokeObjectURL(url);res(im)};
    im.onerror=function(e){URL.revokeObjectURL(url);rej(e)};
    im.src=url;});
  return d.imgPromise;
}
/* ---- 贴图变体：肤色 / 发色（女孩黄发、男孩黑发）/ 下装色重染，512px 缓存 ---- */
var texCache=new Map(),TEX_MAX=24;
function hexRGB(h){return[(h>>16)&255,(h>>8)&255,h&255]}
function variantTexture(gender,person,lowerColor){
  var key=gender+'|'+person.hair+'|'+person.skin.join(',')+'|'+lowerColor;
  if(texCache.has(key)){var v=texCache.get(key);texCache.delete(key);texCache.set(key,v);return v}
  var p=baseImage(gender).then(function(im){
    var S=512,cv=document.createElement('canvas');cv.width=cv.height=S;
    var q=cv.getContext('2d');q.drawImage(im,0,0,S,S);
    var id=q.getImageData(0,0,S,S),px=id.data;
    var hair=hexRGB(person.hair),lower=hexRGB(lowerColor),sk=person.skin;
    for(var i=0;i<px.length;i+=4){
      var r=px[i],g=px[i+1],b=px[i+2],mx=Math.max(r,g,b),mn=Math.min(r,g,b);
      var lum=(r+g+b)/3,shade=Math.max(.5,Math.min(1.18,lum/170));
      if(gender==='girl'&&r>175&&g>145&&b<115&&r-b>85){
        /* 黄发+黄上衣 -> 发色（上衣被制服壳覆盖，袖子成同色长袖） */
        px[i]=hair[0]*shade;px[i+1]=hair[1]*shade;px[i+2]=hair[2]*shade;
      }else if(gender==='girl'&&g>r+14&&g>b+8&&g>85){
        px[i]=lower[0]*shade;px[i+1]=lower[1]*shade;px[i+2]=lower[2]*shade; /* 绿裙->下装色 */
      }else if(gender==='boy'&&b>r+28&&b>105){
        px[i]=lower[0]*shade;px[i+1]=lower[1]*shade;px[i+2]=lower[2]*shade; /* 蓝衣裤->下装色 */
      }else if(r>165&&g>105&&b>75&&r>g&&g>b&&r-b>28&&r-b<115&&(mx-mn)<125){
        px[i]=r*sk[0];px[i+1]=g*sk[1];px[i+2]=b*sk[2]; /* 肤色 */
      }
    }
    q.putImageData(id,0,0);
    var t=new THREE.CanvasTexture(cv);t.flipY=false;
    t.wrapS=t.wrapT=THREE.RepeatWrapping;
    if(THREE.SRGBColorSpace)t.colorSpace=THREE.SRGBColorSpace;
    t.anisotropy=4;return t;
  });
  texCache.set(key,p);
  if(texCache.size>TEX_MAX){var k0=texCache.keys().next().value;
    var old=texCache.get(k0);texCache.delete(k0);
    if(old&&old.then)old.then(function(t){t.dispose&&t.dispose()}).catch(function(){});}
  return p;
}

/* ================= 合并几何装扮 ================= */
var outfitMat=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.62,metalness:0});
function mergeParts(parts){
  var pos=[],nor=[],col=[];
  var m=new THREE.Matrix4(),nm=new THREE.Matrix3(),v=new THREE.Vector3(),nv=new THREE.Vector3();
  parts.forEach(function(p){
    var geo=p.geo.index?p.geo.toNonIndexed():p.geo;
    var e=new THREE.Euler(p.rx||0,p.ry||0,p.rz||0);
    m.compose(new THREE.Vector3(p.x||0,p.y||0,p.z||0),
      new THREE.Quaternion().setFromEuler(e),
      new THREE.Vector3(p.sx||1,p.sy||1,p.sz||1));
    nm.getNormalMatrix(m);
    var pa=geo.attributes.position,na=geo.attributes.normal,c=new THREE.Color(p.color);
    for(var i=0;i<pa.count;i++){
      v.fromBufferAttribute(pa,i).applyMatrix4(m);pos.push(v.x,v.y,v.z);
      nv.fromBufferAttribute(na,i).applyMatrix3(nm).normalize();nor.push(nv.x,nv.y,nv.z);
      col.push(c.r,c.g,c.b);
    }
    if(geo!==p.geo)geo.dispose();
  });
  var g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.BufferAttribute(new Float32Array(pos),3));
  g.setAttribute('normal',new THREE.BufferAttribute(new Float32Array(nor),3));
  g.setAttribute('color',new THREE.BufferAttribute(new Float32Array(col),3));
  var mesh=new THREE.Mesh(g,outfitMat);
  mesh.castShadow=true;mesh.frustumCulled=false;mesh.name='tqNpc377_outfit';
  return mesh;
}
function P(list,geo,color,x,y,z,o){var p={geo:geo,color:color,x:x,y:y,z:z};
  if(o)for(var k in o)p[k]=o[k];list.push(p);return p}
var G={
  sph:function(r){return new THREE.SphereGeometry(r,20,14)},
  cyl:function(rt,rb,h,seg){return new THREE.CylinderGeometry(rt,rb,h,seg||20)},
  box:function(w,h,d){return new THREE.BoxGeometry(w,h,d)},
  torus:function(r,t){return new THREE.TorusGeometry(r,t,10,24)},
  cap:function(r,l){return new THREE.CapsuleGeometry(r,l,6,14)},
  dome:function(r){return new THREE.SphereGeometry(r,22,12,0,Math.PI*2,0,Math.PI*.58)}
};

/* 头部装扮（挂 Head 骨，骨原点约在下巴，头心 local y≈.25，半径≈.30，正面 +Z） */
function headParts(role,person,seed){
  var L=[],hair=person.hair,hat=role.hat;
  var grey=0xd8d8dc;
  if(hat==='police'||hat==='drivercap'){
    P(L,G.dome(.305),hat==='police'?0x163a73:0x2b3a67,0,.30,-.01,{sy:.78});
    P(L,G.cyl(.30,.315,.07),hat==='police'?0x1c4f9c:0x3b5bdb,0,.335,-.01,{sz:.92});
    P(L,G.cyl(.20,.22,.025),0x10243f,0,.315,.27,{sz:.75});           /* 帽檐 */
    P(L,G.cyl(.045,.045,.02),0xffd43b,0,.40,.27,{rx:Math.PI/2});    /* 帽徽 */
  }else if(hat==='fire'){
    P(L,G.dome(.32),0xd93a2b,0,.29,-.01,{sy:.85});
    P(L,G.cyl(.40,.42,.035),0xb02a1e,0,.315,-.03,{sz:.95});         /* 宽帽檐 */
    P(L,G.box(.10,.16,.03),0xffd43b,0,.44,.26,{rx:-.25});           /* 前徽 */
    P(L,G.torus(.315,.022),0xffd43b,0,.345,-.01,{rx:Math.PI/2,sz:.92});
  }else if(hat==='nurse'){
    P(L,G.cyl(.20,.24,.13),0xffffff,0,.50,-.02,{sz:.8,rx:-.12});
    P(L,G.box(.11,.035,.02),0xe03131,0,.51,.165);
    P(L,G.box(.035,.11,.02),0xe03131,0,.51,.165);
  }else if(hat==='chef'){
    P(L,G.cyl(.26,.27,.16),0xffffff,0,.46,-.01,{sz:.9});
    P(L,G.sph(.27),0xffffff,0,.58,-.01,{sy:.72,sz:.9});
  }else if(hat==='straw'||hat==='sunhat'){
    var c=hat==='straw'?0xe8c97a:0xffe3ec;
    P(L,G.cyl(.44,.46,.03),c,0,.36,-.01,{sz:.95});
    P(L,G.dome(.27),c,0,.345,-.01,{sy:.8});
    P(L,G.torus(.275,.03),role.accent,0,.375,-.01,{rx:Math.PI/2});
  }else if(hat==='cap'||hat==='visor'){
    P(L,G.dome(.305),role.top,0,.30,-.01,{sy:.75});
    P(L,G.cyl(.19,.21,.025),role.accent,0,.325,.28,{sz:.8});
  }else if(hat==='flatcap'){
    P(L,G.sph(.30),0x6b5844,0,.40,-.02,{sy:.42,sz:.95});
    P(L,G.cyl(.17,.19,.025),0x5d4a33,0,.345,.27,{sz:.75});
  }else if(hat==='bun'||hat==='greybun'){
    P(L,G.sph(.115),hat==='greybun'?grey:hair,0,.50,-.17);
    P(L,G.torus(.07,.028),role.accent,0,.47,-.13,{rx:.7});
  }else if(hat==='ponytail'){
    P(L,G.cap(.075,.24),hair,0,.24,-.33,{rx:.45});
    P(L,G.sph(.05),role.accent,0,.44,-.24);
  }else if(hat==='bow'){
    P(L,G.sph(.09),0xff5d8f,-.14,.50,.10,{sx:1.4,sy:.7,sz:.55,rz:.4});
    P(L,G.sph(.09),0xff5d8f,.14,.50,.10,{sx:1.4,sy:.7,sz:.55,rz:-.4});
    P(L,G.sph(.05),0xffd43b,0,.50,.13);
  }
  /* 脸部配件：眼镜 / 胡子 / 腮红（职业 extra 或个体 face） */
  var face=role.extra.indexOf('glasses')>=0?'glasses':person.face;
  if(role.extra.indexOf('beard')>=0){
    P(L,G.sph(.125),grey,0,-.03,.185,{sy:1.15,sz:.65});
    P(L,G.cap(.035,.10),grey,0,.13,.285,{rz:Math.PI/2});
  }else if(face==='mustache'){
    P(L,G.cap(.032,.11),hair,0,.125,.29,{rz:Math.PI/2,sy:1,sz:.6});
  }
  if(face==='glasses'){
    [-1,1].forEach(function(s){
      P(L,G.torus(.062,.009),0x343a40,.108*s,.27,.285);
      P(L,G.box(.02,.012,.20),0x343a40,.185*s,.30,.19);
    });
    P(L,G.box(.07,.012,.012),0x343a40,0,.285,.29);
  }
  if(face==='cheeks'){
    [-1,1].forEach(function(s){
      P(L,G.sph(.05),0xffa8b8,.175*s,.155,.245,{sx:1,sy:.75,sz:.35});
    });
  }
  return L;
}
/* 躯干装扮（挂 Spine1 骨，骨原点 model y≈.46，躯干中心 local y≈.02，正面 +Z） */
function torsoParts(role,seed){
  var L=[],top=role.top,acc=role.accent,ex=role.extra;
  var coat=ex.indexOf('coat')>=0;
  P(L,G.cyl(.215,.245,coat?.52:.38,24),top,0,coat?-.06:.02,-.02,{sz:.95}); /* 上衣/长外套壳 */
  P(L,G.sph(.215),top,0,.175,-.02,{sx:1.12,sy:.62,sz:.95});                 /* 肩 */
  P(L,G.torus(.125,.032),acc,0,.215,-.01,{rx:Math.PI/2.15,sz:.85});         /* 领口 */
  if(ex.indexOf('skirt')>=0)
    P(L,G.cyl(.20,.30,.24,24),role.lower,0,-.17,-.03,{sz:.85});
  if(ex.indexOf('apron')>=0){
    P(L,G.box(.24,.30,.03),acc===0xffffff?0xffffff:0xfff8ec,0,-.06,.225,{rx:.10});
    P(L,G.box(.24,.045,.032),acc,0,.07,.235);
    P(L,G.box(.11,.09,.034),acc,0,-.15,.24);                               /* 围裙口袋 */
  }
  if(ex.indexOf('vest')>=0||ex.indexOf('reflective')>=0){
    var vc=ex.indexOf('reflective')>=0?0xd8f26e:acc;
    P(L,G.cyl(.225,.252,.30,24),vc,0,.03,-.02,{sz:.96});
    P(L,G.box(.05,.30,.02),0xf1f3f5,-.085,.03,.225);
    P(L,G.box(.05,.30,.02),0xf1f3f5,.085,.03,.225);
  }
  if(ex.indexOf('overalls')>=0){
    P(L,G.box(.25,.28,.03),role.lower,0,-.07,.22);
    P(L,G.box(.055,.22,.03),role.lower,-.095,.13,.215);
    P(L,G.box(.055,.22,.03),role.lower,.095,.13,.215);
    P(L,G.sph(.028),0xffd43b,-.095,.04,.24);P(L,G.sph(.028),0xffd43b,.095,.04,.24);
  }
  if(ex.indexOf('cross')>=0){
    P(L,G.box(.13,.04,.02),0xe03131,-.085,.10,.235);
    P(L,G.box(.04,.13,.02),0xe03131,-.085,.10,.235);
  }
  if(ex.indexOf('badge')>=0){
    P(L,G.cyl(.042,.042,.018),0xffd43b,.095,.115,.23,{rx:Math.PI/2});
    P(L,G.sph(.02),0xfff3bf,.095,.115,.242);
  }
  if(ex.indexOf('stripes')>=0){
    P(L,G.torus(.252,.026),0xffd43b,0,-.16,-.02,{rx:Math.PI/2,sz:.95});
    P(L,G.torus(.242,.026),0xf1f3f5,0,-.02,-.02,{rx:Math.PI/2,sz:.95});
  }
  if(ex.indexOf('belt')>=0){
    P(L,G.torus(.248,.032),0x2b2118,0,-.13,-.02,{rx:Math.PI/2,sz:.95});
    P(L,G.box(.07,.05,.02),0xffd43b,0,-.13,.235);
  }
  if(ex.indexOf('tie')>=0){
    P(L,G.box(.055,.22,.02),acc===0xffd43b?0xc2255c:acc,0,.06,.235,{rx:.05});
    P(L,G.box(.07,.06,.022),acc===0xffd43b?0xc2255c:acc,0,.185,.225);
  }
  if(ex.indexOf('bowtie')>=0){
    P(L,G.sph(.045),acc,-.055,.20,.22,{sx:1.3,sy:.7,sz:.5,rz:.35});
    P(L,G.sph(.045),acc,.055,.20,.22,{sx:1.3,sy:.7,sz:.5,rz:-.35});
  }
  if(ex.indexOf('scarf')>=0)
    P(L,G.torus(.135,.045),acc,0,.20,-.01,{rx:Math.PI/2.1,sz:.85});
  if(ex.indexOf('backpack')>=0){
    P(L,G.box(.30,.38,.16),acc,0,.0,-.235);
    P(L,G.box(.22,.16,.05),top,0,-.06,-.325);
    P(L,G.torus(.07,.02),acc,0,.23,-.235);
  }
  /* 纽扣排（长外套/制服） */
  if(coat||ex.indexOf('badge')>=0)
    for(var i=0;i<3;i++)P(L,G.sph(.02),acc,0,.08-i*.11,.238);
  return L;
}
/* 手持道具（挂 RightHand 骨；骨局部 +Y 沿手指方向，道具整体下移入掌心） */
function propParts(role){
  var L=[],p=role.prop;
  if(p==='stethoscope'){
    P(L,G.torus(.11,.016),0x343a40,0,.02,.02,{rx:.4});
    P(L,G.cyl(.035,.035,.02),0xadb5bd,.09,-.08,.05,{rx:Math.PI/2});
    P(L,G.cap(.014,.10),0x343a40,.05,-.03,.04,{rz:.5});
  }else if(p==='thermometer'){
    P(L,G.box(.16,.20,.03),0xffffff,0,0,0);P(L,G.box(.12,.05,.034),0xe03131,0,.05,0);
    P(L,G.box(.12,.03,.034),0x74c0fc,0,-.02,0);
  }else if(p==='book'){
    P(L,G.box(.20,.26,.045),role.accent,0,0,0,{rz:.15});
    P(L,G.box(.17,.23,.05),0xffffff,.012,0,0,{rz:.15});
    P(L,G.box(.20,.05,.052),role.top,0,.09,0,{rz:.15});
  }else if(p==='basket'){
    P(L,G.cyl(.15,.11,.16,18),0xb08968,0,-.06,0);
    P(L,G.torus(.13,.018),0x8a6d4b,0,.05,0);
    P(L,G.sph(.055),0xff6b6b,-.06,.04,.03);P(L,G.sph(.055),0xffd43b,.05,.05,-.02);
    P(L,G.sph(.05),0x69db7c,0,.06,.06);
  }else if(p==='shoppingbag'){
    P(L,G.box(.24,.30,.12),role.accent,0,-.10,0);
    P(L,G.torus(.07,.015),0x8a6d4b,0,.08,0);
    P(L,G.sph(.05),0xff8fab,0,.06,.02);
  }else if(p==='package'){
    P(L,G.box(.30,.24,.24),0xc98d5e,0,-.02,0);
    P(L,G.box(.31,.05,.25),0xa9743f,0,.02,0);
    P(L,G.box(.12,.09,.01),0xffffff,0,-.02,.125);
  }else if(p==='camera'){
    P(L,G.box(.22,.15,.10),0x343a40,0,0,0);
    P(L,G.cyl(.05,.055,.06),0x212529,0,0,.07,{rx:Math.PI/2});
    P(L,G.cyl(.032,.032,.065),0x74c0fc,0,0,.075,{rx:Math.PI/2});
    P(L,G.box(.05,.03,.03),0xffd43b,.07,.09,0);
  }else if(p==='broom'){
    P(L,G.cyl(.02,.02,.85),0xb08968,0,-.25,0,{rz:.25});
    P(L,G.box(.07,.24,.16),0xe8c97a,-.11,-.68,0,{rz:.25});
    P(L,G.box(.075,.05,.165),0x12b5a5,-.085,-.58,0,{rz:.25});
  }else if(p==='cane'){
    P(L,G.cyl(.018,.018,.80),0x8a6d4b,0,-.35,0,{rz:.12});
    P(L,G.torus(.06,.018),0x6b5844,.05,.08,0);
  }else if(p==='ball'){
    P(L,G.sph(.13),role.accent,0,-.05,0);
    P(L,G.torus(.13,.02),0xffffff,0,-.05,0,{rx:.8});
  }else if(p==='extinguisher'){
    P(L,G.cyl(.075,.075,.30,16),0xe03131,0,-.12,0);
    P(L,G.cyl(.02,.02,.09),0x343a40,0,.07,0);
    P(L,G.box(.10,.12,.01),0xffffff,0,-.12,.077);
  }else if(p==='ladle'){
    P(L,G.cyl(.015,.015,.34),0xadb5bd,0,-.05,0,{rz:.3});
    P(L,G.sph(.055),0xced4da,-.06,-.24,0,{sy:.55});
  }else if(p==='calculator'){
    P(L,G.box(.16,.22,.035),0x343a40,0,0,0,{rz:-.12});
    P(L,G.box(.12,.06,.04),0xa7f3d0,0,.06,0,{rz:-.12});
    P(L,G.box(.12,.09,.04),0xf1f3f5,0,-.05,0,{rz:-.12});
  }else if(p==='whistle'){
    P(L,G.box(.11,.045,.045),0xffd43b,0,0,0);
    P(L,G.torus(.05,.01),0x343a40,0,.07,0);
  }else if(p==='baton'){
    P(L,G.cyl(.028,.028,.34),0xff4757,0,-.05,0,{rz:.2});
    P(L,G.cyl(.03,.03,.10),0xffffff,-.03,-.16,0,{rz:.2});
  }else if(p==='wheel'){
    P(L,G.torus(.14,.022),0x343a40,0,-.02,.02);
    P(L,G.box(.26,.03,.03),0x495057,0,-.02,.02);
    P(L,G.sph(.04),0xffd43b,0,-.02,.03);
  }
  return L;
}
function boneByName(root,re){var f=null;root.traverse(function(o){
  if(!f&&re.test(o.name||''))f=o});return f}
function clearOutfit(clone){
  (clone.userData.tq377parts||[]).forEach(function(m){
    if(m.parent)m.parent.remove(m);m.geometry.dispose();});
  clone.userData.tq377parts=[];
}
function dressClone(clone,roleId,seed){
  var role=Object.assign({},ROLES[roleId]);
  if(roleId==='customer'||roleId==='residentF'){
    var pal=CUSTOMER_PALETTES[hashStr(seed)%CUSTOMER_PALETTES.length];
    role.top=pal[0];role.lower=pal[1];
    if(roleId==='customer'&&hashStr(seed+'s')%2)role.extra=['skirt'];
  }
  var person=personFor(seed);
  if(roleId==='elderM'||roleId==='elderF')
    person=Object.assign({},person,{hair:0xd8d8dc,face:'glasses'});
  clearOutfit(clone);
  var parts=[];
  var head=boneByName(clone,/Head$/),spine=boneByName(clone,/Spine1$/),
      hand=boneByName(clone,/RightHand$/);
  if(head){var hm=mergeParts(headParts(role,person,seed));head.add(hm);parts.push(hm)}
  if(spine){var tm=mergeParts(torsoParts(role,seed));spine.add(tm);parts.push(tm)}
  if(hand){var pm=mergeParts(propParts(role));pm.position.set(0,.07,0);hand.add(pm);parts.push(pm)}
  clone.userData.tq377parts=parts;
  clone.userData.tq377={role:roleId,seed:seed,
    h:role.height*heightJitter(seed),w:role.body*bodyJitter(seed),
    stoop:(roleId==='elderM'||roleId==='elderF')?.07:0};
  /* 贴图变体（肤色/发色/下装） */
  var mesh=clone.userData.tq377mesh,gender=clone.userData.tq377gender;
  if(mesh&&gender){
    variantTexture(gender,person,role.lower).then(function(t){
      if(clone.userData.tq377&&clone.userData.tq377.seed===seed&&
         clone.userData.tq377.role===roleId){
        mesh.material.map=t;mesh.material.color.set(0xffffff);
        mesh.material.vertexColors=false;mesh.material.needsUpdate=true;
      }}).catch(function(){});
  }
}

/* ================= 修复池克隆：补 UV（贴图在 dress 时上） ================= */
var state={fixed:0,dressed:0,labels:0,roles:{},errors:[]};
function fixClone(clone){
  if(clone.userData.tq377fixed)return true;
  var mesh=null;clone.traverse(function(o){if(!mesh&&o.isSkinnedMesh)mesh=o});
  if(!mesh)return false;
  var verts=mesh.geometry.attributes.position.count;
  var girl=loadModelData('girl'),boy=loadModelData('boy');
  var gender=null;
  if(girl&&verts===girl.verts)gender='girl';
  else if(boy&&verts===boy.verts)gender='boy';
  if(!gender)return false; /* 模型数据未就绪，下轮再试 */
  var d=gender==='girl'?girl:boy;
  if(!mesh.geometry.attributes.uv)
    mesh.geometry.setAttribute('uv',new THREE.BufferAttribute(d.uv.slice(),2));
  mesh.material=mesh.material.clone();
  mesh.material.vertexColors=false;
  mesh.material.color.set(0xffffff);
  mesh.material.roughness=.75;
  clone.userData.tq377mesh=mesh;
  clone.userData.tq377gender=gender;
  clone.userData.tq377fixed=true;
  state.fixed++;
  /* 先给一张中性变体贴图，避免换装前仍是白身 */
  variantTexture(gender,PERSONS[0],0x4dabf7).then(function(t){
    if(!mesh.material.map){mesh.material.map=t;mesh.material.needsUpdate=true}
  }).catch(function(){});
  return true;
}

/* ================= 主循环：识别锚点 -> 换装；逐帧缩放/染色 ================= */
var clones=[],anchors=[],labelSprites=[];
function scan(){
  try{
    if(typeof scene==='undefined'||!scene)return;
    clones=[];anchors=[];labelSprites=[];
    scene.traverse(function(o){
      if(o.name==='tqNPC35')clones.push(o);
      else if(/^tq(Npc36|LifeNpc36)_/.test(o.name||''))anchors.push(o);
      else if(o.isSprite&&o.parent&&typeof town!=='undefined'&&o.parent===town&&
              o.renderOrder===8&&(o.userData.tq377label||
              (o.scale.x>1.85&&o.scale.x<2.15&&o.position.y>1.6&&o.position.y<2.7)))
        labelSprites.push(o); /* 已标记的牌缩小后仍要跟踪,否则避让失效 */
      else if(o.isSprite&&o.parent&&typeof town!=='undefined'&&o.parent===town&&
              Math.abs(o.scale.x-.62)<.02&&Math.abs(o.scale.y-.45)<.02)
        o.visible=false; /* 旧 emoji 道具小牌：与名字牌重复，隐藏 */
    });
    clones.forEach(function(c){try{fixClone(c)}catch(e){}});
    /* 按位置把克隆配给最近的 NPC 锚点（池子每帧把克隆放到锚点位置） */
    var dressed=0,roles={};
    clones.forEach(function(c){
      if(!c.visible||!c.userData.tq377fixed)return;
      var best=null,bd=1.44; /* 1.2m 内 */
      anchors.forEach(function(a){
        var dx=a.position.x-c.position.x,dz=a.position.z-c.position.z,d=dx*dx+dz*dz;
        if(d<bd){bd=d;best=a}});
      var roleId=best?roleForAnchor(best.name):null;
      var seed=best?best.name:'';
      var cur=c.userData.tq377;
      if(roleId&&(!cur||cur.role!==roleId||cur.seed!==seed)){
        try{dressClone(c,roleId,seed)}catch(e){state.errors.push(String(e).slice(0,120))}
      }else if(!roleId&&cur){
        clearOutfit(c);c.userData.tq377=null;
        if(c.userData.tq377mesh)c.userData.tq377mesh.material.color.set(0xffffff);
      }
      if(c.userData.tq377){dressed++;roles[c.userData.tq377.role]=(roles[c.userData.tq377.role]||0)+1}
    });
    state.dressed=dressed;state.roles=roles;state.labels=labelSprites.length;
    labelSprites.forEach(function(sp,i){
      if(!sp.userData.tq377label){
        sp.userData.tq377label=true;
        sp.material=sp.material.clone();sp.material.transparent=true;
        sp.material.depthTest=false;
      }
      sp.scale.set(1.28,.28,1); /* 原 2.05x.45 -> 缩小约 40% */
    });
  }catch(e){state.errors.push(String(e).slice(0,120))}
}
function tick(){
  requestAnimationFrame(tick);
  try{
    clones.forEach(function(c){
      if(!c.visible)return;
      var u=c.userData.tq377;
      if(u){ /* 覆盖池子的整身职业染色 + 个体身高体型（池子每帧先写，我们后写） */
        if(c.userData.tq377mesh)c.userData.tq377mesh.material.color.set(0xffffff);
        c.scale.y*=u.h;c.scale.x*=u.w;c.scale.z*=u.w;
        if(u.stoop)c.rotation.x+=u.stoop;
      }
    });
    /* 名字牌：只留最近 9 个、按距离淡出、按锚点错层，避免重叠满屏 */
    if(typeof camera!=='undefined'&&camera&&labelSprites.length){
      var cam=camera.position;
      var sorted=labelSprites.slice().sort(function(a,b){
        return a.position.distanceToSquared(cam)-b.position.distanceToSquared(cam)});
      sorted.forEach(function(sp,i){
        var d=sp.position.distanceTo(cam);
        if(i>=9||d>24){sp.visible=false;return}
        sp.visible=true;
        sp.material.opacity=d<7?0.96:Math.max(.35,.96-(d-7)*.04);
        var stagger=(hashStr(Math.round(sp.position.x*2)+','+Math.round(sp.position.z*2))%3)*.20;
        sp.position.y=Math.max(sp.position.y,1.92)+stagger;
      });
    }
  }catch(e){}
}
setInterval(scan,400);setTimeout(scan,400);
requestAnimationFrame(tick);

/* ================= 预览用：独立构建一个 NPC（preview.html / 合集图） ================= */
function buildFigure(gender){
  var d=loadModelData(gender);if(!d)throw new Error('model data missing: '+gender);
  var g=d.json,bin=d.bin;
  var nodes=g.nodes.map(function(n){var o=new THREE.Object3D();o.name=n.name||'';
    if(n.translation)o.position.fromArray(n.translation);
    if(n.rotation)o.quaternion.fromArray(n.rotation);
    if(n.scale)o.scale.fromArray(n.scale);return o});
  g.nodes.forEach(function(n,i){(n.children||[]).forEach(function(c){nodes[i].add(nodes[c])})});
  var root=new THREE.Group();root.name='tqNPC377Preview'; /* 不与池克隆同名,免被扫描清装扮 */
  (g.scenes[g.scene||0].nodes||[]).forEach(function(i){root.add(nodes[i])});
  var prim=g.meshes[0].primitives[0],geo=new THREE.BufferGeometry();
  var P=accData(g,bin,prim.attributes.POSITION);
  geo.setAttribute('position',new THREE.BufferAttribute(new Float32Array(P.data),3));
  var N=accData(g,bin,prim.attributes.NORMAL);
  geo.setAttribute('normal',new THREE.BufferAttribute(new Float32Array(N.data),3));
  geo.setAttribute('uv',new THREE.BufferAttribute(d.uv.slice(),2));
  var J=accData(g,bin,prim.attributes.JOINTS_0),W=accData(g,bin,prim.attributes.WEIGHTS_0);
  geo.setAttribute('skinIndex',new THREE.BufferAttribute(new Uint16Array(J.data),4));
  geo.setAttribute('skinWeight',new THREE.BufferAttribute(new Float32Array(W.data),4));
  geo.setIndex(new THREE.BufferAttribute(
    new Uint32Array(accData(g,bin,prim.indices).data),1));
  var mesh=new THREE.SkinnedMesh(geo,new THREE.MeshStandardMaterial({roughness:.75}));
  mesh.castShadow=true;mesh.frustumCulled=false;
  var skin=g.skins[0],bones=skin.joints.map(function(i){return nodes[i]}),inverses=[];
  var ibm=accData(g,bin,skin.inverseBindMatrices);
  for(var i=0;i<bones.length;i++){var m=new THREE.Matrix4();
    m.fromArray(ibm.data.subarray(i*16,i*16+16));inverses.push(m)}
  root.add(mesh);root.updateMatrixWorld(true);
  mesh.bind(new THREE.Skeleton(bones,inverses),new THREE.Matrix4());
  /* 走路动画（预览自然姿势） */
  var mixer=new THREE.AnimationMixer(root),actions={};
  (g.animations||[]).forEach(function(anim){
    var tracks=[];
    anim.channels.forEach(function(ch){
      var s=anim.samplers[ch.sampler];
      var times=accData(g,bin,s.input),vals=accData(g,bin,s.output);
      var prop={translation:'position',rotation:'quaternion',scale:'scale'}[ch.target.path];
      var Track=prop==='quaternion'?THREE.QuaternionKeyframeTrack:THREE.VectorKeyframeTrack;
      tracks.push(new Track(nodes[ch.target.node].uuid+'.'+prop,
        new Float32Array(times.data),new Float32Array(vals.data)));
    });
    var act=mixer.clipAction(new THREE.AnimationClip(anim.name,-1,tracks));
    actions[anim.name.toLowerCase()]=act;
  });
  root.userData.tq377mesh=mesh;root.userData.tq377gender=gender;
  root.userData.tq377fixed=true;root.userData.mixer=mixer;root.userData.actions=actions;
  return root;
}
function makePreviewFigure(roleId,seed,gender){
  seed=seed||roleId;
  gender=gender||(/F$|nurse|teacher|resident/.test(roleId)?'girl':'boy');
  var fig=buildFigure(gender);
  dressClone(fig,roleId,seed);
  var u=fig.userData.tq377;
  fig.scale.set(u.w*1.3,u.h*1.3,u.w*1.3);
  if(fig.userData.actions.walking){fig.userData.actions.walking.play();
    fig.userData.mixer.update(0.45)}
  return fig;
}
window.TONGQU_NPC377={
  version:'3.7.7-npc',
  state:function(){return JSON.parse(JSON.stringify(state))},
  roles:function(){return Object.keys(ROLES).map(function(k){
    return{id:k,name:ROLES[k].name,top:'#'+ROLES[k].top.toString(16).padStart(6,'0'),
      hat:ROLES[k].hat,prop:ROLES[k].prop}})},
  roleForAnchor:roleForAnchor,makePreviewFigure:makePreviewFigure,
  _scan:scan,_clones:function(){return clones},_anchors:function(){return anchors}
};
})();
