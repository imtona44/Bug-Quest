const O='#1a1c2c',Wt='#f4f4f4';
const E=(cx,cy,rx,ry)=>(x,y)=>((x+.5-cx)/rx)**2+((y+.5-cy)/ry)**2<=1;
const R=(a,b,c,d)=>(x,y)=>x>=a&&x<=c&&y>=b&&y<=d;
const U=(...f)=>(x,y)=>f.some(g=>g(x,y));
const D=(a,b)=>(x,y)=>a(x,y)&&!b(x,y);
const I=(a,b)=>(x,y)=>a(x,y)&&b(x,y);
const L=(x0,y0,x1,y1,t)=>(x,y)=>{const px=x+.5,py=y+.5,dx=x1-x0,dy=y1-y0;let u=((px-x0)*dx+(py-y0)*dy)/(dx*dx+dy*dy);u=Math.max(0,Math.min(1,u));return Math.hypot(px-(x0+u*dx),py-(y0+u*dy))<=t};
const TR=(ax,ay,bx,by,cx,cy)=>(x,y)=>{const px=x+.5,py=y+.5,s=(p,q,r,s2,t,u)=>(p-t)*(s2-u)-(r-t)*(q-u);const d1=s(px,py,ax,ay,bx,by),d2=s(px,py,bx,by,cx,cy),d3=s(px,py,cx,cy,ax,ay);return !((d1<0||d2<0||d3<0)&&(d1>0||d2>0||d3>0))};
const M=(f,W)=>(x,y)=>f(W-1-x,y)||f(x,y);
const RP={green:[O,'#257179','#38b764','#a7f070'],cyan:[O,'#3b5dc9','#41a6f6','#73eff7'],mint:[O,'#2d6b66','#9fe1cb','#e1f5ee'],coral:[O,'#b13e53','#ef7d57','#ffcd75'],gold:[O,'#b86f50','#ffcd75','#fff4c4'],brown:[O,'#5d3a1a','#8a5a2b','#b9824a'],steel:[O,'#333c57','#566c86','#94b0c2'],red:[O,'#5e1818','#b13e53','#ef7d57'],navy:[O,'#1f2547','#29366f','#3b5dc9'],dark:[O,'#1f2433','#333c57','#566c86'],pink:[O,'#72243e','#d4537e','#f4c0d1'],tan:[O,'#8a5a2b','#d9a066','#f4dcb0'],owl:[O,'#5d3a1a','#a0693a','#d9a066'],skin:[O,'#c98e6b','#f4c7a1','#ffe2c4'],bone:[O,'#b86f50','#f4dcb0','#fff4e0'],robe:[O,'#14261c','#1f3b2a','#2f5a3e'],silver:[O,'#566c86','#94b0c2','#f4f4f4'],jeans:[O,'#1f2547','#29366f','#3b5dc9'],black:[O,O,'#262b3a','#333c57'],mouth:[O,O,'#3a1520','#5e1818']};
function make(W,parts,stamps){const id=new Array(W*W).fill(-1),col=new Array(W*W).fill(null);
 const bb=parts.map(p=>{let a=W,b=W,c=-1,d=-1;for(let y=0;y<W;y++)for(let x=0;x<W;x++)if(p.f(x,y)){a=Math.min(a,x);b=Math.min(b,y);c=Math.max(c,x);d=Math.max(d,y)}return[a,b,c,d]});
 parts.forEach((p,i)=>{for(let y=0;y<W;y++)for(let x=0;x<W;x++)if(p.f(x,y))id[y*W+x]=i});
 for(let y=0;y<W;y++)for(let x=0;x<W;x++){const i=id[y*W+x];if(i<0)continue;const p=parts[i],r=p.r,[a,b,c,d]=bb[i];const k2=Math.max(1,Math.round(Math.min(c-a,d-b)/8));let k=r[2];if(!p.f(x+k2,y+k2)||!p.f(x+1,y+2))k=r[1];else if(!p.f(x-k2,y-k2))k=r[3];if(p.flat)k=r[2];if(p.pat&&p.pat(x,y))k=r[1];
  for(const[dx,dy]of[[1,0],[-1,0],[0,1],[0,-1]]){const X=x+dx,Y=y+dy;if(X<0||Y<0||X>=W||Y>=W||id[Y*W+X]<0||id[Y*W+X]<i){k=r[0];break}}col[y*W+x]=k}
 for(const s of (stamps||[])){s.rows.forEach((row,dy)=>{[...row].forEach((ch,dx)=>{if(ch==='.')return;const X=s.x+dx,Y=s.y+dy;if(X<0||Y<0||X>=W||Y>=W)return;col[Y*W+X]=(s.c&&s.c[ch])||{o:O,w:Wt,x:O}[ch]||ch})})}
 return col}
function svg(col,W,size){let h='';for(let y=0;y<W;y++){let x=0;while(x<W){const c=col[y*W+x];if(!c){x++;continue}let e=x;while(e+1<W&&col[y*W+e+1]===c)e++;h+=`<rect x="${x}" y="${y}" width="${e-x+1}" height="1" fill="${c}"/>`;x=e+1}}return `<svg width="${size}" height="${size}" viewBox="0 0 ${W} ${W}" shape-rendering="crispEdges">${h}</svg>`}
const eye=(x,y,iris,slit)=>({x,y,c:{I:iris},rows:slit?[".oooo.","oIIIIo","oIwxIo","oIIxIo","oIIxIo",".oooo."]:[".oooo.","owIIwo","oIwxIo","oIxxIo","owIIwo",".oooo."]});
const mini=(x,y)=>({x,y,rows:[".oo.","owxo","oxxo",".oo."]});
