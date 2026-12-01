// The strip uses the same 640 × 360 photograph coordinates as the About landing.
const eyeSettings = Object.freeze({
  eye: [319.57,140.87], faceWidth: 149, photoWidth: 640, photoHeight: 360,
  // Original About preset and xu.strip in main-Cm-r6kin.js.
  desktopFill: .74, mobileFill: .95, eyeHeight: .6, roll: 2.2,
  focus: 1.7, sweep: 1.3, lead: .15, reverse: .85, toFilm: .65,
  depth: .44, curve: 1.88, follow: .11, limit: 13, glow: 2,
  count: 300000, mobileCount: 120000
});

function createEyeCloud(canvas) {
  if (typeof PortfolioThree === "undefined" || typeof contactRelief === "undefined") return null;
  const {WebGLRenderer, RawShaderMaterial, BufferGeometry, BufferAttribute, Points, Camera, Scene, Vector2, GLSL3} = PortfolioThree;
  let renderer;
  try { renderer = new WebGLRenderer({canvas,alpha:true,premultipliedAlpha:false}); }
  catch { return null; }
  renderer.setClearColor(0,0);
  const cfg = eyeSettings;
  const atlas = contactRelief;
  const field = Uint8Array.from(atob(atlas.data),c=>c.charCodeAt(0));
  const count = matchMedia("(pointer: coarse)").matches ? cfg.mobileCount : cfg.count;
  const weights = new Float64Array(atlas.w*atlas.h);
  let total = 0;
  for (let i=0;i<weights.length;i++) {
    const darkness = 1-field[2*i]/255, depth = field[2*i+1]/255;
    total += darkness**1.5 * depth**.6;
    weights[i]=total;
  }
  const coords = new Float32Array(count*3), ink = new Float32Array(count*2);
  let state=24301, pixel=0;
  const random=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296);
  for (let i=0;i<count;i++) {
    const threshold=(i+random())*total/count;
    while (pixel<weights.length-1 && weights[pixel]<threshold) pixel++;
    coords[i*3]=atlas.x+pixel%atlas.w+random()-cfg.eye[0];
    coords[i*3+1]=Math.floor(pixel/atlas.w)+random()-cfg.eye[1];
    coords[i*3+2]=(field[pixel*2+1]/255)**cfg.curve;
    ink[i*2]=1-field[pixel*2]/255;
    ink[i*2+1]=random();
  }
  const geometry=new BufferGeometry();
  geometry.setAttribute("position",new BufferAttribute(coords,3));
  geometry.setAttribute("ink",new BufferAttribute(ink,2));
  const uniforms={
    viewport:{value:new Vector2()}, center:{value:new Vector2()}, orbit:{value:new Vector2()},
    brush:{value:Array.from({length:6},()=>new Vector2(-10000,-10000))},
    scale:{value:1}, roll:{value:0}, dpr:{value:1}, strength:{value:0}, radius:{value:1},
    depthScale:{value:cfg.depth}, glow:{value:cfg.glow}, sampleSpacing:{value:Math.sqrt(cfg.count/count)}
  };
  const material=new RawShaderMaterial({glslVersion:GLSL3,uniforms,transparent:true,depthWrite:false,depthTest:false,
    vertexShader:`
      precision highp float;
      in vec3 position; in vec2 ink;
      uniform vec2 viewport, center, orbit, brush[6];
      uniform float scale, roll, dpr, strength, radius, depthScale, glow, sampleSpacing;
      out float alpha;
      void main() {
        float z = (position.z-.38)*149.*depthScale;
        vec2 p = position.xy;
        p = vec2(p.x*cos(orbit.x)+z*sin(orbit.x), p.y*cos(orbit.y)-z*sin(orbit.y));
        float distanceToEye = (1./tan(radians(5.)))*viewport.y*.5/scale;
        p *= distanceToEye/max(distanceToEye-z,1.);
        vec2 xy = center + mat2(cos(roll),sin(roll),-sin(roll),cos(roll))*p*scale;
        float wear=0.;
        for(int i=0;i<6;i++){
          wear=max(wear, (1.-smoothstep(0.,radius,length(xy-brush[i])))*(1.-float(i)/6.));
        }
        gl_Position=vec4(xy/viewport*vec2(2.,-2.)+vec2(-1.,1.),0.,1.);
        float diameter=.5*scale*dpr*sampleSpacing*mix(.7,1.3,ink.y);
        gl_PointSize=max(1.,diameter);
        alpha=min(1.,diameter*diameter)*(.12+.7*pow(ink.x,1.5))*mix(.35,1.,position.z)
              *(1.+glow*wear*strength);
      }`,
    fragmentShader:`
      precision highp float;
      in float alpha; out vec4 color;
      void main(){
        float mask=1.-smoothstep(.28,.5,length(gl_PointCoord-.5));
        color=vec4(.16,.12,.085,alpha*mask);
      }`});
  const points=new Points(geometry,material);points.frustumCulled=false;
  const scene=new Scene();scene.add(points);
  const camera=new Camera();
  return {draw(w,h,frame,look,trail,amount,brushRadius) {
    const ratio=Math.min(devicePixelRatio,2);
    if (uniforms.viewport.value.x!==w || uniforms.viewport.value.y!==h || uniforms.dpr.value!==ratio) {
      renderer.setPixelRatio(ratio);renderer.setSize(w,h,false);
      uniforms.viewport.value.set(w,h);uniforms.dpr.value=ratio;
    }
    uniforms.center.value.set(frame.x,frame.y);uniforms.roll.value=frame.roll;
    uniforms.scale.value=frame.scale;uniforms.orbit.value.set(...look);
    uniforms.strength.value=amount;uniforms.radius.value=brushRadius;
    uniforms.brush.value.forEach((v,i)=>v.copy(trail[i]));
    renderer.render(scene,camera);
  }};
}

function createContactEyes() {
  const cfg=eyeSettings, root=document.documentElement;
  const section=document.querySelector(".contact-screen"), slot=section.querySelector(".backdrop-eyes-layer");
  const stage=section.querySelector(".eye-stage"), photo=stage.querySelector(".eye-photo"), image=photo.firstElementChild;
  const canvas=stage.querySelector("canvas");
  const gradient=stage.querySelector("linearGradient"), field=stage.querySelector("#eye-wipe-field");
  const disp=stage.querySelector("feDisplacementMap");
  const noise=stage.querySelector("feTurbulence");
  const reduced=matchMedia("(prefers-reduced-motion: reduce)");
  const fine=matchMedia("(hover: hover) and (pointer: fine)");
  const narrow=matchMedia("(orientation: portrait), (max-width: 767px)");
  const outline=section.querySelector(".eye-outline");
  const smooth=(v)=>Math.min(1,Math.max(0,v));
  const mix=(a,b,t)=>a+(b-a)*t;
  const cubic=t=>t<.5?4*t*t*t:1-Math.pow(-2*t+2,3)/2;
  let cloud, active=false, running, startView, focus=1, sweep=1;
  let aim=[0,0], look=[0,0], brushAmount=0, inside=false;
  const trail=Array.from({length:6},()=>({x:-10000,y:-10000}));
  function prepare(){
    if (cloud!==undefined) return;
    cloud=createEyeCloud(canvas);
    stage.toggleAttribute("data-cloud",Boolean(cloud));
  }
  canvas.addEventListener("webglcontextlost",e=>{e.preventDefault();cloud=null;stage.removeAttribute("data-cloud");});
  canvas.addEventListener("webglcontextrestored",()=>{cloud=undefined;if(active){prepare();wake();}});
  function aboutView(){
    const landing=document.querySelector(".shot-landing");
    const r=landing.getBoundingClientRect();
    const [ax,ay]=getComputedStyle(landing).objectPosition.split(" ").map(parseFloat);
    const scale=Math.max(r.width/cfg.photoWidth,r.height/cfg.photoHeight);
    return {x:r.x+(r.width-640*scale)*ax/100+cfg.eye[0]*scale,
      y:r.y+(r.height-360*scale)*ay/100+cfg.eye[1]*scale,scale,split:narrow.matches?r.bottom:r.right};
  }
  function wake(){motionFrames.request(draw);}
  function draw(now,dt){
    if (!active) return;
    const w=stage.clientWidth,h=stage.clientHeight;
    if (!w || !h) return;
    if (running) {
      const t=Math.max(0,(now-running.start)*portfolioMotion.route.speed/1000);
      if (running.back) {
        if (running.film) {
          const remaining=1-cubic(smooth(t/(cfg.focus*cfg.toFilm)));
          focus=running.fromFocus*remaining;
          sweep=running.fromSweep*remaining;
          if (running.scrollTop) section.scrollTop=running.scrollTop*remaining;
        } else {
          focus=running.fromFocus*(1-smooth(t/(cfg.focus*cfg.reverse)))**4;
          sweep=running.fromSweep*(1-smooth(t/cfg.sweep))**3;
        }
      } else {
        focus=mix(running.fromFocus,1,motionBezier(smooth((t-running.delay)/cfg.focus),[.45,0,.1,1]));
        sweep=mix(running.fromSweep,1,cubic(smooth((t-running.delay)/cfg.sweep)));
      }
      root.style.setProperty("--about-eye-ink",String(running.back ? 1-smooth(focus*4) : 1-smooth(t/.6)));
      if ((running.back && focus===0 && sweep===0) || (!running.back && focus===1 && sweep===1)) {
        const {back,done}=running; running=null;
        done?.();
        delete root.dataset.eyeFocus;
        if (back){active=false;return;}
      }
    }
    const dest={x:slot.offsetLeft+slot.offsetWidth/2,y:slot.offsetTop+slot.offsetHeight*cfg.eyeHeight,
      scale:slot.offsetWidth*(narrow.matches?cfg.mobileFill:cfg.desktopFill)/cfg.faceWidth};
    const from=typeof startView==="function"?startView():startView||dest;
    const scale=1/mix(1/from.scale,1/dest.scale,focus);
    const frame={x:w/2+mix((from.x-w/2)/from.scale,(dest.x-w/2)/dest.scale,focus)*scale,
      y:h/2+mix((from.y-h/2)/from.scale,(dest.y-h/2)/dest.scale,focus)*scale,
      scale,roll:cfg.roll*Math.PI/180*focus};
    stage.style.clipPath=`inset(${slot.offsetTop*focus}px ${(w-slot.offsetLeft-slot.offsetWidth)*focus}px ${(h-slot.offsetTop-slot.offsetHeight)*focus}px ${slot.offsetLeft*focus}px)`;
    image.style.transform=`translate(${frame.x}px,${frame.y}px) rotate(${frame.roll}rad) scale(${scale}) translate(${-cfg.eye[0]}px,${-cfg.eye[1]}px)`;
    if(sweep<1){
      const vertical=narrow.matches, axis=vertical?h:w;
      const softness=vertical?260/844:800/1920, roughness=vertical?80/844:300/1920;
      const envelope=Math.sin(Math.PI*sweep);
      const edge=mix(from.split||0,-axis*(softness/2+roughness+.01),sweep);
      const halfBand=Math.max(.5,axis*softness*envelope/2);
      gradient.setAttribute("x1",vertical?0:edge-halfBand);
      gradient.setAttribute("x2",vertical?0:edge+halfBand);
      gradient.setAttribute("y1",vertical?edge-halfBand:0);
      gradient.setAttribute("y2",vertical?edge+halfBand:0);
      field.setAttribute("width",w);field.setAttribute("height",h);
      disp.setAttribute("scale",axis*roughness*envelope);
      noise.setAttribute("baseFrequency",vertical?".065 .009":".009 .065");
      photo.style.maskImage="url(#eye-wipe)";
    }
    photo.style.opacity=sweep===1?(cloud?0:1):1;
    if (!cloud && sweep===1) photo.style.maskImage="none";
    stage.classList.toggle("eye-static",!cloud && sweep===1);
    outline.style.left=slot.offsetLeft*focus+"px";
    outline.style.top=slot.offsetTop*focus+"px";
    outline.style.width=mix(w,slot.offsetWidth,focus)+"px";
    outline.style.height=mix(h,slot.offsetHeight,focus)+"px";
    outline.style.opacity=String(Math.min(1,focus*2.5));
    const k=motionFollow(cfg.follow,dt);
    const gain=inside?1:0;
    brushAmount=mix(brushAmount,gain,k);
    look=look.map((v,i)=>Math.abs(v-aim[i])<.00005?aim[i]:mix(v,aim[i],k));
    let drifting=false;
    for(let i=1;i<trail.length;i++){
      const p=trail[i],prior=trail[i-1];
      if(Math.hypot(prior.x-p.x,prior.y-p.y)>.25){
        p.x=mix(p.x,prior.x,k);p.y=mix(p.y,prior.y,k);drifting=true;
      }
    }
    cloud?.draw(w,h,frame,look,trail,brushAmount,slot.offsetHeight*.26);
    if(running||drifting||look.some((v,i)=>v!==aim[i])||Math.abs(brushAmount-gain)>.001)motionFrames.request(draw,now);
  }
  function resetPointer(){inside=false;aim=[0,0];if(active)wake();}
  section.addEventListener("pointermove",event=>{
    if(!active || running || reduced.matches || !fine.matches || event.pointerType!=="mouse")return;
    const r=slot.getBoundingClientRect(), x=(event.clientX-r.left)/r.width,y=(event.clientY-r.top)/r.height;
    // The camera follows the page pointer; the brush acts only over the eyes.
    const angle=cfg.limit*Math.PI/180;
    aim=[(2*event.clientX/innerWidth-1)*angle,(1-2*event.clientY/innerHeight)*angle];
    const hit=x>=0&&x<=1&&y>=0&&y<=1;
    if(hit){
      const pos={x:event.clientX-stage.getBoundingClientRect().left,y:event.clientY-stage.getBoundingClientRect().top};
      if(!inside)trail.forEach(p=>Object.assign(p,pos)); else Object.assign(trail[0],pos);
    }
    inside=hit;wake();
  },{passive:true});
  section.addEventListener("pointerleave",resetPointer);
  section.addEventListener("scroll",resetPointer,{passive:true});
  window.addEventListener("blur",resetPointer);
  window.addEventListener("resize",()=>{if(active)wake();});
  reduced.addEventListener("change",()=>{
    if(!active)return;
    running?.done?.();
    running=null;delete root.dataset.eyeFocus;look=aim=[0,0];inside=false;brushAmount=0;
    active=root.dataset.screen==="contacts";focus=sweep=1;wake();
  });
  function filmFocus(back) {
    prepare();
    active=true; inside=false; look=aim=[0,0]; brushAmount=0;
    if (!back) section.scrollTop=0;
    startView=()=>{
      const w=stage.clientWidth,h=stage.clientHeight;
      const scale=Math.max(w/cfg.photoWidth,h/cfg.photoHeight);
      return {scale,x:(w-cfg.photoWidth*scale)/2+cfg.eye[0]*scale,
        y:(h-cfg.photoHeight*scale)/2+cfg.eye[1]*scale,split:narrow.matches?h:w};
    };
    focus=sweep=back?1:0;
    root.dataset.eyeFocus=back?"out":"in";
    return new Promise(done=>{
      running={film:true,back,done,fromFocus:focus,fromSweep:sweep,scrollTop:section.scrollTop,delay:0,
        start:performance.now()+(back?portfolioMotion.route.eyeExitLeadMs:0)};
      draw(performance.now(),0);
    });
  }
  return {aboutView,filmFocus,route(previous,next,origin,initial){
    if(next===previous && !initial && active)return;
    motionFrames.cancel(draw);
    const reversing=Boolean(running);
    running=null;delete root.dataset.eyeFocus;
    active=next==="contacts" || (previous==="contacts"&&next==="about"&&!reduced.matches);
    inside=false;look=aim=[0,0];brushAmount=0;
    if(!active){
      if(next==="about")prepare();
      return;
    }
    prepare();
    const back=next==="about";
    if(next==="contacts")section.scrollTop=0;
    if(!initial&&!reduced.matches&&(previous==="about" || back)){
      section.scrollTop=0;
      startView=back?aboutView():origin;
      if(!reversing)focus=sweep=back?1:0;
      root.dataset.eyeFocus=back?"out":"in";
      running={start:performance.now(),back,fromFocus:focus,fromSweep:sweep,delay:reversing?0:cfg.lead};
    }else {startView=null;focus=sweep=1;}
    draw(performance.now(),0);
  }};
}
