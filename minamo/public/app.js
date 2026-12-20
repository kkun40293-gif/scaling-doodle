const $=id=>document.getElementById(id)
const input=$('input'),log=$('log'),model=$('model'),drawer=$('drawer'),login=$('login'),statusText=$('status')
const icon=d=>'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+d+'"/></svg>'
const up=icon('M12 20V4m-7 7 7-7 7 7')
$('send').innerHTML=up
$('attach').innerHTML=icon('M21 11 11 21a6 6 0 0 1-8-9L13 2a4 4 0 0 1 6 6L9 18a2 2 0 0 1-3-3L16 5')
$('history').insertAdjacentHTML('afterbegin',icon('M3 4v6h6M3 10a9 9 0 1 1 1 7M12 7v6l4 2'))
$('new').insertAdjacentHTML('afterbegin',icon('M5 12h14M12 5v14'))
document.querySelectorAll('nav button').forEach((b,i)=>{
 b.insertAdjacentHTML('afterbegin',icon(['M15 5l4 4M4 20l5-1L21 7l-4-4L5 15z','M9 18c0-5-4-4-4-10a7 7 0 0 1 14 0c0 6-4 5-4 10zM10 21h4','M2 5h13M8 2v3M12 5Q11 13 2 17M5 9l6 5M12 21l5-13 5 13m-8-4h6','M7 6l-6 6 6 6m10-12 6 6-6 6M14 3l-4 18'][i]))
 b.onclick=()=>draft(['次の内容をもとに、自然で読みやすい文章を書いてください。','次のテーマでアイデアを5つ提案してください。','次の文章を自然な英語に翻訳してください。','次の機能を実装するコードを書いて、使い方も説明してください。'][i]+'\n')
})
function draft(v){input.value=v;input.oninput();input.focus()}
input.oninput=()=>{input.style.height='auto';input.style.height=input.scrollHeight+'px'}
input.onkeydown=e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing&&matchMedia('(pointer:fine)').matches){e.preventDefault();$('composer').requestSubmit()}}
$('attach').onclick=()=>$('file').click()
$('file').onchange=async e=>{const f=e.target.files[0];if(!f)return;e.target.value='';if(f.size>48000||!/[.](txt|csv|md)$/i.test(f.name))return alert('短いテキストファイルを選択してください。');const v=input.value+'\n'+await f.text();if(v.length>12000)return alert('12,000文字以内にしてください。');draft(v)}
let chats=JSON.parse(localStorage.minamo||'[]'),chat,controller,pass=sessionStorage.pass||''
function remember(){
 if(chat){chat.id ||= crypto.randomUUID();sessionStorage.currentChat=chat.id}
 else sessionStorage.removeItem('currentChat')
}
function save(){try{localStorage.minamo=JSON.stringify(chats)}catch{alert('履歴を保存できません。古い履歴を削除してください。')}}
function button(label,fn){let b=document.createElement('button');b.textContent=label;b.onclick=fn;return b}
function render(){
 log.replaceChildren()
 document.body.classList.toggle('active',!!chat?.messages.length)
 for(const m of chat?.messages||[]){
 let a=document.createElement('article');a.className=m.role
 if(m.role==='assistant'){let b=document.createElement('b');b.textContent=m.name;a.append(b)}
 a.append(document.createTextNode(m.content))
 if(m.role==='assistant')a.append(button('コピー',async e=>{const b=e.currentTarget;await navigator.clipboard.writeText(m.content);b.textContent='コピーしました'}))
 log.append(a)}
 if(controller)log.append('回答を作成中…')
 else if(chat?.messages.at(-1)?.role==='user'){
 const note=document.createElement('article')
 note.setAttribute('role','alert')
 note.textContent=(chat.error==='利用上限です。時間を置いてください。'?'前回の送信が拒否されました。詳しい理由は記録されていません。':chat.error)||'回答の取得が中断されました。'
 if(['limited','billing','quota'].includes(chat.reason)){
 const link=document.createElement('a')
 link.href='https://console.groq.com/'
 link.target='_blank';link.rel='noopener noreferrer';link.textContent='Groqで利用状況を確認する'
 note.append(document.createElement('br'),link)
 }
 note.append(button('再送信',()=>{if(!controller)$('composer').requestSubmit()}))
 log.append(note)
 }
 log.scrollTop=log.scrollHeight
}
function openChat(c){if(controller)return;chat=c;if(c){
 model.value=c.model
 if(!model.value){
 model.selectedIndex=0
 c.model=model.value
 delete c.reason
 if(c.messages.at(-1)?.role==='user')c.error='前のサービスで回答を取得できませんでした。Groqで再送できます。'
 }
 }
 drawer.close();remember();save();draft(c?.messages.at(-1)?.role==='user'?c.messages.at(-1).content:'');render();statusText.textContent='Powered by Groq'}
$('new').onclick=()=>openChat(null)
drawer.querySelector('button').onclick=()=>drawer.close()
$('history').onclick=()=>{
 $('list').replaceChildren()
 if(!chats.length)$('list').textContent='まだ履歴はありません'
 for(const c of chats){const r=document.createElement('div');r.className='row';r.append(button(c.messages[0].content.slice(0,35),()=>openChat(c)),button('削除',()=>{if(confirm('この会話を削除しますか？')){chats=chats.filter(x=>x!==c);save();if(chat===c)openChat(null);r.remove()}}));$('list').append(r)}
 drawer.showModal()}
$('lock').onclick=()=>{sessionStorage.removeItem('pass');location.reload()}
function request(path,data,signal){return fetch('/'+path,{method:'POST',headers:{Authorization:'Bearer '+pass,'Content-Type':'application/json'},body:JSON.stringify(data),signal})}
login.oncancel=e=>e.preventDefault()
function restore(){
 if(!sessionStorage.currentChat)return
 const c=chats.find(x=>x.id===sessionStorage.currentChat)
 if(c)openChat(c)
}
if(!pass)login.showModal()
else restore()
$('auth').onsubmit=async e=>{e.preventDefault();pass=$('code').value.trim();try{
 if(!(await request('unlock')).ok){$('error').textContent='パスコードが違います。';return}
 sessionStorage.pass=pass;$('code').value='';login.close();if(!chat)restore();input.focus()
 }catch{$('error').textContent='接続できませんでした。'}}
$('composer').onsubmit=async e=>{
 e.preventDefault()
 if(controller){controller.abort();return}
 const content=input.value.trim();if(!content)return
 const prev=chat
 const history=[...(prev?.messages||[])]
 if(history.at(-1)?.role==='user')history.pop()
 chat={id:prev?.id,model:model.value,messages:[...history,{role:'user',content}]}
 chats=[chat,...chats.filter(c=>c!==prev)]
 remember();save()
 controller=new AbortController()
 for(const b of [model,$('history'),$('new'),$('attach'),input])b.disabled=true
 $('send').innerHTML=icon('M6 6H18V18H6Z');$('send').title='停止';statusText.textContent='回答を作成中…'
 input.value='';input.oninput();render()
 try{
 const messages=chat.messages.slice(-25);while(messages.length>1&&JSON.stringify(messages).length>85000)messages.splice(0,2)
 const r=await request('chat',{messages,model:model.value},controller.signal)
 if(r.status===401){login.showModal();throw Error('もう一度ログインしてください。')}
 const data=await r.json().catch(()=>({}))
 if(!data.answer){
 const wait=data.retryAfter?' 約'+data.retryAfter+'秒後に再送してください。':''
 chat.reason=data.reason
 const detail={
 size:'会話が長すぎます。入力を短くするか、新しいチャットを開始してください。',
 busy:'このサイトで複数の回答を処理中です。完了後に再送してください。',
 billing:'Groqの支払い設定または残高を確認してください。',
 quota:'Groqから利用枠に関するエラーが返りました。契約と利用枠を確認してください。'+wait,
 capacity:'Groqが混み合っています。'+(wait||'少し待って再送してください。'),
 rate:'Groqのリクエスト数またはトークン数の制限に達しました。'+(wait||'少し待って再送してください。'),
 limited:'Groqが送信を受け付けませんでした（429）。利用枠の消費や一時的な制限など、原因は特定できません。'
 }[data.reason]
 throw Error(detail||({401:'APIキーが無効です。',402:'APIの残高を確認してください。',413:'入力を短くしてください。',503:'サーバーが起動中です。少し待って再送してください。',504:'応答がタイムアウトしました。',403:'このモデルの利用権限を確認してください。',429:'サイトへの接続が制限されています。少し待って再送してください。',400:'入力を短くしてお試しください。'})[data.status||r.status]||'回答を取得できません。再送してください。')
 }
 chat.messages.push({role:'assistant',name:model.selectedOptions[0].text,content:data.answer})
 save();statusText.textContent='Powered by Groq'
 }catch(err){chat.error=err.name==='AbortError'?'停止しました。':err instanceof TypeError?'通信に失敗しました。接続を確認してください。':err.message
 save();input.value=content;input.oninput();statusText.textContent='入力内容を編集して再送できます'}
 finally{controller=null;for(const b of [model,$('history'),$('new'),$('attach'),input])b.disabled=false;$('send').innerHTML=up;$('send').title='送信';render()}
}
