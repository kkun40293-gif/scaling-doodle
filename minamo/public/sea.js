for(const canvas of document.querySelectorAll('.fish')){
 const c=canvas.getContext('2d')
 const rows=[
 '             rrrrr',
 '           rroooor',
 '         rrrrrrrrrrrr',
 ' rrr   rroooooooooooorr',
 ' rooorrroooowwwwooooooor',
 '  roorooowwooooooooooooor',
 '  rrorooooooooooooooooooor',
 '   rrooooooooorrooooobboor',
 '   rrooooooorrooroooobboor',
 '   rrooooooorooorooopppoor',
 '  rrorooooooorrrwwwwwwbwwb',
 '  roorroooowwwwwwwwwwwwbbr',
 ' rooorrroowwwwwwwwwwwwwwr',
 ' rrr   rrwwwwwwwwwwwwwrr',
 '         rrrrrrrrrrrrr',
 '             rooor',
 '             rrrr']
 rows.forEach((row,y)=>[...row].forEach((p,x)=>{if(p!==' '){c.fillStyle=({r:'#e84a35',o:'#ff7850',w:'#fff4da',b:'#243348',p:'#fd4b42'})[p];c.fillRect(x+1,y+2,1,1)}}))
}
function paint(){
 const el=document.getElementById('sea'),s=innerWidth<650?2:3,w=el.width=Math.ceil(innerWidth/s),h=el.height=Math.floor(Math.min(210,innerHeight*.22)/s),c=el.getContext('2d'),y=Math.floor(h*.57)
 let seed=312
 const random=()=>((seed=seed*16807%2147483647)/2147483647)
 function box(x,t,a,b,color){c.fillStyle=color;c.fillRect(Math.floor(x),Math.floor(t),Math.ceil(a),Math.ceil(b))}
 for(const [x,t] of [[0,.15],[.17,.48],[.95,.2],[.74,.44]]){
 for(let i=0;i<26;i++){let d=random()*64-32;box(w*x+d,h*t+Math.abs(d)*.42+random()*6,13,18,'#ffffff')}}
 for(let i=0;i<w;i++){
 let k=Math.min(i,w-i),z=Math.round(16-k*.15+Math.sin(i*.1)*2+Math.sin(i*.27))
 if(z>0)box(i,y-z,1,z,'#a8e1ef')
 }
 for(let j=y;j<h;j++){const t=(j-y)/(h-y);box(0,j,w,1,t<.12?'#96e5ed':t<.36?'#65d8e9':t<.65?'#43c8e4':'#27b4d8')
 for(let i=0;i<w/20;i++)box(random()*w,j,random()*13,1,random()<.48?'#ffffff88':'#088fc420')}
 function boat(x,t){
 for(let j=0;j<15;j++){box(x-1,t-17+j,1,17-j,'#36688c');box(x-3-Math.floor(j*.6),t-17+j,1+j*.6,1,'white');if(j>4)box(x+1,t-17+j,(j-4)*.65,1,'#ff7353')}
 box(x-1,t-19,5,2,'#ff6043');box(x-13,t-1,24,1,'white');box(x-12,t,22,2,'#365e80');box(x-10,t+2,18,1,'#204465');box(x-14,t+4,23,1,'#fff');box(x-8,t+6,10,1,'#fff9')}
 boat(w*.78,y+4)
 for(const [x,t] of [[.15,.2],[.21,.1],[.25,.28],[.85,.14]]){for(let i=0;i<4;i++){box(w*x+i,h*t+i*.7,2,1,'#689eb7');box(w*x+7-i,h*t+i*.7,2,1,'#689eb7')}}
}
paint();window.addEventListener('resize',paint)
