(() => {
  'use strict';
  const canvas = document.getElementById('quantum-background');
  if (!canvas) return;
  const ctx = canvas.getContext('2d', { alpha: true });
  if (!ctx) return;

  const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches || false;
  let width=0,height=0,dpr=1,frame=0,raf=0,particles=[];

  const createParticles = () => {
    const count = Math.min(460, Math.max(220, Math.round(width * height / 5200)));
    particles = Array.from({length:count},()=>({
      x:Math.random()*width,
      y:Math.random()*height,
      vx:(Math.random()-.5)*.12,
      vy:(Math.random()-.5)*.12,
      radius:.35+Math.random()*1.15,
      alpha:.18+Math.random()*.48,
      phase:Math.random()*Math.PI*2,
      twinkle:.004+Math.random()*.012,
      glow:Math.random()<.075,
      depth:.25+Math.random()*.75
    }));
  };

  const resize = () => {
    width=Math.max(1,window.innerWidth);
    height=Math.max(1,window.innerHeight);
    dpr=Math.min(window.devicePixelRatio||1,1.5);
    canvas.width=Math.round(width*dpr);
    canvas.height=Math.round(height*dpr);
    canvas.style.width=`${width}px`;
    canvas.style.height=`${height}px`;
    ctx.setTransform(dpr,0,0,dpr,0,0);
    createParticles();
    render();
  };

  const render = () => {
    ctx.clearRect(0,0,width,height);
    for(const p of particles){
      const shimmer=reducedMotion ? .82 : (.58+.42*Math.sin(frame*p.twinkle+p.phase));
      const opacity=p.alpha*shimmer*(.48+p.depth*.52);
      const radius=p.radius*(.82+shimmer*.28);

      if(p.glow){
        const halo=ctx.createRadialGradient(p.x,p.y,0,p.x,p.y,radius*7);
        halo.addColorStop(0,`rgba(255,255,255,${opacity*.5})`);
        halo.addColorStop(.2,`rgba(226,239,246,${opacity*.17})`);
        halo.addColorStop(1,'rgba(255,255,255,0)');
        ctx.fillStyle=halo;
        ctx.fillRect(p.x-radius*7,p.y-radius*7,radius*14,radius*14);
      }
      ctx.beginPath();
      ctx.arc(p.x,p.y,radius,0,Math.PI*2);
      ctx.fillStyle=`rgba(245,250,253,${opacity})`;
      ctx.fill();
    }
  };

  const draw = () => {
    if(document.hidden)return;
    if(!reducedMotion){
      for(const p of particles){
        p.x+=p.vx*p.depth;
        p.y+=p.vy*p.depth;
        if(p.x<-4)p.x=width+4;
        if(p.x>width+4)p.x=-4;
        if(p.y<-4)p.y=height+4;
        if(p.y>height+4)p.y=-4;
      }
      frame++;
    }
    render();
    if(!reducedMotion)raf=requestAnimationFrame(draw);
  };

  const start = () => {
    if(reducedMotion||document.hidden||raf)return;
    raf=requestAnimationFrame(draw);
  };
  const stop = () => {
    if(raf)cancelAnimationFrame(raf);
    raf=0;
  };

  resize();
  start();
  window.addEventListener('resize',resize,{passive:true});
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden)stop();
    else start();
  });
})();
