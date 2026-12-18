import React, {useEffect,useRef} from 'react';

export const legacyMonsters = [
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
  const [shadow,mid,light,fire]=legacyMonsters[form][2].split(' ').map(s=>'#'+s);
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

// 世界 BOSS 風格病原怪獸 v4 — 直接沿用 src/boss-art.jsx 嘅繪圖原語
// (dot / oval / orb / limb / gaze)、墨色 #16162e、128x112 畫布同四色 palette 結構，
// 所以同現有 7 隻 BOSS 係同一套畫法，唔係 AI 圖。
// 用法同 BossArt 一樣：paintNewMonster(ctx, form, phase, t)

export const monsters = [
  ['血刺之眼','球形病毒','6e2a3d a83a50 e77a7a ffda62'],
  ['深淵噬菌者','噬菌體','544899 8479da c4bcff 5bfbe6'],
  ['翠綠桿菌','桿菌','1f5c4d 2f8f6e 7fd8a4 ffea91'],
  ['虛空螺旋','螺旋菌','443995 8354bc e786f7 73fff2'],
  ['瘟疫球團','球菌團','70365d bc4976 ff9294 ffda62'],
  ['鏈球蛇','鏈球菌','1f6a5c 35a37e 8fe3b0 ffce66'],
  ['腐化菌蓋','寄生真菌','286265 40aa8c 95ee9e ffbb65'],
  ['深淵變形體','原生生物','2a3a8f 4a5fc0 8fb7ff 5bfbe6'],
  ['血海蠕蟲','寄生蟲','842f4e d45252 ff9964 ffea91'],
  ['纖毛之眼','原生生物','215588 388fc0 78dce0 f7a7ef'],
  ['出芽瘟疫','酵母菌','7a2a5e b04a7a e88ab0 ffda62'],
  ['虛空黴菌','黴菌','4a2a7a 7a4ab0 b48ae8 73fff2'],
  ['餘燼病毒','包膜病毒','7a3a26 b05a35 e89a64 ffce66'],
  ['青弧菌','弧菌','1f6a6a 2f9a8f 7fd8c4 ffea91'],
  ['紫鞭毛體','原生生物','51377a 9252a7 e79abb 5bfbe6'],
  ['鎏金孢子','孢子','6a5226 a07f35 d8b864 ffda62'],
  ['血環寄生者','瘧原蟲','7a2636 a83a4a e87a7a ffce66'],
  ['空泡深淵體','原生生物','264a8f 3a6ab0 7ab0e8 f7a7ef'],
  ['彎月病毒','長尾病毒','3a3a8f 5a5ab0 9a9ae8 73fff2'],
  ['菌褶母巢','真菌','2a6a4a 3f9a6a 8fd8a4 ffbb65'],
  ['黏液莢膜體','細菌','2a4a9a 3f6ac0 7aa8e8 5bfbe6'],
  ['緋紅鞭毛體','原生生物','7a264a a83a62 e87a9a ffda62'],
  ['百眼病毒群','病毒群','3a3a9a 5a6ac0 9ab0e8 73fff2'],
  ['終焉病原體','異形病毒','51377a 9252a7 e79abb ffce66']
];

// 25-100 號：19 種身體形態 x 4 輪裝飾/眼型/觸手組合，全部唔同組合
monsters.push(
  ['寒霜刺眼','球形病毒','286265 40aa8c 95ee9e ffbb65'],
  ['黑曜桿菌','桿菌','443995 8354bc e786f7 73fff2'],
  ['夢魘巨眼','球形病毒','1f5c4d 2f8f6e 7fd8a4 ffea91'],
  ['深淵球團','球菌團','4a2a7a 7a4ab0 b48ae8 73fff2'],
  ['虛空鏈蛇','鏈球菌','6a5226 a07f35 d8b864 ffda62'],
  ['血海血環','瘧原蟲','2a6a4a 3f9a6a 8fd8a4 ffbb65'],
  ['瘟疫淚滴','原生生物','544899 8479da c4bcff 5bfbe6'],
  ['腐化水母','原生生物','842f4e d45252 ff9964 ffea91'],
  ['異變晶核','異形病毒','51377a 9252a7 e79abb ffce66'],
  ['終焉彎月','長尾病毒','2a3a8f 4a5fc0 8fb7ff 5bfbe6'],
  ['餘燼星芒','異形病毒','7a3a26 b05a35 e89a64 ffce66'],
  ['鎏金孢卵','孢子','264a8f 3a6ab0 7ab0e8 f7a7ef'],
  ['翠綠雙頭','原生生物','2a4a9a 3f6ac0 7aa8e8 5bfbe6'],
  ['緋紅三首','真菌','70365d bc4976 ff9294 ffda62'],
  ['蒼藍螺殼','螺旋菌','215588 388fc0 78dce0 f7a7ef'],
  ['紫電珊瑚','黴菌','6e2a3d a83a50 e77a7a ffda62'],
  ['白骨花冠','真菌','7a2a5e b04a7a e88ab0 ffda62'],
  ['幽冥晶簇','異形病毒','1f6a6a 2f9a8f 7fd8c4 ffea91'],
  ['暗潮電鰻','寄生蟲','3a3a8f 5a5ab0 9a9ae8 73fff2'],
  ['血海刺眼','球形病毒','2a3a8f 4a5fc0 8fb7ff 5bfbe6'],
  ['瘟疫桿菌','桿菌','7a3a26 b05a35 e89a64 ffce66'],
  ['腐化巨眼','球形病毒','264a8f 3a6ab0 7ab0e8 f7a7ef'],
  ['異變球團','球菌團','2a4a9a 3f6ac0 7aa8e8 5bfbe6'],
  ['終焉鏈蛇','鏈球菌','70365d bc4976 ff9294 ffda62'],
  ['餘燼血環','瘧原蟲','215588 388fc0 78dce0 f7a7ef'],
  ['鎏金淚滴','原生生物','6e2a3d a83a50 e77a7a ffda62'],
  ['翠綠水母','原生生物','7a2a5e b04a7a e88ab0 ffda62'],
  ['緋紅晶核','異形病毒','1f6a6a 2f9a8f 7fd8c4 ffea91'],
  ['蒼藍彎月','長尾病毒','3a3a8f 5a5ab0 9a9ae8 73fff2'],
  ['紫電星芒','異形病毒','7a264a a83a62 e87a9a ffda62'],
  ['白骨孢卵','孢子','286265 40aa8c 95ee9e ffbb65'],
  ['幽冥雙頭','原生生物','443995 8354bc e786f7 73fff2'],
  ['暗潮三首','真菌','1f5c4d 2f8f6e 7fd8a4 ffea91'],
  ['毒霧螺殼','螺旋菌','4a2a7a 7a4ab0 b48ae8 73fff2'],
  ['寒霜珊瑚','黴菌','6a5226 a07f35 d8b864 ffda62'],
  ['黑曜花冠','真菌','2a6a4a 3f9a6a 8fd8a4 ffbb65'],
  ['夢魘晶簇','異形病毒','544899 8479da c4bcff 5bfbe6'],
  ['深淵電鰻','寄生蟲','842f4e d45252 ff9964 ffea91'],
  ['餘燼刺眼','球形病毒','3a3a8f 5a5ab0 9a9ae8 73fff2'],
  ['鎏金桿菌','桿菌','7a264a a83a62 e87a9a ffda62'],
  ['翠綠巨眼','球形病毒','286265 40aa8c 95ee9e ffbb65'],
  ['緋紅球團','球菌團','443995 8354bc e786f7 73fff2'],
  ['蒼藍鏈蛇','鏈球菌','1f5c4d 2f8f6e 7fd8a4 ffea91'],
  ['紫電血環','瘧原蟲','4a2a7a 7a4ab0 b48ae8 73fff2'],
  ['白骨淚滴','原生生物','6a5226 a07f35 d8b864 ffda62'],
  ['幽冥水母','原生生物','2a6a4a 3f9a6a 8fd8a4 ffbb65'],
  ['暗潮晶核','異形病毒','544899 8479da c4bcff 5bfbe6'],
  ['毒霧彎月','長尾病毒','842f4e d45252 ff9964 ffea91'],
  ['寒霜星芒','異形病毒','51377a 9252a7 e79abb ffce66'],
  ['黑曜孢卵','孢子','2a3a8f 4a5fc0 8fb7ff 5bfbe6'],
  ['夢魘雙頭','原生生物','7a3a26 b05a35 e89a64 ffce66'],
  ['深淵三首','真菌','264a8f 3a6ab0 7ab0e8 f7a7ef'],
  ['虛空螺殼','螺旋菌','2a4a9a 3f6ac0 7aa8e8 5bfbe6'],
  ['血海珊瑚','黴菌','70365d bc4976 ff9294 ffda62'],
  ['瘟疫花冠','真菌','215588 388fc0 78dce0 f7a7ef'],
  ['腐化晶簇','異形病毒','6e2a3d a83a50 e77a7a ffda62'],
  ['異變電鰻','寄生蟲','7a2a5e b04a7a e88ab0 ffda62'],
  ['紫電刺眼','球形病毒','842f4e d45252 ff9964 ffea91'],
  ['白骨桿菌','桿菌','51377a 9252a7 e79abb ffce66'],
  ['幽冥巨眼','球形病毒','2a3a8f 4a5fc0 8fb7ff 5bfbe6'],
  ['暗潮球團','球菌團','7a3a26 b05a35 e89a64 ffce66'],
  ['毒霧鏈蛇','鏈球菌','264a8f 3a6ab0 7ab0e8 f7a7ef'],
  ['寒霜血環','瘧原蟲','2a4a9a 3f6ac0 7aa8e8 5bfbe6'],
  ['黑曜淚滴','原生生物','70365d bc4976 ff9294 ffda62'],
  ['夢魘水母','原生生物','215588 388fc0 78dce0 f7a7ef'],
  ['深淵晶核','異形病毒','6e2a3d a83a50 e77a7a ffda62'],
  ['虛空彎月','長尾病毒','7a2a5e b04a7a e88ab0 ffda62'],
  ['血海星芒','異形病毒','1f6a6a 2f9a8f 7fd8c4 ffea91'],
  ['瘟疫孢卵','孢子','3a3a8f 5a5ab0 9a9ae8 73fff2'],
  ['腐化雙頭','原生生物','7a264a a83a62 e87a9a ffda62'],
  ['異變三首','真菌','286265 40aa8c 95ee9e ffbb65'],
  ['終焉螺殼','螺旋菌','443995 8354bc e786f7 73fff2'],
  ['餘燼珊瑚','黴菌','1f5c4d 2f8f6e 7fd8a4 ffea91'],
  ['鎏金花冠','真菌','4a2a7a 7a4ab0 b48ae8 73fff2'],
  ['翠綠晶簇','異形病毒','6a5226 a07f35 d8b864 ffda62'],
  ['緋紅電鰻','寄生蟲','2a6a4a 3f9a6a 8fd8a4 ffbb65']
);
const variantParams = [{"base": 0, "adorn": 0, "eyes": 0, "tentacles": 2, "claws": false, "seed": 0},
  {"base": 1, "adorn": 0, "eyes": 0, "tentacles": 3, "claws": true, "seed": 7},
  {"base": 2, "adorn": 0, "eyes": 0, "tentacles": 4, "claws": true, "seed": 14},
  {"base": 3, "adorn": 0, "eyes": 0, "tentacles": 2, "claws": true, "seed": 21},
  {"base": 4, "adorn": 0, "eyes": 0, "tentacles": 3, "claws": false, "seed": 28},
  {"base": 5, "adorn": 0, "eyes": 0, "tentacles": 4, "claws": true, "seed": 35},
  {"base": 6, "adorn": 0, "eyes": 0, "tentacles": 2, "claws": true, "seed": 42},
  {"base": 7, "adorn": 0, "eyes": 0, "tentacles": 3, "claws": true, "seed": 49},
  {"base": 8, "adorn": 0, "eyes": 0, "tentacles": 4, "claws": false, "seed": 56},
  {"base": 9, "adorn": 0, "eyes": 0, "tentacles": 2, "claws": true, "seed": 63},
  {"base": 10, "adorn": 0, "eyes": 0, "tentacles": 3, "claws": true, "seed": 70},
  {"base": 11, "adorn": 0, "eyes": 0, "tentacles": 4, "claws": true, "seed": 77},
  {"base": 12, "adorn": 0, "eyes": 0, "tentacles": 2, "claws": false, "seed": 84},
  {"base": 13, "adorn": 0, "eyes": 0, "tentacles": 3, "claws": true, "seed": 91},
  {"base": 14, "adorn": 0, "eyes": 0, "tentacles": 4, "claws": true, "seed": 98},
  {"base": 15, "adorn": 0, "eyes": 0, "tentacles": 2, "claws": true, "seed": 105},
  {"base": 16, "adorn": 0, "eyes": 0, "tentacles": 3, "claws": false, "seed": 112},
  {"base": 17, "adorn": 0, "eyes": 0, "tentacles": 4, "claws": true, "seed": 119},
  {"base": 18, "adorn": 0, "eyes": 0, "tentacles": 2, "claws": true, "seed": 126},
  {"base": 0, "adorn": 1, "eyes": 1, "tentacles": 3, "claws": true, "seed": 13},
  {"base": 1, "adorn": 1, "eyes": 1, "tentacles": 4, "claws": true, "seed": 20},
  {"base": 2, "adorn": 1, "eyes": 1, "tentacles": 2, "claws": true, "seed": 27},
  {"base": 3, "adorn": 1, "eyes": 1, "tentacles": 3, "claws": false, "seed": 34},
  {"base": 4, "adorn": 1, "eyes": 1, "tentacles": 4, "claws": true, "seed": 41},
  {"base": 5, "adorn": 1, "eyes": 1, "tentacles": 2, "claws": true, "seed": 48},
  {"base": 6, "adorn": 1, "eyes": 1, "tentacles": 3, "claws": true, "seed": 55},
  {"base": 7, "adorn": 1, "eyes": 1, "tentacles": 4, "claws": false, "seed": 62},
  {"base": 8, "adorn": 1, "eyes": 1, "tentacles": 2, "claws": true, "seed": 69},
  {"base": 9, "adorn": 1, "eyes": 1, "tentacles": 3, "claws": true, "seed": 76},
  {"base": 10, "adorn": 1, "eyes": 1, "tentacles": 4, "claws": true, "seed": 83},
  {"base": 11, "adorn": 1, "eyes": 1, "tentacles": 2, "claws": false, "seed": 90},
  {"base": 12, "adorn": 1, "eyes": 1, "tentacles": 3, "claws": true, "seed": 97},
  {"base": 13, "adorn": 1, "eyes": 1, "tentacles": 4, "claws": true, "seed": 104},
  {"base": 14, "adorn": 1, "eyes": 1, "tentacles": 2, "claws": true, "seed": 111},
  {"base": 15, "adorn": 1, "eyes": 1, "tentacles": 3, "claws": false, "seed": 118},
  {"base": 16, "adorn": 1, "eyes": 1, "tentacles": 4, "claws": true, "seed": 125},
  {"base": 17, "adorn": 1, "eyes": 1, "tentacles": 2, "claws": true, "seed": 132},
  {"base": 18, "adorn": 1, "eyes": 1, "tentacles": 3, "claws": true, "seed": 139},
  {"base": 0, "adorn": 2, "eyes": 2, "tentacles": 4, "claws": true, "seed": 26},
  {"base": 1, "adorn": 2, "eyes": 2, "tentacles": 2, "claws": true, "seed": 33},
  {"base": 2, "adorn": 2, "eyes": 2, "tentacles": 3, "claws": false, "seed": 40},
  {"base": 3, "adorn": 2, "eyes": 2, "tentacles": 4, "claws": true, "seed": 47},
  {"base": 4, "adorn": 2, "eyes": 2, "tentacles": 2, "claws": true, "seed": 54},
  {"base": 5, "adorn": 2, "eyes": 2, "tentacles": 3, "claws": true, "seed": 61},
  {"base": 6, "adorn": 2, "eyes": 2, "tentacles": 4, "claws": false, "seed": 68},
  {"base": 7, "adorn": 2, "eyes": 2, "tentacles": 2, "claws": true, "seed": 75},
  {"base": 8, "adorn": 2, "eyes": 2, "tentacles": 3, "claws": true, "seed": 82},
  {"base": 9, "adorn": 2, "eyes": 2, "tentacles": 4, "claws": true, "seed": 89},
  {"base": 10, "adorn": 2, "eyes": 2, "tentacles": 2, "claws": false, "seed": 96},
  {"base": 11, "adorn": 2, "eyes": 2, "tentacles": 3, "claws": true, "seed": 103},
  {"base": 12, "adorn": 2, "eyes": 2, "tentacles": 4, "claws": true, "seed": 110},
  {"base": 13, "adorn": 2, "eyes": 2, "tentacles": 2, "claws": true, "seed": 117},
  {"base": 14, "adorn": 2, "eyes": 2, "tentacles": 3, "claws": false, "seed": 124},
  {"base": 15, "adorn": 2, "eyes": 2, "tentacles": 4, "claws": true, "seed": 131},
  {"base": 16, "adorn": 2, "eyes": 2, "tentacles": 2, "claws": true, "seed": 138},
  {"base": 17, "adorn": 2, "eyes": 2, "tentacles": 3, "claws": true, "seed": 145},
  {"base": 18, "adorn": 2, "eyes": 2, "tentacles": 4, "claws": false, "seed": 152},
  {"base": 0, "adorn": 3, "eyes": 3, "tentacles": 2, "claws": true, "seed": 39},
  {"base": 1, "adorn": 3, "eyes": 3, "tentacles": 3, "claws": false, "seed": 46},
  {"base": 2, "adorn": 3, "eyes": 3, "tentacles": 4, "claws": true, "seed": 53},
  {"base": 3, "adorn": 3, "eyes": 3, "tentacles": 2, "claws": true, "seed": 60},
  {"base": 4, "adorn": 3, "eyes": 3, "tentacles": 3, "claws": true, "seed": 67},
  {"base": 5, "adorn": 3, "eyes": 3, "tentacles": 4, "claws": false, "seed": 74},
  {"base": 6, "adorn": 3, "eyes": 3, "tentacles": 2, "claws": true, "seed": 81},
  {"base": 7, "adorn": 3, "eyes": 3, "tentacles": 3, "claws": true, "seed": 88},
  {"base": 8, "adorn": 3, "eyes": 3, "tentacles": 4, "claws": true, "seed": 95},
  {"base": 9, "adorn": 3, "eyes": 3, "tentacles": 2, "claws": false, "seed": 102},
  {"base": 10, "adorn": 3, "eyes": 3, "tentacles": 3, "claws": true, "seed": 109},
  {"base": 11, "adorn": 3, "eyes": 3, "tentacles": 4, "claws": true, "seed": 116},
  {"base": 12, "adorn": 3, "eyes": 3, "tentacles": 2, "claws": true, "seed": 123},
  {"base": 13, "adorn": 3, "eyes": 3, "tentacles": 3, "claws": false, "seed": 130},
  {"base": 14, "adorn": 3, "eyes": 3, "tentacles": 4, "claws": true, "seed": 137},
  {"base": 15, "adorn": 3, "eyes": 3, "tentacles": 2, "claws": true, "seed": 144},
  {"base": 16, "adorn": 3, "eyes": 3, "tentacles": 3, "claws": true, "seed": 151},
  {"base": 17, "adorn": 3, "eyes": 3, "tentacles": 4, "claws": false, "seed": 158},
  {"base": 18, "adorn": 3, "eyes": 3, "tentacles": 2, "claws": true, "seed": 165}];

function paintNewMonster(ctx, form, phase, t, special) {
  const [shadow, mid, light, fire] = monsters[form][2].split(' ').map(s => '#' + s);
  const ink = '#16162e', deep = '#292341', white = '#fff8cf';
  const eye = phase === 3 ? '#ff795b' : fire;
  const { sin, cos, round, PI } = Math;
  const dot = (x, y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(round(x), round(y), round(w), round(h)); };
  function oval(x, y, a, b, c) {
    for (let i = -b; i <= b; i++) {
      const n = round(a * Math.sqrt(1 - i * i / (b * b)));
      dot(x - n, y + i, 2 * n + 1, 1, c);
    }
  }
  function orb(x, y, r, h = r) {
    oval(x, y, r + 1, h + 1, ink);
    oval(x, y, r, h, shadow);
    oval(x, y - h * .23, r - 1, Math.max(1, round(h * .72)), mid);
    dot(x - r * .54, y - h * .7, Math.max(1, r * .42), 1, light);
  }
  function limb(points, r, metal = false) {
    const trail = [];
    for (let i = 0; i < points.length - 1; i++) {
      const [x, y] = points[i], [u, v] = points[i + 1];
      const count = Math.max(1, round(Math.hypot(u - x, v - y)));
      for (let j = 0; j <= count; j++) trail.push([x + (u - x) * j / count, y + (v - y) * j / count]);
    }
    for (let layer = 0; layer < 2; layer++) trail.forEach(([x, y], i) => {
      const radius = Math.max(1, round(r * (1 - i / trail.length * .94)));
      if (!layer) return oval(x, y, radius + 1, radius + 1, ink);
      oval(x, y, radius, radius, metal ? deep : shadow);
      dot(x - radius * .6, y - radius, Math.max(1, radius), 1, i % 6 === 0 ? light : mid);
      if (i % 8 === 3) dot(x, y + radius - 1, 2, 1, fire);
    });
  }
  function gaze(x, y, r) {
    const h = Math.max(2, round(r * .73));
    oval(x, y, r + 3, h + 3, ink); oval(x, y, r + 1, h + 1, deep);
    oval(x, y, r, h, eye); oval(x, y, r - 1, Math.max(1, h - 1), white);
    oval(x - 1, y, Math.max(1, round(r * .55)), h, eye);
    oval(x - 1 + round(sin(t)), y, Math.max(1, round(r * .25)), h, ink);
    dot(x - 2, y - h + 1, r > 6 ? 3 : 1, r > 6 ? 2 : 1, '#fff');
  }
  // 沿曲線排一串 orb（螺旋、鏈、蠕蟲、弧菌用）
  function chain(fn, n, r0, r1) {
    for (let i = n - 1; i >= 0; i--) {
      const f = i / (n - 1), [x, y] = fn(f);
      orb(x, y, round(r0 + (r1 - r0) * f));
    }
  }
  const sway = round(3 * sin(t)), cx = 64, cy = 47;
  const variant = form >= 24 ? variantParams[form - 24] : null;

  ctx.clearRect(0, 0, 128, 112);

  // 兩側眼柄（同原版 phase 機制一樣）
  if (phase) for (const s of [-1, 1]) {
    for (let i = 0; i < phase + 1; i++) {
      const x = cx + s * (49 + i * 3), y = 13 + i * 17 + sway * s;
      limb([[cx + s * 12, 50], [cx + s * 40, 46 + i * 3], [x, y]], 6);
      if (phase >= 2) gaze(x, y, 4);
    }
    if (phase === 3) limb([[cx, 50], [cx + s * 42, 81], [cx + s * 58, 73 + sway], [cx + s * 49, 101]], 5);
  }
  // 發光微粒環
  for (let i = 0; i < 16 + phase * 9; i++) {
    const a = i * 2.399 + t * .13, d = 39 + i % 16;
    const x = cx + d * cos(a), y = cy + 6 + d * .87 * sin(a);
    dot(x, y, i % 3 ? 1 : 2, i % 3 ? 1 : 2, i % 2 ? fire : light);
    if (i % 5 === 2) { dot(x - 2, y, 5, 1, light); dot(x, y - 2, 1, 5, light); }
  }
  // 下方三對長觸手 + 上方爪肢（原版骨架）
  for (const s of [-1, 1]) {
    for (let i = 0; i < (variant ? variant.tentacles : 3); i++) {
      const end = 99 - i * 13 + sway * s, base = 64 + s * (8 + i * 5);
      const points = [];
      for (let k = 0; k <= 20; k++) {
        const f = k / 20, a = PI * f;
        points.push([base + s * ((13 + i * 7) * f + sin(a * 2.4 + t + s + i) * f * 11),
          54 + (end - 54) * f + 6 * sin(a * 2 + t + i) * f]);
      }
      limb(points, 6);
    }
    if (!variant || variant.claws) limb([[64 + s * 13, 44], [64 + s * 35, 40], [64 + s * 43, 24 + sway], [64 + s * 39, 16 + sway], [64 + s * 34, 21 + sway]], 4);
  }


  function paintVariant(v) {
    // 裝飾（畫喺身體後面）
    for (const s of [-1, 1]) {
      if (v.adorn === 0) { // 角
        limb([[cx + s * 10, 32], [cx + s * 20, 16], [cx + s * 15, 3]], 6);
        limb([[cx + s * 18, 36], [cx + s * 32, 24], [cx + s * 38, 10]], 4);
      } else if (v.adorn === 1) { // 翼肢
        for (let i = 0; i < 4; i++)
          limb([[cx + s * 10, 56], [cx + s * 36, 34 + i * 5], [cx + s * (56 - i * 3), 12 + i * 11 + sway]], 7 - i);
      } else if (v.adorn === 2) { // 大爪
        limb([[cx + s * 16, 52], [cx + s * 42, 44], [cx + s * 52, 28 + sway]], 7);
        limb([[cx + s * 52, 28 + sway], [cx + s * 44, 18 + sway]], 4);
        limb([[cx + s * 52, 28 + sway], [cx + s * 58, 18 + sway]], 4);
      } else { // 分枝冠
        limb([[cx + s * 6, 34], [cx + s * 20, 18], [cx + s * 32, 8]], 4);
        limb([[cx + s * 20, 18], [cx + s * 34, 20]], 3);
        limb([[cx + s * 20, 18], [cx + s * 14, 6]], 3);
        orb(cx + s * 33, 7, 4); orb(cx + s * 35, 20, 3);
      }
    }
    // 身體形態
    let eyeX = cx, eyeY = cy, eyeR = 13;
    switch (v.base) {
      case 0: ring(14, 27, 5); orb(cx, cy, 25, 24); break;
      case 1: chain(f => [cx, 22 + f * 52], 10, 17, 17); eyeR = 11; break;
      case 2: orb(cx, cy, 30, 23); eyeR = 15; break;
      case 3: for (const [x, y, r] of [[64,30,15],[44,44,13],[84,44,13],[52,62,12],[76,62,12],[64,52,17]]) orb(x, y, r); eyeY = 50; eyeR = 12; break;
      case 4: chain(f => [34 + f * 58, 82 - f * 58], 8, 8, 14); eyeX = 88; eyeY = 30; eyeR = 9; break;
      case 5: ring(16, 26, 7); oval(cx, cy, 17, 16, ink); oval(cx, cy, 15, 14, shadow); eyeR = 10; break;
      case 6: chain(f => [cx, 20 + f * 54], 11, 7, 21); eyeY = 58; eyeR = 12; break;
      case 7: orb(cx, 40, 27, 20); for (let i = -2; i <= 2; i++) limb([[cx + i * 9, 56], [cx + i * 12, 74], [cx + i * 9, 90]], 4); eyeY = 40; break;
      case 8: for (let i = -22; i <= 22; i++) { const w = round(26 * (1 - Math.abs(i) / 26)); dot(cx - w, cy + i, 2 * w + 1, 1, ink); if (Math.abs(i) < 21) { dot(cx - w + 2, cy + i, 2 * w - 3, 1, shadow); dot(cx - w + 2, cy + i, w, 1, mid); } } break;
      case 9: chain(f => [cx + sin(f * PI * 1.5) * 28, 24 + f * 54], 18, 13, 5); eyeX = cx + 6; eyeY = 32; eyeR = 10; break;
      case 10: for (let i = 0; i < 10; i++) { const a = i / 10 * PI * 2; limb([[cx, cy], [cx + 38 * cos(a), cy + 36 * sin(a)]], 6); } orb(cx, cy, 22, 21); break;
      case 11: orb(cx, cy, 21, 27); for (let i = -2; i <= 2; i++) dot(cx - 16, cy + i * 11, 33, 2, shadow); eyeR = 11; break;
      case 12: orb(cx - 15, 50, 19, 18); orb(cx + 15, 50, 19, 18); orb(cx, 34, 15, 14); eyeY = 50; eyeR = 10; break;
      case 13: for (const s of [-1, 0, 1]) { limb([[cx, 62], [cx + s * 22, 40]], 6); orb(cx + s * 24, 32, 14, 13); } orb(cx, 62, 20, 17); eyeY = 62; eyeR = 10; break;
      case 14: chain(f => { const a = f * PI * 4.2, r = 4 + f * 24; return [cx + cos(a) * r, cy + sin(a) * r * .9]; }, 26, 5, 11); eyeR = 10; break;
      case 15: for (const s of [-1, 0, 1]) { limb([[cx, 64], [cx + s * 20, 38], [cx + s * 30, 16]], 5); orb(cx + s * 31, 14, 6); orb(cx + s * 22, 34, 5); } orb(cx, 62, 19, 17); eyeY = 62; eyeR = 10; break;
      case 16: for (let i = 0; i < 8; i++) { const a = i / 8 * PI * 2; orb(cx + 26 * cos(a), cy + 24 * sin(a), 10, 8); } orb(cx, cy, 20, 19); break;
      case 17: for (const s of [-1, 0, 1]) { for (let i = -20; i <= 20; i++) { const w = round((s === 0 ? 13 : 9) * (1 - Math.abs(i) / 24)); dot(cx + s * 20 - w, 40 + i, 2 * w + 1, 1, ink); if (Math.abs(i) < 19) dot(cx + s * 20 - w + 2, 40 + i, 2 * w - 3, 1, s === 0 ? mid : shadow); } } orb(cx, 64, 20, 16); eyeY = 64; eyeR = 10; break;
      case 18: chain(f => [cx + sin(f * PI * 2.2 + t * .3) * 24, 20 + f * 60], 22, 12, 6); eyeX = cx + sin(t * .3) * 24; eyeY = 26; eyeR = 9; break;
    }
    // 眼型
    if (v.eyes === 0) gaze(eyeX, eyeY, eyeR);
    else if (v.eyes === 1) { gaze(eyeX, eyeY, eyeR); gaze(eyeX - 19, eyeY - 13, 4); gaze(eyeX + 19, eyeY - 13, 4); }
    else if (v.eyes === 2) { gaze(eyeX, eyeY + 4, eyeR - 2); gaze(eyeX - 17, eyeY - 14, 5); gaze(eyeX + 17, eyeY - 14, 5); gaze(eyeX, eyeY - 20, 4); }
    else {
      oval(eyeX, eyeY, eyeR + 2, eyeR, ink);
      for (let i = 0; i < 14; i++) { const a = i / 14 * PI * 2; for (let j = 0; j < 5; j++) dot(eyeX + cos(a) * (eyeR - j), eyeY + sin(a) * (eyeR - 2 - j), j > 2 ? 1 : 3, 2, white); }
      gaze(eyeX, eyeY, 6);
      for (const s of [-1, 1]) gaze(eyeX + s * 22, eyeY + 12, 4);
    }
  }

  // 身體（每隻唔同形態，全部用 orb / limb / oval 砌）
  const ring = (n, r, orbR, cyOff = 0) => {
    for (let i = 0; i < n; i++) {
      const a = i / n * PI * 2, rr = r + round(sin(i * 3 + t) * 2);
      orb(cx + rr * cos(a), cy + cyOff + rr * .92 * sin(a), orbR);
    }
  };
  if (variant) paintVariant(variant);
  else switch (form) {
    case 0: case 12: // 刺球病毒 / 包膜病毒
      ring(14, 27, form === 0 ? 5 : 4); orb(cx, cy, 25, 24); gaze(cx, cy, 14); break;
    case 1: // 噬菌體：幾何頭 + 分節頸 + 金屬腳
      for (const s of [-1, 1]) for (let i = 0; i < 3; i++) {
        const base = 64 + s * (9 + i * 5);
        limb([[64, 64], [base + s * 15, 48 + i * 6], [base + s * 22, 60 + i * 6], [base + s * 18, 100 - i * 6]], 5, true);
        orb(base + s * 15, 48 + i * 6, 3);
      }
      for (let i = 0; i < 6; i++) orb(64, 71 - i * 4, 11 - i % 2 * 2, 3);
      for (let i = -20; i <= 20; i++) {
        const w = 23 - Math.max(0, Math.abs(i) - 10);
        dot(64 - w, 35 + i, 2 * w + 1, 1, ink);
        if (Math.abs(i) < 19) { dot(66 - w, 35 + i, 2 * w - 3, 1, shadow); dot(66 - w, 35 + i, w, 1, mid); dot(67 - w, 35 + i, 3, 1, light); }
      }
      gaze(64, 35, 11); break;
    case 2: // 桿菌：斜膠囊
      chain(f => [cx + (f - .5) * 34, cy + (f - .5) * -38], 9, 18, 18);
      for (let i = 0; i < 10; i++) { const a = i / 10 * PI * 2; limb([[cx + 16 * cos(a), cy + 20 * sin(a)], [cx + 30 * cos(a), cy + 34 * sin(a)]], 2); }
      gaze(cx, cy, 9); break;
    case 3: // 螺旋菌
      chain(f => [cx + sin(f * PI * 3 + t * .35) * (17 + f * 9), 24 + f * 58], 22, 13, 6);
      orb(cx + sin(t * .35) * 17, 26, 19, 17); gaze(cx + sin(t * .35) * 17, 26, 10);
      gaze(cx + sin(t * .35) * 17 + 11, 15, 3); break;
    case 4: // 球菌團
      for (const [x, y, r] of [[64, 30, 15], [44, 44, 13], [84, 44, 13], [52, 62, 12], [76, 62, 12], [64, 52, 17]]) orb(x, y, r);
      gaze(cx, 50, 12); break;
    case 5: // 鏈球菌：斜鏈
      chain(f => [34 + f * 58, 82 - f * 58], 8, 8, 13);
      gaze(88, 30, 9); break;
    case 6: case 19: // 菌蓋 / 菌褶母巢
      for (const [x, y, r] of [[42, 26, 14], [86, 22, 12], [64, 16, 18]]) {
        limb([[cx, 46], [x, y + 6]], 5); orb(x, y, r, 8);
        dot(x - r + 2, y + 3, r * 2 - 3, 2, fire); dot(x + 3, y - 5, 4, 2, white);
      }
      if (form === 19) for (let i = -3; i <= 3; i++) limb([[64 + i * 5, 30], [64 + i * 8, 44]], 2);
      orb(cx, 56, 23, 21); gaze(cx, 56, 12);
      for (const s of [-1, 1]) gaze(cx + s * 16, 46, 4); break;
    case 7: case 17: // 變形體 / 空泡體
      for (let i = 0; i < 9; i++) {
        const a = i / 9 * PI * 2, r = 24 + round(sin(i * 2.7 + t) * 5);
        limb([[cx, cy], [cx + r * cos(a), cy + r * sin(a)], [cx + (r + 13) * cos(a + .3), cy + (r + 13) * sin(a + .3)]], 7);
      }
      orb(cx, cy, 25, 24);
      for (let i = 0; i < 7; i++) { const a = i / 7 * PI * 2; orb(cx + 24 * cos(a), cy + 23 * sin(a), 7); }
      if (form === 17) for (const [x, y] of [[48, 34], [80, 36], [52, 62], [78, 60]]) orb(x, y, 6);
      gaze(cx, cy, 12); break;
    case 8: // 蠕蟲：分節弧身 + 齒環頭
      chain(f => [64 + sin(f * PI * 1.15) * 34 - f * 18, 78 - f * 52], 20, 7, 12);
      orb(84, 30, 17, 16); oval(84, 30, 13, 12, ink);
      for (let i = 0; i < 16; i++) {
        const a = i * PI / 8;
        for (let j = 0; j < 6; j++) dot(84 + cos(a) * (13 - j), 30 + sin(a) * (12 - j), j > 3 ? 1 : 3, 2, white);
      }
      gaze(84, 30, 5); break;
    case 9: // 纖毛體
      for (let i = 0; i < 28; i++) {
        const a = i / 28 * PI * 2;
        limb([[cx + 22 * cos(a), cy + 22 * sin(a)], [cx + 33 * cos(a + .12), cy + 33 * sin(a + .12)]], 2);
      }
      orb(cx, cy, 24, 26); gaze(cx, cy, 13); break;
    case 10: // 酵母出芽
      orb(cx - 6, 54, 24, 23); orb(cx + 20, 30, 13, 12); orb(cx + 28, 20, 6);
      gaze(cx - 6, 54, 12); gaze(cx + 20, 30, 5); break;
    case 11: // 黴菌：分枝菌絲
      for (const s of [-1, 0, 1]) {
        limb([[cx, 58], [cx + s * 18, 36], [cx + s * 30, 16]], 4);
        limb([[cx + s * 18, 36], [cx + s * 34, 28]], 3);
        limb([[cx + s * 18, 36], [cx + s * 8, 20]], 3);
        orb(cx + s * 30, 14, 5); orb(cx + s * 35, 27, 4); orb(cx + s * 8, 18, 4);
      }
      orb(cx, 60, 20, 18); gaze(cx, 60, 11); break;
    case 13: // 弧菌：逗號身
      chain(f => [cx + sin(f * PI * 1.2) * 20, 22 + f * 56], 16, 18, 8);
      limb([[cx - 6, 80], [cx - 22, 94], [cx - 34, 90]], 3);
      gaze(cx + 4, 36, 11); break;
    case 14: case 21: // 鞭毛體
      chain(f => [cx, 24 + f * 50], 10, 9, 20);
      for (const s of [-1, 1]) {
        const pts = [];
        for (let k = 0; k <= 16; k++) { const f = k / 16; pts.push([cx + s * (8 + f * 34), 26 - f * 12 + sin(f * 6 + t) * 5]); }
        limb(pts, 3);
      }
      if (form === 21) limb([[cx, 22], [cx + 6, 6], [cx + 20, 4]], 3);
      gaze(cx, 58, 12); break;
    case 15: // 鎏金孢子：甲殼尖刺
      for (let i = 0; i < 12; i++) {
        const a = i / 12 * PI * 2;
        limb([[cx + 20 * cos(a), cy + 20 * sin(a)], [cx + 36 * cos(a), cy + 36 * sin(a)]], 4);
      }
      orb(cx, cy, 24, 26);
      for (let i = -2; i <= 2; i++) dot(cx - 18, cy + i * 10, 37, 2, shadow);
      gaze(cx, cy, 12); break;
    case 16: // 血環：環身
      ring(16, 26, 7);
      oval(cx, cy, 17, 16, ink); oval(cx, cy, 15, 14, shadow);
      gaze(cx, cy, 10); break;
    case 18: // 長尾病毒
      chain(f => [cx + sin(f * PI * 1.6) * 26, 44 + f * 52], 18, 6, 3);
      orb(cx, 36, 22, 21); ring(10, 24, 3, -11); gaze(cx, 36, 12); break;
    case 20: // 莢膜體：外層黏液
      ring(18, 30, 5); orb(cx, cy, 24, 25);
      for (const s of [-1, 0, 1]) limb([[cx + s * 14, 68], [cx + s * 16, 84], [cx + s * 13, 92]], 3);
      gaze(cx, cy, 12); break;
    case 22: // 百眼群
      for (let i = 0; i < 8; i++) {
        const a = i / 8 * PI * 2, x = cx + 34 * cos(a), y = cy + 32 * sin(a);
        orb(x, y, 8); gaze(x, y, 4);
      }
      orb(cx, cy, 21, 20); gaze(cx, cy, 12); break;
    case 23: // 終焉：角 + 多眼 + 翼肢
      for (const s of [-1, 1]) {
        for (let i = 0; i < 5; i++)
          limb([[64 + s * 9, 57], [64 + s * 38, 31 + i * 5], [64 + s * (58 - i * 3), 9 + i * 10 + sway]], 8 - i);
        limb([[cx + s * 10, 33], [cx + s * 18, 19], [cx + s * 14, 4]], 6);
      }
      orb(cx, cy, 26, 25); gaze(cx, cy, 13); gaze(64, 24, 6);
      for (const s of [-1, 1]) { gaze(cx + s * 17, cy - 7, 4); gaze(cx + s * 12, cy + 14, 4); }
      break;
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

export const CUTOVER_DAY=20806; // 2026-12-19 05:00 HKT
export const formOfDay=day=>day<CUTOVER_DAY ? day%7 : (day-CUTOVER_DAY)%100;
export const dailyMonster=day=>(day<CUTOVER_DAY?legacyMonsters:monsters)[formOfDay(day)];

export function BossArt({form,day,phase=0,still=false,special=false}) {
  const ref=useRef(null);
  useEffect(()=>{
    const ctx=ref.current.getContext('2d');
    let frame=0;
    const render=()=>(day<CUTOVER_DAY?paintMonster:paintNewMonster)(ctx,form,phase,frame++*Math.PI/16,special);
    render();
    if(still || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const timer=setInterval(()=>{if(!document.hidden) render()},135-phase*24);
    return ()=>clearInterval(timer);
  },[day,form,phase,still,special]);
  return <canvas ref={ref} width="128" height="112" aria-hidden="true"/>;
}

export function bossPhase(hp) {
  return hp == null ? 0 : hp <= 250 ? 3 : hp <= 500 ? 2 : hp <= 750 ? 1 : 0;
}
