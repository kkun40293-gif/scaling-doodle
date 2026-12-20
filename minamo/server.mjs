import {createServer} from 'node:http'
import {readFileSync} from 'node:fs'
import {timingSafeEqual} from 'node:crypto'
const {PORT=3000,SAKANA_API_KEY,ACCESS_CODE}=process.env
if (!ACCESS_CODE || !SAKANA_API_KEY) throw Error('Missing configuration')
const files=new Map(['index.html','style.css','app.js','sea.js'].map((name,i)=>['/'+(i?name:''),[readFileSync('public/'+name),['text/html','text/css','text/javascript','text/javascript'][i]]]))
let busy=0
createServer(async(req,res)=>{
 const end=(status,data)=>{res.writeHead(status,{'Content-Type':'application/json'});res.end(JSON.stringify(data))}
 res.setHeader('Cache-Control','no-store')
 res.setHeader('Content-Security-Policy',"default-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'")
 const path=req.url.split('?')[0]
 if(path==='/healthz')return end(200,'ok')
 if(files.has(path)){const [file,type]=files.get(path);res.writeHead(200,{'Content-Type':type+'; charset=utf-8'});return res.end(file)}
 if(!['/chat','/unlock','/check'].includes(path)||req.method!=='POST')return end(404,'')
 const code=Buffer.from(req.headers.authorization||'')
 const expected=Buffer.from('Bearer '+ACCESS_CODE)
 if(code.length!==expected.length||!timingSafeEqual(code,expected))return end(401,'')
 if(path==='/unlock')return end(200,true)
 if(busy>=3)return end(429,'')
 busy++
 try{
 const headers={Authorization:'Bearer '+SAKANA_API_KEY,'Content-Type':'application/json'}
 if(path==='/check'){
 const r=await fetch('https://api.sakana.ai/v1/models',{headers,signal:AbortSignal.timeout(12000)})
 return end(200,{status:r.status})}
 let body=''
 req.setEncoding('utf8')
 for await(const chunk of req){body+=chunk;if(body.length>100000)return end(413,'')}
 const {model,messages}=JSON.parse(body)
 if(!['sakana-namazu','fugu'].includes(model)||!Array.isArray(messages)||!messages.length||messages.length>25||messages.some(m=>!['user','assistant'].includes(m.role)||typeof m.content!=='string'))return end(400,'')
 const r=await fetch('https://api.sakana.ai/v1/chat/completions',{method:'POST',headers,signal:AbortSignal.timeout(180000),body:JSON.stringify({model,messages:messages.map(({role,content})=>({role,content}))})})
 if(!r.ok){console.warn('Sakana response',model,r.status);return end(502,{status:r.status})}
 const answer=(await r.json()).choices?.[0]?.message?.content
 if(!answer){console.warn('Sakana empty completion');return end(502,{})}
 end(200,{answer})
 }catch(e){console.warn('Request failed',e.name);end(502,{status:e.name==='TimeoutError'?504:502})}finally{busy--}
}).listen(PORT,'0.0.0.0')

fetch('https://api.sakana.ai/v1/models',{headers:{Authorization:'Bearer '+SAKANA_API_KEY},signal:AbortSignal.timeout(12000)})
 .then(async r=>{const data=await r.json().catch(()=>({}))
 console.info('Sakana models status',r.status,'Namazu',data.data?.some(m=>m.id==='sakana-namazu'),'Fugu',data.data?.some(m=>m.id==='fugu'))})
 .catch(e=>console.warn('Model check failed',e.name))
