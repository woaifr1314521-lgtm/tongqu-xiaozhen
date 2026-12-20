// 小镇游戏联网后端 Cloudflare Worker
// 绑定 KV: PARTY_KV (可选, 无则内存演示, 重启丢失)
const mem=new Map(); const rooms=new Map(); const sockets=new Map();
const BAD=['傻逼','去死','fuck','shit','电话号码','身份证','银行卡'];
const clean=s=>{s=String(s||'').slice(0,200);BAD.forEach(w=>s=s.split(w).join('***'));return s};
const cors={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Methods':'GET,POST,OPTIONS','Access-Control-Allow-Headers':'Content-Type,Authorization'};
const json=(o,st=200)=>new Response(JSON.stringify(o),{status:st,headers:{'Content-Type':'application/json',...cors}});
async function hash(p,salt){const b=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(salt+p));return [...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,'0')).join('')}
async function store(env,k,v){if(env.PARTY_KV){if(v===undefined)return env.PARTY_KV.get(k,'json');await env.PARTY_KV.put(k,JSON.stringify(v))}else{if(v===undefined)return mem.get(k)||null;mem.set(k,v)}}
const DICT=[['你好','Hello','こんにちは'],['谢谢','Thank you','ありがとう'],['再见','Goodbye','さようなら'],['我爱你','I love you','大好きです'],['请帮帮我','Please help me','助けてください'],['我叫','My name is','私の名前は'],['我们一起玩吧','Let us play together','一緒に遊ぼう'],['你真棒','You are great','すごいね'],['我喜欢苹果','I like apples','りんごが好きです'],['这是我的房子','This is my house','これは私の家です'],['欢迎来我家','Welcome to my home','私の家へようこそ'],['早上好','Good morning','おはよう'],['晚安','Good night','おやすみ'],['对不起','Sorry','ごめんなさい'],['没关系','It is okay','大丈夫です'],['我饿了','I am hungry','お腹が空きました'],['我想喝水','I want water','水が飲みたいです'],['学校','school','学校'],['老师','teacher','先生'],['朋友','friend','友達'],['妈妈','mom','お母さん'],['爸爸','dad','お父さん'],['苹果','apple','りんご'],['小狗','dog','犬'],['小猫','cat','猫'],['房子','house','家'],['警察','police','警察'],['医生','doctor','医者'],['救命','Help','助けて'],['不要跟陌生人走','Do not go with strangers','知らない人についていかないで']];
function translate(text,from,to){text=String(text||'').trim();const fi={zh:0,en:1,ja:2}[from],ti={zh:0,en:1,ja:2}[to];if(fi===undefined||ti===undefined)return text;
 for(const r of DICT){if(text===r[fi]||text.toLowerCase()===r[fi].toLowerCase())return r[ti]}
 let out=text;[...DICT].sort((a,b)=>b[fi].length-a[fi].length).forEach(r=>{if(r[fi])out=out.split(r[fi]).join(' '+r[ti]+' ')});
 return out.replace(/\s+/g,' ').trim()||text}
async function auth(env,req){const t=(req.headers.get('Authorization')||'').replace('Bearer ','');if(!t)return null;return store(env,'session:'+t)}
export default{async fetch(req,env){const u=new URL(req.url);
 if(req.method==='OPTIONS')return new Response(null,{headers:cors});
 if(u.pathname==='/')return json({ok:true,service:'party-games-online',kv:!!env.PARTY_KV});
 if(u.pathname==='/api/translate'&&req.method==='POST'){const b=await req.json();return json({text:translate(b.text,b.from,b.to),from:b.from,to:b.to})}
 if(u.pathname==='/api/register'&&req.method==='POST'){const b=await req.json();const name=clean(b.name).trim().slice(0,20);if(!name||!b.password||String(b.password).length<4)return json({error:'昵称和至少4位密码'},400);
  if(await store(env,'user:'+name))return json({error:'昵称已被使用'},409);const salt=crypto.randomUUID();await store(env,'user:'+name,{name,salt,pass:await hash(b.password,salt),house:b.house||{},created:Date.now()});
  const token=crypto.randomUUID();await store(env,'session:'+token,{name});return json({token,name})}
 if(u.pathname==='/api/login'&&req.method==='POST'){const b=await req.json();const user=await store(env,'user:'+clean(b.name).trim());if(!user||user.pass!==await hash(b.password||'',user.salt))return json({error:'昵称或密码不对'},401);
  const token=crypto.randomUUID();await store(env,'session:'+token,{name:user.name});return json({token,name:user.name,house:user.house||{}})}
 const me=await auth(env,req);if(!me)return json({error:'请先登录'},401);
 if(u.pathname==='/api/house'&&req.method==='POST'){const b=await req.json();const user=await store(env,'user:'+me.name);user.house=b.house||{};await store(env,'user:'+me.name,user);return json({ok:true,house:user.house})}
 if(u.pathname==='/api/room/create'&&req.method==='POST'){const code=Math.random().toString(36).slice(2,8).toUpperCase();rooms.set(code,{code,owner:me.name,players:{},chat:[],created:Date.now()});return json({code})}
 const m=u.pathname.match(/^\/api\/room\/([A-Z0-9]+)\/(join|state|chat|signal)$/);
 if(m){const code=m[1],act=m[2];let room=rooms.get(code);if(!room){room={code,owner:me.name,players:{},chat:[],created:Date.now()};rooms.set(code,room)}
  if(act==='join'){room.players[me.name]={name:me.name,x:0,z:7.5,color:Math.floor(Math.random()*0xffffff),ts:Date.now()};return json({code,players:Object.values(room.players)})}
  if(act==='state'&&req.method==='POST'){const b=await req.json();room.players[me.name]={name:me.name,x:+b.x||0,z:+b.z||0,ry:+b.ry||0,color:b.color,house:b.house,presence:b.presence||(b.house&&b.house.presence)||null,ts:Date.now()};
   const now=Date.now();Object.keys(room.players).forEach(k=>{if(now-room.players[k].ts>30000)delete room.players[k]});return json({players:Object.values(room.players),chat:room.chat.slice(-30)})}
  if(act==='chat'&&req.method==='POST'){const b=await req.json();const msg={name:me.name,text:clean(b.text),ts:Date.now()};room.chat.push(msg);room.chat=room.chat.slice(-100);broadcast(code,{type:'chat',msg});return json({ok:true,msg})}
  if(act==='signal'&&req.method==='POST'){const b=await req.json();broadcast(code,{type:'signal',from:me.name,to:b.to,data:b.data});return json({ok:true})}}
 if(u.pathname==='/ws'){const code=(u.searchParams.get('room')||'').toUpperCase();if(req.headers.get('Upgrade')!=='websocket')return json({error:'websocket only'},400);
  const pair=new WebSocketPair();const [client,server]=Object.values(pair);server.accept();server._name=me.name;
  if(!sockets.has(code))sockets.set(code,new Set());sockets.get(code).add(server);
  server.addEventListener('message',e=>{try{const d=JSON.parse(e.data);if(d.type==='chat'){const msg={name:me.name,text:clean(d.text),ts:Date.now()};const r=rooms.get(code);if(r)r.chat.push(msg);broadcast(code,{type:'chat',msg})}
   else broadcast(code,{...d,from:me.name},server)}catch(_){}});
  server.addEventListener('close',()=>sockets.get(code)?.delete(server));
  return new Response(null,{status:101,webSocket:client})}
 return json({error:'not found'},404)}};
function broadcast(code,obj,except){const s=JSON.stringify(obj);(sockets.get(code)||[]).forEach(ws=>{if(ws!==except)try{ws.send(s)}catch(_){}})}
