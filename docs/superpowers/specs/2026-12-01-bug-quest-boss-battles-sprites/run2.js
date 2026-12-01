const fs=require('fs');
eval(['engine.js','designs.js','designs3.js'].map(f=>fs.readFileSync(f,'utf8')).join('\n')+';global.make=make;global.svg=svg;global.HERO=HERO;global.BOSSES=BOSSES;');
const PAL=[['#1b625c','#3f8f87','#7fd1c7'],['#7a5a00','#c4912b','#ffcf4a'],['#5a1a10','#8a2a1a','#c4412b'],['#3b3557','#6f6894','#b9b2d4'],['#8f8466','#c9bfa3','#f4efe1'],['#2f5e1c','#5a9e3a','#9fe17a']];
const card=(inner,txt,c)=>`<div class="card" style="border-top:6px solid ${c||'#566c86'}">${inner}<p>${txt}</p></div>`;
const html=`<html><body style="background:#f4efe1;font-family:monospace;width:1000px;margin:8px"><style>.g{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}.card{background:#1b2236;padding:8px;color:#f4efe1;font-size:13px;text-align:center}.card p{margin:4px 0 0}.card p span{color:#94b0c2}</style>
<div class="g">${card(svg(make(32,HERO.p,HERO.s),32,192),`${HERO.n}<br><span>${HERO.d}</span>`)}${BOSSES.map(b=>card(svg(make(48,b.p,b.s),48,192),`World ${b.w} · ${b.n}<br><span>${b.d}</span>`,PAL[b.w-1][1])).join('')}</div></body></html>`;
fs.writeFileSync('sheet2.html',html);console.log('ok');
