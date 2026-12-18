import React, {useEffect,useRef} from 'react';

export const monsters = [
  ['深淵噬菌者','噬菌體','544899 8479da c4bcff 5bfbe6'],
  ['瘟疫之眼','球形病毒','70365d bc4976 ff9294 ffda62'],
  ['腐化母巢','寄生真菌','286265 40aa8c 95ee9e ffbb65'],
  ['血海寄生者','寄生蟲','842f4e d45252 ff9964 ffea91'],
  ['異變原生體','原生生物','215588 388fc0 78dce0 f7a7ef'],
  ['虛空螺旋','螺旋菌','443995 8354bc e786f7 73fff2'],
  ['終焉病原體','異形病毒','51377a 9252a7 e79abb ffce66']
];

// Work in whole pixels. The tentacles are articulated along their length,
// while the cuticle, tentacle rings and pupils each have their own palette.
function paintMonster(ctx,form,phase,t,special) {
  const [shadow,mid,light,fire]=monsters[form][2].split(' ').map(s=>'#'+s);
  const ink='#16162e',deep='#292341',white='#fff8cf', eye=phase===3?'#ff795b':fire;
  const {sin,cos,round,PI}=Math;
  const dot=(x,y,w,h,c)=>{ctx.fillStyle=c;ctx.fillRect(round(x),round(y),round(w),round(h))};
  function oval(x,y,a,b,c) {
    for(let i=-b;i<=b;i++) {
      const n=round(a*Math.sqrt(1-i*i/(b*b)));
      dot(x-n,y+i,2*n+1,1,c);
    }
  }
  function orb(x,y,r,h=r) {
    oval(x,y,r+1,h+1,ink);
    oval(x,y,r,h,shadow);
    oval(x,y-h*.23,r-1,Math.max(1,round(h*.72)),mid);
    dot(x-r*.54,y-h*.7,Math.max(1,r*.42),1,light);
  }
  function limb(points,r,metal=false) {
    const trail=[];
    for(let i=0;i<points.length-1;i++) {
      const [x,y]=points[i], [u,v]=points[i+1];
      const count=Math.max(1,round(Math.hypot(u-x,v-y)));
      for(let j=0;j<=count;j++) trail.push([x+(u-x)*j/count,y+(v-y)*j/count]);
    }
    for(let layer=0;layer<2;layer++) trail.forEach(([x,y],i)=>{
      const radius=Math.max(1,round(r*(1-i/trail.length*.94)));
      if(!layer) return oval(x,y,radius+1,radius+1,ink);
      oval(x,y,radius,radius,metal?deep:shadow);
      dot(x-radius*.6,y-radius,Math.max(1,radius),1,i%6===0?light:mid);
      if (i%8===3) dot(x,y+radius-1,2,1,fire);
    });
  }
  function gaze(x,y,r) {
    const h=Math.max(2,round(r*.73));
    oval(x,y,r+3,h+3,ink); oval(x,y,r+1,h+1,deep);
    oval(x,y,r,h,eye); oval(x,y,r-1,Math.max(1,h-1),white);
    oval(x-1,y,Math.max(1,round(r*.55)),h,eye);
    oval(x-1+round(sin(t)),y,Math.max(1,round(r*.25)),h,ink);
    dot(x-2,y-h+1,r>6?3:1,r>6?2:1,'#fff');
  }
  const sway=round(3*sin(t)), cx=64,cy=47;
  ctx.clearRect(0,0,128,112);
  // Transitions at 75%, 50% and 25% add fins, eyes and long tendrils.
  if (phase) for (const s of [-1,1]) {
    for (let i=0;i<phase+1;i++) {
      const x=cx+s*(49+i*3), y=13+i*17+sway*s;
      limb([[cx+s*12,50],[cx+s*40,46+i*3],[x,y]],6);
      if (phase>=2) gaze(x,y,4);
    }
    if (phase===3) limb([[cx,50],[cx+s*42,81],[cx+s*58,73+sway],[cx+s*49,101]],5);
  }
  // A ring of irregular luminous motes, with more sparks in the final phase.
  for(let i=0;i<16+phase*9;i++) {
    const a=i*2.399+t*.13,d=39+i%16;
    const x=cx+d*cos(a),y=cy+6+d*.87*sin(a);
    dot(x,y,i%3?1:2,i%3?1:2,i%2?fire:light);
    if(i%5===2){dot(x-2,y,5,1,light);dot(x,y-2,1,5,light)}
  }
  for(const s of [-1,1]) {
    if(form===6) {
      for(let i=0;i<5;i++){
        limb([[64+s*9,57],[64+s*38,31+i*5],[64+s*(58-i*3),9+i*10+sway]],8-i);
      }
    }
    for(let i=0;i<3;i++) {
      const end=99-i*15+sway*s;
      const base=64+s*(9+i*5);
      if(form===0) {
        limb([[64,64],[base+s*15,48+i*6],[base+s*22,60+i*6],[base+s*18,100-i*6]],5,true);
        orb(base+s*15,48+i*6,3);
      } else {
        const points=[];
        for(let k=0;k<=20;k++) {
          const f=k/20, a=PI*f;
          points.push([base+s*((13+i*7)*f+sin(a*2.4+t+s+i)*f*11),
            54+(end-54)*f+6*sin(a*2+t+i)*f]);
        }
        limb(points,6);
      }
    }
    limb([[64+s*13,44],[64+s*35,40],[64+s*43,24+sway],[64+s*39,16+sway],[64+s*34,21+sway]],4);
  }
  if(form===0) {
    for(let i=0;i<6;i++) orb(64,71-i*4,11-i%2*2,3);
    for(let i=-20;i<=20;i++) {
      const w=23-Math.max(0,Math.abs(i)-10);
      dot(64-w,35+i,2*w+1,1,ink);
      if(Math.abs(i)<19) {
        dot(66-w,35+i,2*w-3,1,shadow);
        dot(66-w,35+i,w,1,mid);
        dot(67-w,35+i,3,1,light);
      }
    }
    gaze(64,35,11);
  } else if(form===3 || form===5) {
    for(let i=32;i>=0;i--) {
      const f=i/32,a=f*PI*3+t*.35,r=round(5+(1-f)*9);
      const x=cx+sin(a)*(17+f*9),y=28+f*57;
      orb(x,y,r,Math.max(4,r-3)); dot(x-4,y-2,4,2,eye);
    }
    const x=64+sin(t*.35)*17;
    orb(x,30,20,18);
    if(form===3) {
      oval(x,30,15,14,ink);
      for(let i=0;i<16;i++){
        const a=i*PI/8;
        for(let j=0;j<6;j++) dot(x+cos(a)*(15-j),30+sin(a)*(14-j),j>3?1:3,2,white);
      }
      gaze(x,30,5);
    } else {gaze(x,30,10); gaze(x+11,19,3)}
  } else {
    for(let i=0;i<16;i++) {
      const a=i*PI/8, r=32+round(sin(i*3+t)*3);
      const x=64+r*cos(a),y=cy+r*sin(a);
      if(form===1||form===4) {
        limb([[cx+20*cos(a),cy+20*sin(a)],[x,y]],form===1?3:8);
        orb(x,y,form===1?4:6);
      }
    }
    orb(cx,cy,26,25);
    for(let i=0;i<27;i++){
      const a=i*2.4, r=15+i%10;
      dot(cx+cos(a)*r,cy+sin(a)*r,2,2,i%3?shadow:light);
    }
    if(form===2) {
      for(const [x,y,r] of [[42,23,13],[84,18,11],[63,14,17]]) {
        limb([[cx,44],[x,y]],5);
        orb(x,y,r,8);dot(x-r+2,y+3,r*2-3,2,fire);dot(x+3,y-5,4,2,white);
      }
    }
    if(form===6) {
      for(const s of [-1,1]) limb([[cx+s*10,33],[cx+s*18,19],[cx+s*14,4]],6);
      gaze(64,26,6);
    }
    gaze(cx,cy,form===1?17:10);
    if(form!==1) for(const s of [-1,1]) gaze(cx+s*17,cy-7,4);
    if(form===4||form===6) for(const s of [-1,1]) gaze(cx+s*12,cy+13,4);
    for(let i=-1;i<=1;i++){
      const x=cx+i*8;
      limb([[x,66],[x+i*5+sway,78],[x+i*7,89],[x+i*4-sway,96]],4);
    }
  }
  if (special) {
    for (let i=-2;i<=2;i++) {
      const x=cx+i*7,y=9+Math.abs(i%2)*4;
      dot(x-4,y-2,9,18-y,ink);
      dot(x-3,y,7,15-y,'#f9bb45');
      dot(x-1,y-3,3,4,white);
    }
    dot(cx-18,16,37,3,'#fff2ac');
    dot(cx-3,13,7,7,ink); dot(cx-2,14,5,5,'#7af8ff');
  }
}

export function BossArt({form,phase=0,still=false,special=false}) {
  const ref=useRef(null);
  useEffect(()=>{
    const ctx=ref.current.getContext('2d');
    let frame=0;
    const render=()=>paintMonster(ctx,form,phase,frame++*Math.PI/16,special);
    render();
    if(still || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const timer=setInterval(()=>{if(!document.hidden) render()},135-phase*24);
    return ()=>clearInterval(timer);
  },[form,phase,still,special]);
  return <canvas ref={ref} width="128" height="112" aria-hidden="true"/>;
}

export function bossPhase(hp) {
  return hp == null ? 0 : hp <= 250 ? 3 : hp <= 500 ? 2 : hp <= 750 ? 1 : 0;
}
