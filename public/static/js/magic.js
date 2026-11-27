(() => {
  "use strict";
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const coarse = window.matchMedia("(pointer: coarse)").matches;
  const canvas = document.createElement("canvas");
  canvas.id = "magic-canvas"; canvas.setAttribute("aria-hidden", "true");
  document.body.prepend(canvas);
  const ctx = canvas.getContext("2d", { alpha: true });
  if (!ctx) return;
  let w=0,h=0,dpr=1,raf=0,last=0;
  const motes = Array.from({length: reduced ? 20 : 64}, () => ({
    x:Math.random(), y:Math.random(), r:.7+Math.random()*1.7,
    vx:(Math.random()-.5)*.00012, vy:-.00012-Math.random()*.00018,
    phase:Math.random()*Math.PI*2, speed:.0007+Math.random()*.0015
  }));
  function resize(){dpr=Math.min(window.devicePixelRatio||1,1.7);w=innerWidth;h=innerHeight;canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);canvas.style.width=w+"px";canvas.style.height=h+"px";ctx.setTransform(dpr,0,0,dpr,0,0)}
  function draw(time){raf=0;if(document.hidden)return;const dt=Math.min(34,time-last||16);last=time;ctx.clearRect(0,0,w,h);for(const p of motes){p.x+=p.vx*dt;p.y+=p.vy*dt;if(p.y<-.03){p.y=1.03;p.x=Math.random()}if(p.x<-.03)p.x=1.03;if(p.x>1.03)p.x=-.03;const a=.28+(Math.sin(time*p.speed+p.phase)+1)*.25,x=p.x*w,y=p.y*h;ctx.beginPath();ctx.fillStyle=`rgba(226,202,255,${a})`;ctx.shadowColor="rgba(185,143,255,.8)";ctx.shadowBlur=p.r*5;ctx.arc(x,y,p.r*(.8+a*.4),0,Math.PI*2);ctx.fill();if(!reduced&&p.r>1.8){ctx.strokeStyle=`rgba(226,202,255,${a*.38})`;ctx.lineWidth=.6;ctx.beginPath();ctx.moveTo(x-3,y);ctx.lineTo(x+3,y);ctx.moveTo(x,y-3);ctx.lineTo(x,y+3);ctx.stroke()}}ctx.shadowBlur=0;if(!reduced)raf=requestAnimationFrame(draw)}
  function start(){if(!raf)raf=requestAnimationFrame(draw)}function stop(){if(raf)cancelAnimationFrame(raf);raf=0}
  resize();start();window.addEventListener("resize",resize,{passive:true});document.addEventListener("visibilitychange",()=>document.hidden?stop():start());
  if(!reduced&&!coarse){const stage=document.querySelector(".butterfly-stage"),art=document.querySelector(".hero-art"),cursor=document.createElement("span");cursor.className="magic-cursor";cursor.setAttribute("aria-hidden","true");document.body.appendChild(cursor);document.addEventListener("pointermove",e=>{cursor.style.left=e.clientX+"px";cursor.style.top=e.clientY+"px"},{passive:true});document.querySelectorAll("a,button,.social-card").forEach(el=>{el.addEventListener("pointerenter",()=>cursor.classList.add("is-hover"));el.addEventListener("pointerleave",()=>cursor.classList.remove("is-hover"))});if(stage&&art){art.addEventListener("pointermove",e=>{const r=art.getBoundingClientRect(),x=(e.clientX-r.left)/r.width-.5,y=(e.clientY-r.top)/r.height-.5;stage.style.transform=`rotateY(${x*9}deg) rotateX(${-y*8}deg)`},{passive:true});art.addEventListener("pointerleave",()=>stage.style.transform="")}
    document.addEventListener("pointerdown",e=>{if(e.target.closest("a,button"))return;const s=document.createElement("span");s.setAttribute("aria-hidden","true");Object.assign(s.style,{position:"fixed",left:e.clientX+"px",top:e.clientY+"px",zIndex:98,pointerEvents:"none",color:"#e8d6ff",fontSize:"17px",textShadow:"0 0 14px #b58cff",transform:"translate(-50%,-50%)",transition:"opacity .55s, transform .55s"});s.textContent="✦";document.body.appendChild(s);requestAnimationFrame(()=>{s.style.opacity="0";s.style.transform="translate(-50%,-90%) scale(1.8)"});setTimeout(()=>s.remove(),600)});
  }
  if(reduced){stop();draw(performance.now())}
})();
