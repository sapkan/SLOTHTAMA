(() => {
  'use strict';

  // Garments are cut in torso space. The hem follows the hips, and
  // the collar sits behind the front arm and the existing neck layers.
  const fabric={
    'moss-knit':'#719077', raincoat:'#e7aa35', bee:'#f6bb43', trail:'#a97c4b',
    berry:'#c94f4c', 'star-cloak':'#344677', royal:'#942842',
  };
  function fit(c, rig, render) {
    const hip=rig.spine[0].position, chest=rig.spine[3].position;
    const dx=chest.x-hip.x, dy=chest.y-hip.y;
    const span=Math.max(82,dx);
    c.save();
    c.translate((hip.x+chest.x)/2,(hip.y+chest.y)/2+7*(1-rig.view.profile));
    c.rotate(Math.atan2(dy,span));
    c.scale(Math.hypot(span,dy)/100,-(1+rig.view.curl*.08+rig.view.breath*.018));
    render();
    c.restore();
  }

  function styles({shape,oval,ramp,sparkle,jewel,gold,glasses}) {
    const edge='M-57 -36Q-16 -62 47 -39C65 -33 68 -14 61 11Q58 28 46 34Q-7 50 -54 33Q-70 -4 -57 -36Z';
    const clip=new Path2D(edge);
    const hem='M-52 -36Q-64 1 -49 35';
    const neck='M42 -38Q27 -5 43 35';
    const brass=['#8e5724','#fed485','#ffe9b8','#ac682b'];
    function stud(c,x,y) {
      oval(c,x,y+.8,3.6,3.6,'#3223199c');
      oval(c,x,y,3,3,'#d3994a');
      oval(c,x-1,y-1,1.5,1.5,'#fff0ba');
    }
    function petal(c,x,y,angle) {
      c.save();
      c.translate(x,y);
      c.rotate(angle);
      shape(c,'M0 0Q-10 -13 0 -22Q11 -13 0 0',ramp(c,8,['#405f3d','#91ad66','#507046']));
      shape(c,'M0 -2L0 -18','#d4df9c',1.1);
      c.restore();
    }
    function garment(c,id,color,reverse) {
      c.save();
      c.clip(clip);
      c.fillStyle=color;
      c.fillRect(-70,-53,144,102);
      if (id==='moss-knit') {
        for(let x=-51;x<=54;x+=12) {
          for(let y=-48;y<=39;y+=9) {
            c.save();c.translate(x,y);
            shape(c,'M-4 -5Q-4 -2 0 1Q3 -1 4 -5','#23302155',3.2);
            shape(c,'M-4 -6Q-4 -3 0 0Q3 -2 4 -6','#fff9d385',2.1);
            c.restore();
          }
        }
        shape(c,hem,'#f9ecc1',8);
        shape(c,neck,'#f9ecc1',12);
        shape(c,neck,'#8a765738',7);
        c.setLineDash([1,3]);
        shape(c,neck,'#614c2f99',9);
        c.setLineDash([]);
      } else if (id==='raincoat'||id==='trail') {
        const rain=id==='raincoat';
        shape(c,'M-67 -27Q0 -16 67 -28L68 -60L-68 -60Z','#fff3c135');
        shape(c,'M-67 -27Q0 -16 67 -28','#52371385',2);
        shape(c,neck,'#45322594',9);
        shape(c,neck,rain?'#f3ecbd':'#c1ad82',4);
        shape(c,hem,'#3f371e65',3);
        for(const x of rain?[-37]:[-46,-6]) {
          c.save();c.translate(x,-9);
          shape(c,'M0 0H31V27Q18 36 0 28Z','#4e361d4f');
          shape(c,'M0 0H31V7L16 13L0 7Z',rain?'#ffe7a0':'#d9b279');
          stud(c,16,7);
          c.setLineDash([2,3]);shape(c,'M3 10V26Q18 32 28 25V10','#fff1c48f',1.6);c.restore();
        }
        if (rain) {
          for (let y=-16;y<=30;y+=16) stud(c,26,y);
          shape(c,'M24 -48Q32 -58 53 -47Q65 -41 54 -18Q48 -12 36 -22Z',color);
          shape(c,'M28 -38L49 -23','#fff4bc',2.8);
        } else {
          oval(c,11,-28,11,11,'#f6cf87');oval(c,11,-28,9,9,'#386552');
          shape(c,'M4 -24L10 -33L13 -29L15 -31L18 -24Z','#fcf3c4');
        }
      } else if (id==='bee') {
        for(const x of [-46,-8,30]) {
          c.save();c.translate(x,0);
          shape(c,'M0 -51Q-15 -1 2 48','#422f2a',18);c.restore();
        }
        shape(c,neck,'#f7e5ae',6);
      } else if (id==='berry') {
        for(let i=0;i<5;i++) for(let j=0;j<6;j++) {
          const x=-51+j*19+(i%2)*9, y=-31+i*15;
          oval(c,x,y+1,2.6,4,'#77321e80');
          oval(c,x,y,2,3,'#ffe5a4');
        }
      } else if (id==='star-cloak') {
        for(let i=0;i<36;i++) {
          const x=Math.sin(i*98)*56, y=Math.cos(i*73)*37;
          if (i%6===0) sparkle(c,x,y,5);
          else oval(c,x,y,1.1,1.1,'#fff4c5');
        }
        shape(c,'M-47 12L-26 -13L0 0L19 -23L30 -7','#f6dca6',1.5);
        for(const [x,y] of [[-47,12],[-26,-13],[0,0],[19,-23],[30,-7]]) sparkle(c,x,y,7);
        shape(c,hem,'#ffd486',3);shape(c,neck,'#ffe0a2',5);
        shape(c,'M-19 -36A11 11 0 1 0 -8 -20Q-23 -20 -19 -36','#fff6cb');
      } else {
        for(let i=0;i<4;i++) {
          c.save();c.translate(i*21-42,0);
          shape(c,'M-8 -49Q-17 -5 -2 44Q-6 -5 3 -47','#51203563');c.restore();
        }
        for(const line of [hem,neck]){
          shape(c,line,'#f7dfa6',20);
          shape(c,line,'#fff8ed',15);
          c.setLineDash([2,11]);shape(c,line,'#453c37',3.2);c.setLineDash([]);
        }
        shape(c,'M-38 -29Q-11 13 31 -28M-38 -29Q-20 27 31 -28','#eac16c',2);
        jewel(c,-8,-3,7.5);
      }
      // Diffuse upper light, contact shade and a narrow fabric highlight.
      c.scale(1,reverse?-1:1);
      shape(c,'M-77 -58H78V58H-77Z',ramp(c,49,['#3922105a','#fffacc3a','#ffffff09','#38180e40','#36190986'],true));
      c.restore();
      shape(c,edge,'#674f332d',1.9);
      if (id==='bee') {
        for (const angle of [-.75,.41]) {
          c.save();c.translate(-8,-33);c.rotate(angle);
          oval(c,0,-16,14,21,'#e8f8f0da');
          oval(c,0,-16,14,21,'#708c8d9c',1.6);
          shape(c,'M0 1Q-3 -15 2 -32M-1 -9L-10 -23M-1 -13L10 -22','#65989e90',1.6);
          c.restore();
        }
      }
      if (id==='berry') for (let i=0;i<6;i++) petal(c,49,30-i*13,-1.36-i*.1);
    }

    // Cache threadwork at double resolution. Only the carrier transform
    // changes from frame to frame, including while curled or inverted.
    const cloth=new Map();
    const pattern={};
    for (const [id,color] of Object.entries(fabric)) {
      pattern[id]=[145,id==='bee'?146:108,(c,options)=>{
        const shade=SlothWellness.colors.find(v=>v.name===options?.dye && v.unlock>=0);
        const ink=shade && shade.name!=='Original' ? shade.value : color;
        const reverse=options?.n?.y>0;
        const key=id+ink+reverse;
        if (!cloth.has(key)) {
          const img=document.createElement('canvas');
          img.width=304;img.height=272;
          const ctx=img.getContext('2d');
          ctx.setTransform(2,0,0,2,152,164);
          ctx.lineJoin='round';ctx.lineCap='round';
          garment(ctx,id,ink,reverse);
          cloth.set(key,img);
        }
        c.drawImage(cloth.get(key),-76,options || id!=='bee' ? -82 : -69,152,136);
      }];
    }
    return {...pattern,
      acorn:[80,50,c=>{
        oval(c,0,10,35,8,ramp(c,34,['#62432e','#986336','#694323']));
        shape(c,'M-33 10C-45 -9 8 -29 31 -5Q40 1 30 8Q-2 2 -33 10',ramp(c,36,['#79462e','#de9251','#9c5b32','#673924']));
        shape(c,'M-27 5Q-13 -6 24 2','#edbf8688',1.8);
        shape(c,'M-1 -11L-3 -20','#754a2e',5);
        petal(c,-3,-12,1.34);
      }],
      daisy:[92,49,c=>{
        shape(c,'M-36 14Q-8 -23 36 11','#66804a',6);
        for(let i=-2;i<=2;i++){
          const x=i*15,y=i*i*4-7;
          for(let j=0;j<7;j++) oval(c,x+6*Math.cos(j*.898),y+6*Math.sin(j*.898),4.5,4.5,'#fff6db');
          oval(c,x,y,4.8,4.8,'#c37d22');oval(c,x-1,y-1,3,3,'#f3bf52');
        }
      }],
      witch:[94,82,c=>{
        oval(c,0,21,43,11,ramp(c,42,['#634678','#a987aa','#372851']));
        shape(c,'M-30 20Q-22 -35 -2 -36Q17 -37 29 -21L9 -23Q22 -12 28 22Q3 30 -30 20',ramp(c,30,['#2f284a','#705285','#463366','#332444']));
        shape(c,'M-25 9Q-4 14 24 9',ramp(c,26,gold),7);
        jewel(c,-2,13,6);sparkle(c,-7,-15,6);sparkle(c,8,-4,4);
        stud(c,29,-20);
      }],
      tiara:[82,56,c=>{
        shape(c,'M-35 6Q-13 17 0 -7Q15 17 35 6M-33 8Q0 19 33 8',ramp(c,36,gold),3.6);
        for(let i=-4;i<=4;i++){
          const y=6-18*Math.exp(-i*i*.4)-i*i*.28;
          const r=3.8+4*Math.exp(-i*i);
          oval(c,8*i,y,r+.9,r+.9,'#be8b48');
          oval(c,8*i,y,r,r,i?'#fff5de':'#8edcdf');
          oval(c,8*i-1.3,y-1.3,r*.5,r*.45,'#fff');
        }
        sparkle(c,0,-20,6);
      }],
      ribbon:[60,39,c=>{
        for(const sign of [-1,1]){
          c.save();c.scale(sign,1);
          shape(c,'M0 -1Q27 -28 26 -6Q32 22 17 13L0 3Z',ramp(c,14,['#982f3e','#e48275','#872339'],true));
          shape(c,'M4 0Q17 0 23 7','#712839',2);c.restore();
        }
        oval(c,0,0,7,9,ramp(c,7,['#953241','#eda998','#84273b']));
      }],
      goggles:[62,34,(c,yaw)=>glasses(c,yaw,true)],
      lantern:[54,65,c=>{
        oval(c,0,-13,11,14,'#795539',3);
        oval(c,0,4,20,23,'#f6d4753d');
        shape(c,'M-12 -9L-10 17H10L12 -9Z',ramp(c,12,['#ed9735','#ffffc7','#efa335']));
        shape(c,'M-12 -9L-10 17H10L12 -9Z','#845735',2.6);
        shape(c,'M-17 -7L-7 -16H7L17 -7ZM-14 16H14L16 21H-16Z',ramp(c,16,brass));
        sparkle(c,0,4,8);
      }],
      fireflies:[224,140,(c,time)=>{
        for(let i=0;i<10;i++){
          const a=i*2.4+time*.075;
          const x=Math.cos(a)*95, y=Math.sin(a)*53;
          const r=11+Math.sin(1.7*time+3*i)*3;
          const glow=c.createRadialGradient(x,y,1,x,y,r);
          glow.addColorStop(0,'#ffffb1');glow.addColorStop(.4,'#ffde5577');glow.addColorStop(1,'#ffda5400');
          oval(c,x,y,r,r,glow);oval(c,x,y,2.3,2.3,'#ffffcb');
        }
      }],
    };
  }
  globalThis.SlothWardrobe={fit,styles};
})();
