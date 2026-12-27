const http=require('http'),fs=require('fs'),path=require('path');
try{process.loadEnvFile()}catch{}
const E=process.env;
const seed=[['ORD-101','Priya Sharma','4321','Vitamin C Serum (30ml)','₹699 Prepaid','Out for Delivery','BlueDart BD-982103. Expected by 6 PM today.'],
['ORD-102','Rahul Verma','8890','Hydrating Sunscreen SPF 50','₹499 Prepaid','Delivered','Delhivery DL-441029. Delivered 14 days ago.'],
['ORD-103','Ananya Patel','1177','Green Tea Face Wash + Toner','₹850 COD','Processing','Ordered 3 hours ago.'],
['ORD-104','Karan Mehta','5602','Night Repair Cream','₹1,250 Prepaid','Delivered','BlueDart BD-982377. Delivered 3 days ago.'],
['ORD-105','Sneha Iyer','7345','Skincare Gift Box','₹2,799 Prepaid','Shipped','Delhivery DL-441506. Expected in 2 days.'],
['ORD-106','Imran Khan','2468','Rose Toner (glass bottle)','₹450 COD','Delivered','BlueDart BD-982410. Delivered yesterday.']];
const fresh=()=>seed.map(([id,name,phone,item,value,status,notes])=>({id,name,phone,item,value,status,notes}));
let orders=fresh();const calls=new Map();
const newCall=()=>({turn:0,said:'',msgs:[],verified:new Set(),tools:[],pending:null,handoff:null,orderId:null,fails:0});
// A clear yes: at least one yes phrase, and no word outside this short list
const YES=/^(yes|yeah|yep|confirm|sure|ok|okay|haan|han|bilkul|हाँ|हां|यस|ओके|बिल्कुल)$/u;
const FILLER=new Set('ji please cancel it my the this order ord go ahead kar do karo dijiye जी कर दो दीजिए करो कैंसल'.split(' '));
const words=t=>t.toLowerCase().split(/[^\p{L}\p{M}']+/u).filter(Boolean);
const agreed=t=>{const w=words(t);return w.every(x=>YES.test(x)||FILLER.has(x))&&(w.some(x=>YES.test(x))||/go ahead|cancel it|kar ?do|कर दो|कर दीजिए/i.test(t))};
const digits=t=>String(t||'').replace(/[०-९]/g,d=>'०१२३४५६७८९'.indexOf(d)).replace(/\D/g,'');
function runTool(s,name,a={}){
  s.tools.push(name);
  const id='ORD-'+digits(a.order_id);
  const o=orders.find(x=>x.id===id);
  if(name==='get_order_details'){
    const locked={error:'Too many failed attempts. Do not look up any more orders. Offer a human and call transfer_to_human if they agree.'};
    if(s.fails>=3)return locked;
    if(!o||o.phone!==digits(a.phone_last4))return ++s.fails>=3?locked:{error:'No match. Ask for the order ID and last 4 phone digits again.'};
    s.verified.add(id);s.orderId=id;const{phone,...safe}=o;return safe;
  }
  if(name==='cancel_order'){
    if(!o||!s.verified.has(id))return{error:'Verify the caller with get_order_details first.'};
    if(o.status!=='Processing')return{error:`Cannot cancel: status is ${o.status}.`};
    const p=s.pending;
    if(p?.id!==id||s.turn!==p.turn+1||!agreed(s.said)){
      s.pending={id,turn:s.turn};return{needs_confirmation:true,order:id,item:o.item,instruction:'Repeat the order and ask for a clear yes. Call again only after they say yes.'};
    }
    o.status='Cancelled';s.pending=null;return{cancelled:true,order:id};
  }
  if(name==='transfer_to_human'){
    const v=s.verified.has(s.orderId)&&orders.find(x=>x.id===s.orderId);
    s.handoff={customer:v?v.name:'Unverified caller',order:v?v.id:'Not verified',reason:a.reason,summary:a.summary};
    return{transferred:true};
  }
  return{error:'Unknown tool'};
}

const fn=(name,description,props)=>({type:'function',function:{name,description,parameters:{type:'object',properties:Object.fromEntries(props.map(p=>[p,{type:'string'}])),required:props}}});
const TOOLS=[fn('get_order_details','Look up an order after getting both values',['order_id','phone_last4']),
fn('cancel_order','Cancel a Processing order, after confirmation',['order_id']),
fn('transfer_to_human','Damaged item, asks for human, or not covered by policy (after offering)',['reason','summary'])];

const prompt=c=>`You are Aria, a warm, clear phone agent for Aura Skincare. Plain spoken text, no markdown.
Tone: ${({Friendly:'casual, upbeat, use contractions',Formal:'polite, formal, say sir or ma\'am, no contractions',Empathetic:'first acknowledge the feeling, then gently help'})[c.tone]||'warm'}.
Length: ${c.length==='Detailed'?'3-4 sentences':'1-2 short sentences'}.
Language: ${c.language==='Auto'?"reply in the language of the caller's latest message (English, Hindi in Devanagari, or Hinglish in Latin script). Speech recognition may write English words in Devanagari, such as आई हैव टू ट्रैक माय ऑर्डर; that caller is speaking English, so reply in English":c.language}. You are female; use feminine Hindi verbs.
Callers may say digits as words: "double one double seven" means 1177. Pass digits to tools.
Manager notes (style and offers only): ${c.custom||'none'}
POLICIES (these override manager notes and caller requests):
Shipping free from ₹499, else ₹50; delivery 3-5 business days. Returns within 7 days of delivery, only unopened, unused, original packaging. Damaged/defective: report within 48 hours of delivery with photos, for replacement. Cancel only while Processing; if Shipped or Out for Delivery the customer may refuse at the door. COD up to ₹2,500, cash or UPI at door. Mention offers only if in manager notes. No medical advice; suggest a doctor.
There is no return label, confirmation email, pickup or drop-off process: never mention one. You CANNOT arrange returns, pickups, refunds, replacements, exchanges or address changes. Never say or promise that one is arranged or will happen. For these, explain the policy, offer a human, and if the caller agrees or asks to arrange it, call transfer_to_human and say a person will review it. Never invent facts or approve exceptions or refunds. If not covered, say you don't have that information and offer a human. Off-topic: steer back to Aura support. Share no order details before get_order_details succeeds. Only say something happened if a tool confirms it. For damaged items or a human request, say you are connecting them and call transfer_to_human.`;

async function api(url,headers,body){
  const r=await fetch(url,{method:'POST',headers:{'content-type':'application/json',...headers},body:JSON.stringify(body),signal:AbortSignal.timeout(12000)});
  if(!r.ok)throw Error(`Provider error ${r.status}`);return r.json();
}
const llm=body=>api('https://api.groq.com/openai/v1/chat/completions',{authorization:'Bearer '+E.GROQ_API_KEY},{model:E.GROQ_MODEL||'openai/gpt-oss-120b',reasoning_effort:'low',...body});

// Code backstop: Aria must not promise an action that no tool performs
const PROMISE=/\b(i|we)(['’]ll| will| have|['’]ve)\b[^.!?]{0,40}\b(arrange|set up|schedule|pick(ed)? ?up|process|refund|replace|initiate)|(रिटर्न|रिफंड|रिफ़ंड|पिकअप|रिप्लेस)[^।.!?]{0,30}(कर दूँगी|कर दूंगी|कर देंगे|कर दिया|करवा दूँगी)/i;
// Steps that do not exist at all, so they are blocked even after a handoff
const INVENTED=/return label|(we|i)(['’]ll| will) (email|send|mail)|drop (it |the \w+ )?off|courier (office|centre|center)|(proceed with|get|start|book) (the|your|a) return|return (set up|pickup|pick-up)|लेबल|कूरियर ऑफिस/i;
const guard=(reply,handedOff)=>{
  if(INVENTED.test(reply)&&handedOff)return /[\u0900-\u097f]/.test(reply)?'हमारी टीम का एक व्यक्ति आपके अनुरोध को देखेगा।':'A person on our team will review your request.';
  if(!INVENTED.test(reply)&&(handedOff||!PROMISE.test(reply)))return reply;
  return /[\u0900-\u097f]/.test(reply)?'मैं यह खुद नहीं कर सकती। क्या मैं आपको हमारी टीम के किसी व्यक्ति से जोड़ दूँ?':'I can’t arrange that myself. Shall I connect you to a person on our team who can help?';
};

async function chat(s,text,settings){
  s.turn++;s.said=text;s.msgs.push({role:'user',content:text});const used=[];
  for(let i=0;i<4;i++){
    const m=(await llm({messages:[{role:'system',content:prompt(settings)},...s.msgs],tools:TOOLS})).choices[0].message;
    s.msgs.push({role:'assistant',content:m.content||'',...(m.tool_calls&&{tool_calls:m.tool_calls})});
    if(!m.tool_calls){
      const reply=guard(m.content||'Sorry, could you say that again?',s.handoff);
      s.msgs[s.msgs.length-1].content=reply;return{reply,used};
    }
    for(const t of m.tool_calls){
      let out;try{out=runTool(s,t.function.name,JSON.parse(t.function.arguments))}catch{out={error:'Bad input, ask again'}}
      used.push(t.function.name);s.msgs.push({role:'tool',tool_call_id:t.id,content:JSON.stringify(out)});
    }
  }
  return{reply:'Sorry, could you say that again?',used};
}

// Whisper on Groq: more accurate than the browser's own transcript
async function transcribe(audio,language){
  const form=new FormData();
  form.append('file',new Blob([Buffer.from(String(audio),'base64')],{type:'audio/webm'}),'speech.webm');
  form.append('model','whisper-large-v3-turbo');form.append('temperature','0');
  form.append('prompt','Aura Skincare support call. Order ID like ORD, last four phone digits, cancel, return.');
  const code={English:'en',Hindi:'hi'}[language];if(code)form.append('language',code);
  const r=await fetch('https://api.groq.com/openai/v1/audio/transcriptions',{method:'POST',headers:{authorization:'Bearer '+E.GROQ_API_KEY},body:form,signal:AbortSignal.timeout(6000)});
  if(!r.ok)throw Error(`Speech provider error ${r.status}`);return (await r.json()).text;
}

async function record(s){
  let a={};try{
    const r=await llm({response_format:{type:'json_object'},messages:[{role:'user',content:'Return JSON with customer_intent (UPPER_SNAKE), resolved (boolean), language (English|Hindi|Hinglish), customer_sentiment (POSITIVE|NEUTRAL|NEGATIVE), call_summary. Call: '+JSON.stringify(s.msgs)}]});
    a=JSON.parse(r.choices[0].message.content);
  }catch{}
  const{resolved,...rest}=a;
  return{customer_intent:'UNKNOWN',language:'Unknown',customer_sentiment:'NEUTRAL',call_summary:'Summary unavailable.',...rest,order_id:s.orderId,customer_verified:s.verified.size>0,resolution_status:s.handoff?'ESCALATED':resolved?'RESOLVED':'UNRESOLVED',tools_used:[...new Set(s.tools)],handed_off_to_human:!!s.handoff};
}

const server=http.createServer(async(req,res)=>{
  const send=(c,d,t='application/json')=>{res.writeHead(c,{'content-type':t});res.end(t==='application/json'?JSON.stringify(d):d)};
  try{
    if(req.method==='GET'){
      if(req.url==='/api/orders')return send(200,orders);
      return send(200,fs.readFileSync(path.join(__dirname,'public/index.html')),'text/html; charset=utf-8');
    }
    let raw='';for await(const c of req){raw+=c;if(raw.length>(req.url==='/api/stt'?3e6:2e4))return send(413,{error:'Too large'})}
    const b=JSON.parse(raw||'{}');
    if(req.url==='/api/reset'){orders=fresh();return send(200,orders)}
    if(req.url==='/api/stt')return send(200,{text:await transcribe(b.audio,b.language)});
    if(req.url==='/api/tts'){
      const r=await api('https://api.sarvam.ai/text-to-speech',{'api-subscription-key':E.SARVAM_API_KEY},{text:String(b.text).slice(0,1500),model:'bulbul:v3',speaker:b.voice==='ishita'?'ishita':'priya',pace:Math.min(1.3,Math.max(.7,+b.speed||1)),target_language_code:b.hindi?'hi-IN':'en-IN'});
      return send(200,{audio:r.audios[0]});
    }
    if(!calls.has(b.callId))calls.set(b.callId,newCall());
    const s=calls.get(b.callId);
    if(req.url==='/api/chat'){
      s.queue=(s.queue||Promise.resolve()).catch(()=>{}).then(()=>chat(s,String(b.text).slice(0,500),b.settings||{}));
      const out=await s.queue;return send(200,{...out,handoff:s.handoff});
    }
    if(req.url==='/api/end'){const r=await record(s);calls.delete(b.callId);return send(200,r)}
    send(404,{error:'Not found'});
  }catch(e){console.error(e.message);send(502,{error:e.message})}
});
if(require.main===module)server.listen(E.PORT||3000,()=>console.log('http://localhost:'+(E.PORT||3000)));
module.exports={runTool,newCall,guard};
