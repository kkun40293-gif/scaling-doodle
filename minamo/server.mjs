import {createServer} from 'node:http'
import {readFileSync} from 'node:fs'
const {PORT=3000,GROQ_API_KEY}=process.env
if (!GROQ_API_KEY) throw Error('Missing configuration')
const files=new Map(['index.html','style.css','app.js','sea.js'].map((name,i)=>['/'+(i?name:''),[readFileSync('public/'+name),['text/html','text/css','text/javascript','text/javascript'][i]]]))
let busy=0
const sent=[]
createServer(async(req,res)=>{
 const end=(status,data)=>{res.writeHead(status,{'Content-Type':'application/json'});res.end(JSON.stringify(data))}
 res.setHeader('Cache-Control','no-store')
 res.setHeader('Content-Security-Policy',"default-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'")
 const path=req.url.split('?')[0]
 if(path==='/healthz')return end(200,'ok')
 if(files.has(path)){const [file,type]=files.get(path);res.writeHead(200,{'Content-Type':type+'; charset=utf-8'});return res.end(file)}
 if(path!=='/chat'||req.method!=='POST')return end(404,'')
 if(req.headers['content-type']?.split(';')[0]!=='application/json')return end(415,{})
 if(req.headers['sec-fetch-site']==='cross-site')return end(403,{})
 if(busy>=3)return end(429,{reason:'busy'})
 busy++
 try{
 const headers={Authorization:'Bearer '+GROQ_API_KEY,'Content-Type':'application/json'}
 let body=''
 req.setEncoding('utf8')
 for await(const chunk of req){body+=chunk;if(body.length>100000)return end(413,'')}
 const {model,messages}=JSON.parse(body)
 if(!['openai/gpt-oss-20b','openai/gpt-oss-120b'].includes(model)||!Array.isArray(messages)||!messages.length||messages.length>25||messages.some(m=>!['user','assistant'].includes(m.role)||typeof m.content!=='string'))return end(400,'')
 const now=Date.now()
 while(sent.length && sent[0]<=now-60000)sent.shift()
 if(sent.length>=12)return end(429,{reason:'localRate',retryAfter:Math.ceil((sent[0]+60000-now)/1000)})
 sent.push(now)
 const abort=new AbortController()
 res.once('close',()=>abort.abort())
 const r=await fetch('https://api.groq.com/openai/v1/chat/completions',{method:'POST',headers,signal:AbortSignal.any([abort.signal,AbortSignal.timeout(180000)]),body:JSON.stringify({model,reasoning_effort:'low',messages:messages.map(({role,content})=>({role,content}))})})
 if(!r.ok){
 const payload=await r.json().catch(()=>null)
 const error=payload?.error??payload
 const info=[error?.code,error?.type,error?.message,typeof error==='string'?error:''].join(' ').toLowerCase().replace(/[_-]/g,' ')
 const delay=r.headers.get('retry-after')
 const seconds=delay?Math.ceil(/^\d+$/.test(delay)?Number(delay):(Date.parse(delay)-Date.now())/1000):0
 const retryAfter=seconds>0&&seconds<86401?seconds:0
 let reason='unknown'
 if(r.status===413||/request too large|context length exceeded/.test(info))reason='size'
 else if(r.status===402||/insufficient (funds|credit|balance)|billing|payment|credit balance|out of credits|no credits|balance is|prepaid|pay as you go|残高/.test(info))reason='billing'
 else if(/quota|spending limit|usage limit|budget|allowance|monthly limit|daily limit/.test(info))reason='quota'
 else if(/capacity|overload|concurren|too many simultaneous/.test(info))reason='capacity'
 else if(r.status===429&&(retryAfter||/per minute|per second|requests per|tokens per|temporarily/.test(info)))reason='rate'
 else if(r.status===429)reason='limited'
 console.warn('Groq response',model,r.status,reason,retryAfter)
 return end(502,{status:r.status,reason,retryAfter})
 }
 const answer=(await r.json()).choices?.[0]?.message?.content
 if(!answer){console.warn('Groq empty completion');return end(502,{})}
 end(200,{answer})
 }catch(e){console.warn('Request failed',e.name);end(502,{status:e.name==='TimeoutError'?504:502})}finally{busy--}
}).listen(PORT,'0.0.0.0')
