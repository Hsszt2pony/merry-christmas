/* 全部 GLSL。没有一张贴图素材：天空、极光、雪、冰、灯都在这里算出来。 */
(function () {
  'use strict';
  const S = {};

  const NOISE = `
float h11(float p){ p=fract(p*.1031); p*=p+33.33; p*=p+p; return fract(p); }
float h21(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
vec2 h22(vec2 p){ vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)); q+=dot(q,q.yzx+33.33); return fract((q.xx+q.yz)*q.zy); }
vec3 h31(float p){ vec3 q=fract(vec3(p)*vec3(.1031,.1030,.0973)); q+=dot(q,q.yzx+33.33); return fract((q.xxy+q.yzz)*q.zyx); }
float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ float s=0.,a=.5; for(int i=0;i<4;i++){ s+=a*vn(p); p=mat2(1.6,1.2,-1.2,1.6)*p; a*=.5; } return s; }
`;

  /* 场景公用：相机、灯光、雾。所有物体共享同一套光。 */
  const SCENE = NOISE + `
uniform vec3 uCam; uniform float uTime;
uniform vec3 uMoon, uTreeCol, uAurCol, uFlash; uniform float uIn; // uIn：1 = 在屋里
uniform vec4 uTreeL;            // 树上三段灯 + 树顶星的亮度
uniform vec4 uCab[9];           // 小屋 0-6、篝火 7、灯笼 8：位置 + 亮度
uniform vec4 uPulse;            // 光环：xz、半径、强度
uniform vec3 uPulseCol;
uniform sampler2D uAur;
const float PI=3.14159265;

vec3 skyBase(vec3 d){
  float y=max(d.y,0.);
  vec3 c=mix(vec3(.021,.042,.092),vec3(.0030,.0075,.025),pow(y,.40));
  c+=vec3(.034,.020,.034)*exp(-y*10.);                        // 地平线上一点紫
  float m=max(dot(d,uMoon),0.);
  c+=vec3(.10,.14,.21)*(pow(m,9.)*.16+pow(m,90.)*.42);       // 月晕
  c+=uFlash*(.25+.5*exp(-y*3.));
  return c;
}
vec3 aurora(vec3 d){
  if(d.y<.005) return vec3(0);
  return texture(uAur,vec2(clamp(atan(d.x,abs(d.z))/3.4+.5,0.,1.),sqrt(d.y))).rgb;
}
vec3 fog(vec3 c,vec3 p){
  vec3 v=p-uCam; float l=length(v); vec3 d=v/l;
  float a=1.-exp(-l*.0034-l*.0048*exp(-max(p.y,0.)*.05));
  vec3 f=skyBase(normalize(vec3(d.x,max(d.y,.015),d.z)))+uAurCol*.012;
  return mix(c,f,clamp(a,0.,1.));
}
/* 地面以上任何一点收到的光 */
vec3 lightAt(vec3 p,vec3 n,float sh){
  vec3 c=mix(vec3(.006,.011,.026),vec3(.017,.033,.076),n.y*.5+.5)+uAurCol*.020*(n.y*.5+.5);
  c+=uFlash*(.6+.4*n.y);
  if(uIn>.5) c=mix(vec3(.030,.018,.013),vec3(.058,.040,.030),n.y*.5+.5); else
  c+=vec3(.34,.44,.62)*max(dot(n,uMoon),0.)*sh;
  for(int i=0;i<3;i++){
    vec3 L=vec3(0.,2.2+2.6*float(i),-1.)-p; float r2=dot(L,L);
    c+=uTreeCol*uTreeL[i]*(max(dot(n,L)/sqrt(r2),0.)*.8+.2)*9./(3.+r2);
  }
  vec3 S=vec3(0.,11.1,-1.)-p; float s2=dot(S,S);
  c+=vec3(.75,.88,1.)*uTreeL.w*(max(dot(n,S)/sqrt(s2),0.)*.8+.2)*9./(6.+s2);
  for(int i=0;i<9;i++){
    vec3 L=uCab[i].xyz-p; float r2=dot(L,L);
    c+=vec3(1.,.50,.17)*uCab[i].w*(max(dot(n,L)/sqrt(r2),0.)*.75+.25)*2.6/(1.2+r2);
  }
  float d=length(p.xz-uPulse.xy)-uPulse.z;
  c+=uPulseCol*uPulse.w*exp(-d*d*.55)*(.35+.65*n.y);
  return c;
}
`;

  /* ---------- 极光：在天顶坐标里沿视线走 34 步，叠出光帘 ---------- */
  S.aurora = NOISE + `
uniform float uTime; uniform vec3 uA,uB; uniform float uGain; uniform int uN;
float curtain(vec2 p){
  vec2 q=p; 
  q+=1.35*vec2(vn(p*.55+uTime*.030),vn(p*.55+7.7-uTime*.024))-.67;
  q+=.42*vec2(vn(p*1.7-uTime*.05),vn(p*1.7+3.1+uTime*.045))-.21;
  float a=1.-abs(2.*vn(q*vec2(.55,.92)+vec2(0.,3.))-1.);
  float b=1.-abs(2.*vn(q*vec2(.8,1.25)+vec2(9.,uTime*.02))-1.);
  return pow(a,22.)*1.3+pow(b,30.)*.8;
}
void main(){
  float az=(uv.x-.5)*3.4, y=uv.y*uv.y; y=max(y,.004);
  float c=sqrt(max(0.,1.-y*y));
  vec3 d=vec3(sin(az)*c,y,-cos(az)*c);
  vec3 s=vec3(0); float j=h21(gl_FragCoord.xy+fract(uTime)*17.);
  for(int i=0;i<uN;i++){
    float k=(float(i)+j)/float(uN);
    float h=.80+.62*k;
    vec2 p=d.xz*(h/(y+.11))*1.25+vec2(.4,1.2);
    float ray=.10+1.5*pow(vn(p*11.+uTime*.10),1.6)+.55*mix(.5,vn(p*27.-uTime*.16),smoothstep(.12,.45,y));
    float v=curtain(p)*ray*smoothstep(0.,.07,k)*exp(-k*3.1);
    s+=mix(mix(uA,vec3(dot(uA,vec3(.33))),.22),uB,smoothstep(.02,.55,k))*v;
  }
  s*=uGain*(34./float(uN))*.17*smoothstep(.02,.24,y)*(.35+.65*smoothstep(1.02,.35,y));
  s*=.25+.75*smoothstep(-.35,.65,cos(az-.25));
  o=vec4(s,1.);
}`;

  /* ---------- 天空 ---------- */
  S.skyV = `layout(location=0) in vec2 a; uniform vec3 uR,uU,uF; uniform vec4 uLens; out vec3 rd;
void main(){ vec2 q=(a+uLens.zw)*uLens.xy; rd=uF+uR*q.x+uU*q.y; gl_Position=vec4(a,.99999,1.); }`;
  S.skyF = SCENE + `in vec3 rd; out vec4 o; uniform float uStars;
void main(){
  vec3 d=normalize(rd);
  vec3 c=skyBase(d);
  vec3 au=aurora(d);
  // 星星：把方向投到立方体面上取格子
  vec3 A=abs(d); vec2 q; float f;
  if(A.x>A.y&&A.x>A.z){ q=d.yz/A.x; f=1.+step(0.,d.x); } else if(A.y>A.z){ q=d.xz/A.y; f=3.+step(0.,d.y); } else { q=d.xy/A.z; f=5.+step(0.,d.z); }
  float st=0.; vec3 sc=vec3(0);
  for(int L=0;L<2;L++){
    float g=L==0?34.:95.; vec2 p=q*g+f*37.; vec2 i=floor(p),r=fract(p);
    vec2 h=h22(i+float(L)*11.); float m=h21(i*1.7+4.);
    float b=L==0?smoothstep(.80,1.,m):smoothstep(.72,1.,m)*.32;
    float e=length(r-.2-h*.6)*(L==0?1.:.85);
    float w=max(fwidth(p.x),.02);
    float tw=.72+.28*sin(uTime*(1.2+3.*h.x)+h.y*40.);
    sc+=mix(vec3(.72,.84,1.),vec3(1.,.85,.68),step(.8,h.y))*b*b*tw*smoothstep(w*1.6,0.,e)*1.9;
  }
  // 淡淡的银河
  vec3 mw=normalize(vec3(.55,.35,.62)); float band=exp(-pow(dot(d,mw)*3.2,2.));
  float dust=fbm(d.xz*4.+d.y*3.); c+=vec3(.020,.026,.044)*band*smoothstep(.25,.8,dust);
  sc*=1.+band*.8;
  c+=sc*uStars*smoothstep(.0,.22,d.y)*(1.-clamp(dot(au,vec3(.6)),0.,.7));
  c+=au;
  // 月亮
  float m=dot(d,uMoon); float mr=acos(clamp(m,-1.,1.))/.021;
  if(mr<1.4){
    vec3 mx=normalize(cross(uMoon,vec3(0,1,0))),my=cross(mx,uMoon);
    vec2 mp=vec2(dot(d,mx),dot(d,my))/.021;
    float sea=smoothstep(.35,.75,fbm(mp*1.6+3.))*.42;
    float lim=sqrt(max(0.,1.-mr*mr));
    c+=vec3(1.,.95,.86)*2.5*(1.-sea)*(.55+.45*lim)*smoothstep(1.02,.96,mr);
  }
  o=vec4(c,1.);
}`;

  /* ---------- 雪地 / 雪山 ---------- */
  S.groundV = `layout(location=0) in vec3 p; layout(location=1) in vec3 n; uniform mat4 uVP; out vec3 P,N;
void main(){ P=p; N=n; gl_Position=uVP*vec4(p,1.); }`;
  S.groundF = SCENE + `in vec3 P,N; out vec4 o; uniform sampler2D uShadow; uniform float uClip; uniform float uShadowR;
uniform sampler2D uPadT; uniform vec4 uPad[4]; uniform float uPx;
vec2 pad(vec2 w,float lod){ // x 压下去多深，y 两边堆起来多高
  vec2 r=vec2(0);
  for(int i=0;i<4;i++) if(uPad[i].w>.5){ vec2 q=(w-uPad[i].xy)/uPad[i].z; if(max(abs(q.x),abs(q.y))<.985) r=max(r,textureLod(uPadT,(q*.5+.5+vec2(float(i&1),float(i>>1)))*.5,lod).rg); }
  return r;
}
float dig(vec2 h){ return h.y*(1.-h.x)*.022-h.x*.060; }
void main(){
  if(uClip>.5&&P.y<0.) discard;
  float dist=length(P-uCam);
  vec3 n=normalize(N);
  float far=smoothstep(60.,130.,length(P.xz));
  // 风吹出来的细纹
  float e=.12; vec2 q=P.xz*vec2(1.1,2.3);
  float a0=fbm(q),ax=fbm(q+vec2(e,0)),az=fbm(q+vec2(0,e));
  n=normalize(n+vec3(a0-ax,0.,a0-az)/e*.16*smoothstep(70.,8.,dist));
  vec2 su=P.xz/uShadowR*.5+.5; vec4 sm=texture(uShadow,su);
  float edge=step(abs(P.x),uShadowR)*step(abs(P.z),uShadowR);
  float sh=mix(1.,sm.r,edge), ao=mix(1.,sm.g,edge);
  float cut=0.;
  if(uClip<.5&&dist<60.){
    float lod=max(0.,log2(dist*uPx*1.4/.009)), d=.011*exp2(lod); vec2 h=pad(P.xz,lod);
    float hx=dig(pad(P.xz+vec2(d,0.),lod))-dig(pad(P.xz-vec2(d,0.),lod)), hz=dig(pad(P.xz+vec2(0.,d),lod))-dig(pad(P.xz-vec2(0.,d),lod));
    n=normalize(n-vec3(hx,0.,hz)/(2.*d)*1.15); cut=h.x;
    // 沟沿挡住月光：朝月亮的方向看一眼有没有更高的雪
    vec2 m=normalize(uMoon.xz); float h0=dig(h),o1=dig(pad(P.xz+m*.05,lod))-h0-.014,o2=dig(pad(P.xz+m*.11,lod))-h0-.032; sh*=1.-.85*smoothstep(0.,.016,max(o1,o2));
  }
  vec3 L=lightAt(P,n,sh)*mix(1.,.50,cut*cut);
  // 远山：陡处露岩
  float rock=smoothstep(.80,.60,n.y+.16*(fbm(P.xz*.09)-.5))*far;
  vec3 alb=mix(vec3(.80,.86,.95),vec3(.10,.115,.15),rock);
  vec3 c=alb*L*mix(.45,1.,ao);
  // 雪粒闪光：只在正好反射到眼睛的格子里亮
  if(dist<46.){
    vec3 V=normalize(uCam-P); vec2 g=P.xz*26.; vec2 id=floor(g); vec3 h=h31(h21(id)*917.);
    vec3 gn=normalize(n+(h-.5)*1.5); vec3 H=normalize(V+uMoon);
    float s=pow(max(dot(gn,H),0.),220.)*sh*.8;
    vec3 T=normalize(vec3(0.,5.,-1.)-P); s+=pow(max(dot(gn,normalize(V+T)),0.),160.)*uTreeL.y*.7; s*=1.-cut*.8;
    vec2 r=fract(g)-.5; c+=vec3(1.,.96,.9)*s*smoothstep(mix(.20,.42,smoothstep(4.,16.,dist)),.06,length(r))*3.2*smoothstep(46.,10.,dist)*mix(.30,1.,smoothstep(3.,14.,dist));
  }
  o=vec4(fog(c,P),1.);
}`;

  /* 一段笔画：两端圆头的凹槽，外侧挤出一道雪棱。用取最大值的混合，笔画交叉处自然连通 */
  S.stampV = `layout(location=0) in vec2 c; layout(location=1) in vec4 a; layout(location=2) in vec2 b; uniform vec3 uPadC; out vec2 W; flat out vec4 S; flat out vec2 R;
void main(){ vec2 d=a.zw-a.xy; float l=length(d); d=l>1e-5?d/l:vec2(1.,0.); float m=max(b.x,b.y)*2.2+.02; W=(a.xy+a.zw)*.5+d*c.x*(l*.5+m)+vec2(-d.y,d.x)*c.y*m; S=a; R=b; gl_Position=vec4((W-uPadC.xy)/uPadC.z,0.,1.); }`;
  S.stampF = NOISE + `in vec2 W; flat in vec4 S; flat in vec2 R; out vec4 o;
void main(){ vec2 e=S.zw-S.xy; float k=clamp(dot(W-S.xy,e)/max(dot(e,e),1e-8),0.,1.); float r=mix(R.x,R.y,k), n=vn(W*34.), n2=vn(W*90.+7.);
  float d=length(W-S.xy-e*k)/r+(n-.5)*.24+(n2-.5)*.12; float dep=smoothstep(1.06,.52,d)*(.90+.10*n2); float rim=smoothstep(.88,1.18,d)*smoothstep(1.95,1.25,d)*(.35+.65*n);
  o=vec4(dep,rim,0.,1.); }`;

  /* ---------- 冰湖：倒影 + 裂纹 + 浮雪 ---------- */
  S.lakeV = `layout(location=0) in vec2 a; uniform mat4 uVP; out vec3 P; void main(){ P=vec3(a.x,0.,a.y); gl_Position=uVP*vec4(P,1.); }`;
  S.lakeF = SCENE + `in vec3 P; out vec4 o; uniform sampler2D uRefl; uniform vec2 uRes; uniform sampler2D uShadow; uniform float uShadowR;
float crack(vec2 p){ // 沃罗诺伊边缘
  vec2 i=floor(p),f=fract(p); float a=9.,b=9.;
  for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec2 g=vec2(x,y); vec2 r=g+h22(i+g)-f; float d=dot(r,r); if(d<a){b=a;a=d;}else if(d<b)b=d; }
  return sqrt(b)-sqrt(a);
}
void main(){
  vec3 V=normalize(uCam-P); float dist=length(uCam-P);
  float e=.25; vec2 q=P.xz*.7; float n0=fbm(q);
  vec2 w=vec2(n0-fbm(q+vec2(e,0)),n0-fbm(q+vec2(0,e)))/e;
  vec3 n=normalize(vec3(w.x*.055,1.,w.y*.055));
  float F=.03+.97*pow(1.-max(dot(V,n),0.),5.);
  vec2 s=gl_FragCoord.xy/uRes; s+=w*vec2(.011,.020);
  vec3 r=vec3(0); float tw=0.;
  float jit=h21(gl_FragCoord.xy);
  for(int i=0;i<7;i++){ float k=(float(i)+jit)/7.-.5; float g=exp(-k*k*5.);
    r+=min(texture(uRefl,s+vec2(k*.004,k*.034)).rgb,vec3(6.))*g; tw+=g; }
  r/=tw;
  vec2 cp=P.xz*.23+.28*vec2(fbm(P.xz*.5),fbm(P.xz*.5+9.));
  float c1=crack(cp), c2=crack(cp*2.7+5.);
  float line=(1.-smoothstep(.0,.028+dist*.0007,c1))*.55+(1.-smoothstep(.0,.03+dist*.001,c2))*.16;
  line*=smoothstep(60.,14.,dist);
  vec2 su=P.xz/uShadowR*.5+.5; float sh=texture(uShadow,su).r;
  vec3 L=lightAt(P,n,sh);
  vec3 ice=vec3(.004,.012,.024)+vec3(.050,.095,.14)*L*(.4+.7*n0);
  vec3 c=ice+vec3(.55,.70,.85)*L*line;
  c+=r*clamp(F*1.15+.34,0.,1.);
  // 薄薄的浮雪，越靠岸越多
  vec2 el=(P.xz-vec2(0.,24.))/vec2(38.,21.5); float shore=smoothstep(.62,1.02,length(el)+.16*(fbm(P.xz*.35)-.5));
  float drift=smoothstep(.55,.72,fbm(P.xz*vec2(.16,.42)+4.)+shore*.42);
  c=mix(c,vec3(.78,.85,.95)*L,drift*.86);
  o=vec4(fog(c,P),1.);
}`;

  /* ---------- 松林（实例化） ---------- */
  S.pineV = SCENE + `
layout(location=0) in vec3 p; layout(location=1) in vec3 n; layout(location=2) in vec4 I; layout(location=3) in vec2 J;
uniform mat4 uVP; uniform vec3 uShake; out vec3 C; out vec3 P; out float vSnow; 
void main(){
  float cs=cos(J.x),sn=sin(J.x); mat2 R=mat2(cs,sn,-sn,cs);
  vec3 q=p; q.xz=R*q.xz; vec3 N=n; N.xz=R*N.xz;
  vec2 sd=I.xz-uShake.xy; float sk=step(dot(sd,sd),.01)*uShake.z*sin(uTime*26.)*.055*p.y*p.y;
  float sway=sk+sin(uTime*.7+I.x*.4+I.z*.3)*.012*p.y*p.y;
  P=vec3(I.x,I.y,I.z)+vec3(q.x*J.y+sway,q.y,q.z*J.y)*I.w;
  N=normalize(N);
  float rim=length(p.xz);
  vSnow=smoothstep(.12,.55,N.y+.25*(h21(vec2(I.x+p.y*9.,rim*7.+J.x))-.5));
  vec3 L=lightAt(P,N,.55+.45*smoothstep(.0,.5,p.y));
  vec3 g=mix(vec3(.030,.052,.052),vec3(.050,.078,.064),h11(I.x*3.1));
  C=fog(mix(g,vec3(.74,.81,.92),vSnow*.9)*L*(.45+.55*smoothstep(0.,.35,rim+p.y*.2)),P);
  gl_Position=uVP*vec4(P,1.);
}`;
  S.flatF = `in vec3 C; in vec3 P; out vec4 o; uniform float uClip; uniform vec3 uCam; uniform vec4 uSee;
void main(){
  if(uClip>.5&&P.y<0.) discard;
  if(uSee.w>0.){ // 挡在镜头和小人之间的枝叶，用网点淡掉
    vec3 a=uSee.xyz-uCam; float L=length(a); a/=L; float t=dot(P-uCam,a); float d=length(P-uCam-a*t);
    float k=smoothstep(1.25,.55,d)*smoothstep(L-.35,L-.9,t)+smoothstep(2.2,1.1,t)*step(t,2.2)*step(d,2.5);
    vec2 g=mod(gl_FragCoord.xy,4.); float b=fract(dot(floor(g),vec2(.25,.5625))+.5*mod(floor(g.x)+floor(g.y),2.));
    if(b<k*uSee.w) discard;
  }
  o=vec4(C,1.);
}`;

  /* ---------- 小人 ---------- */
  S.charV = `layout(location=0) in vec3 p; layout(location=1) in vec3 n; layout(location=2) in vec2 k; uniform mat4 uVP; uniform mat4 uB[15];
out vec3 P,N,Q; flat out int mt; void main(){ mat4 m=uB[int(k.x+.5)]; Q=p; P=(m*vec4(p,1.)).xyz; N=mat3(m)*n; mt=int(k.y+.5); gl_Position=m[3][3]<.5?vec4(2,2,2,1):uVP*vec4(P,1.); }`;
  S.charF = SCENE + `in vec3 P,N,Q; flat in int mt; out vec4 o; uniform float uClip,uBlink; uniform vec3 uK[14];
void main(){
  if(uClip>.5&&P.y<0.) discard;
  vec3 n=normalize(N),V=normalize(uCam-P); vec3 alb=uK[mt]; float fz=0.;
  if(mt==8){ o=vec4(vec3(1.,.55,.20)*(5.+.7*sin(uTime*9.)*sin(uTime*5.3)),1.); return; }
  if(mt==1){ // 脸：眼睛、腮红、嘴、头发
    vec3 f=(Q-vec3(0.,.155,0.))/vec3(.185,.172,.178); float ax=abs(f.x);
    float hair=max(smoothstep(.22,.12,f.z-.10*ax),smoothstep(.12,.22,f.y+.05*cos(f.x*13.)-.06-.10*ax));
    alb=mix(alb,vec3(.95,.30,.24),.42*exp(-dot(vec2(ax-.56,f.y+.34)*4.2,vec2(ax-.56,f.y+.34)*4.2))*step(0.,f.z));
    vec2 e=vec2(ax-.33,f.y+.10)/vec2(.092,mix(.150,.020,uBlink)); float eye=smoothstep(1.15,.85,length(e))*step(0.,f.z);
    float gl=smoothstep(.40,.22,length((vec2(f.x-.33*sign(f.x),f.y+.10)-vec2(.030,.055))/vec2(.085)))*(1.-uBlink);
    float my=f.y+.47-2.6*f.x*f.x; float mouth=smoothstep(.030,.014,abs(my))*smoothstep(.15,.11,ax)*step(0.,f.z);
    alb=mix(alb,vec3(.30,.06,.05),mouth*.85); alb=mix(alb,vec3(.018,.012,.014),eye); alb=mix(alb,vec3(.050,.028,.020),hair); fz=eye*gl*(1.-hair);
  } else if(mt==2){ float a=atan(Q.x,Q.z); alb*=.80+.28*smoothstep(-.4,.5,sin(a*26.))*step(.001,length(Q.xz)); alb*=.92+.16*vn(vec2(a*20.,Q.y*90.)); }
  else if(mt==3){ float f=vn(Q.xy*95.)*.5+vn(Q.zy*120.)*.5; alb*=.78+.35*f; n=normalize(n+(f-.5)*.6); }
  else if(mt==10){ // 滚出来的雪：表面一粒一粒，留着手拍过的坑
    vec3 e=vec3(.045,0.,0.); 
#define SN(q) (vn((q).xy*5.+3.)+vn((q).yz*5.+7.)+vn((q).zx*5.)+.16*(vn((q).xy*19.)+vn((q).yz*19.+5.)+vn((q).zx*19.+9.)))
    float h=SN(Q); vec3 g=vec3(SN(Q+e.xyy),SN(Q+e.yxy),SN(Q+e.yyx))-h; n=normalize(n-(g-Q*dot(g,Q))*1.05); alb*=.84+.14*h/1.74;
  }
  else if(mt==9){ alb*=.7+.6*vn(vec2(Q.y*60.,Q.x*30.)); }
  else if(mt==11){ alb*=.82+.25*smoothstep(.3,.6,vn(vec2(Q.z*16.,2.))); }
  else if(mt==0){ alb*=.90+.18*vn(vec2(atan(Q.x,Q.z)*40.,Q.y*130.)); }
  vec3 L=lightAt(P,n,1.)+vec3(.020,.026,.040); float rim=pow(1.-max(dot(n,V),0.),3.);
  vec3 c=alb*L*1.12+rim*(skyBase(reflect(-V,n))*1.4+uAurCol*.05)*(mt==3?1.4:.8)+alb*L*rim*.5;
  if(mt==7) c+=vec3(1.,.6,.25)*.35*pow(max(dot(n,V),0.),3.)*uK[7];
  if(mt==13||mt==12) c+=(skyBase(reflect(-V,n))*2.+vec3(.9,.95,1.)*pow(max(dot(reflect(-V,n),uMoon),0.),40.)*.8)*(mt==13?.8:.25);
  if(mt==10){ vec3 h=h31(h21(floor(Q.xy*30.)+floor(Q.z*30.)*7.)*917.); c+=vec3(1.,.97,.92)*pow(max(dot(normalize(n+(h-.5)*1.5),normalize(V+uMoon)),0.),260.)*.7; }
  c+=vec3(1.)*fz*.9;
  o=vec4(fog(c,P),1.);
}`;

  /* ---------- 小屋里面。材质编号见 room.js ---------- */
  S.roomF = SCENE + `in vec3 P,N,Q; flat in int mt; out vec4 o; uniform vec3 uColA,uColB,uAcc,uWall; // uAcc 布料的主色，uWall 墙的深浅：七户人家各不相同
const vec3 AL[25]=vec3[25](vec3(.31,.205,.130),vec3(.225,.145,.090),vec3(.30,.27,.26),vec3(.030,.022,.020),vec3(.50,.050,.045),vec3(.060,.23,.13),vec3(.80,.73,.62),vec3(1.),vec3(0.),vec3(.150,.075,.038),vec3(.80,.86,.95),vec3(.78,.37,.11),vec3(.55,.36,.12),vec3(.46,.21,.075),vec3(.10,.20,.40),vec3(.4),vec3(.30,.20,.12),vec3(1.),vec3(.86,.56,.42),vec3(.050,.17,.085),vec3(1.),vec3(.02),vec3(.5),vec3(.74,.30,.07),vec3(1.));
void main(){
  vec3 n=normalize(N),V=normalize(uCam-P),alb=mt==4?uAcc:mt==0?AL[0]*uWall:AL[mt],L; vec3 em=vec3(0.);
  if(mt==17){ if(dot(n,V)<0.) discard; float f=pow(1.-dot(n,V),3.); vec3 r=reflect(-V,n); float hl=pow(max(dot(r,normalize(vec3(-.5,.8,.6))),0.),60.)+.6*pow(max(dot(r,normalize(vec3(-.8,.1,-.3))),0.),30.); o=vec4(vec3(.55,.70,.95)*f*.45+vec3(1.,.85,.6)*hl*1.4+vec3(.012,.018,.030),f*.35+.05); return; }
  if(mt==7){ o=vec4(vec3(1.,.60,.24)*5.,1.); return; }
  if(mt==20){ float h=h21(floor(Q.xz*9.)+floor(Q.y*9.)*3.); vec3 c=h<.34?uColA:h<.67?uColB:vec3(1.,.72,.32); c/=max(c.r,max(c.g,c.b)); o=vec4(c*c*(1.05+.5*sin(uTime*(1.+h*2.)+h*40.)),1.); return; }
  if(mt==24){ o=vec4(vec3(1.,.66,.34)*(1.1+.5*smoothstep(1.6,1.25,Q.y)),1.); return; }
  if(mt==8){ // 窗外：山、林子、亮着灯的树，雪在落
    vec2 q=vec2((Q.x-1.30)/.62,(Q.y-1.42)/.52), v=q+(P-uCam).xy/length(P-uCam)*.35; float hill=-.10+.22*vn(vec2(v.x*2.2+3.,1.))+.05*vn(vec2(v.x*14.,4.));
    vec3 c=mix(vec3(.050,.090,.20),vec3(.016,.030,.085),smoothstep(-.2,1.,v.y))+uAurCol*.10*smoothstep(.1,.9,v.y)*vn(vec2(v.x*3.+uTime*.06,v.y*.8));
    c=mix(vec3(.10,.15,.27),c,smoothstep(hill-.02,hill+.02,v.y)); float t=(v.y+.42)/.85, w=.27*(1.-t); float tr=step(0.,t)*smoothstep(w+.03,w-.02,abs(v.x-.15));
    c=mix(c,vec3(.03,.10,.07),tr); vec2 g=v*vec2(17.,15.); vec2 id=floor(g); float h=h21(id); c+=mix(uColA,uColB,step(.6,h))*tr*smoothstep(.30,.05,length(fract(g)-.5))*step(.35,h)*(1.2+.8*sin(uTime*(1.+h)+h*30.))*1.6; c+=uColA*.10*exp(-dot(v-vec2(.15,0.),v-vec2(.15,0.))*4.);
    for(int i=0;i<3;i++){ float k=float(i); vec2 s=v*(4.+k*3.)+vec2(sin(uTime*.3+k)*.4,uTime*(.55+.2*k)); vec2 j=floor(s); vec2 r=h22(j+k*9.); c+=vec3(.6,.7,.9)*smoothstep(.10,.02,length(fract(s)-.2-.6*r))*.7; }
    float fr=smoothstep(.62,1.25,length(q*vec2(.95,1.))+.35*vn(q*7.)); c=mix(c,vec3(.42,.52,.68),fr*.65); o=vec4(c*1.15,1.); return; }
  if(mt==0){ float b=fract(abs(n.x)>.5?Q.y*3.4:Q.y*3.4), g=smoothstep(0.,.07,b)*smoothstep(1.,.93,b); float id=floor(Q.y*3.4); alb*=(.45+.55*g)*(.80+.36*vn(vec2((Q.x+Q.z)*2.2+id*7.,Q.y*42.))); n=normalize(n+vec3(0.,(smoothstep(.0,.5,b)-smoothstep(.5,1.,b)-.5)*-.0+(.5-b)*.35,0.)); }
  else if(mt==1){ float r=Q.z*3.1, b=fract(r), id=floor(r); float s=fract(Q.x*.42+h11(id)*3.); float g=smoothstep(0.,.05,b)*smoothstep(1.,.95,b)*smoothstep(0.,.008,s); alb*=(.40+.60*g)*(.70+.35*h21(vec2(id,floor(Q.x*.42+h11(id)*3.)))+.28*vn(vec2(Q.x*3.,Q.z*60.))); }
  else if(mt==2){ vec2 u=abs(n.x)>.5?Q.zy:abs(n.y)>.5?Q.xz:Q.xy; u=u*vec2(4.2,6.5); u.x+=.5*mod(floor(u.y),2.); vec2 f=fract(u); float g=smoothstep(0.,.10,f.x)*smoothstep(1.,.90,f.x)*smoothstep(0.,.14,f.y)*smoothstep(1.,.86,f.y); alb*=(.45+.55*g)*(.62+.6*h21(floor(u)))*(.85+.3*vn(u*6.)); }
  else if(mt==3){ em=vec3(1.,.26,.05)*.55*exp(-dot((Q.xy-vec2(-1.25,.25))*vec2(2.4,1.8),(Q.xy-vec2(-1.25,.25))*vec2(2.4,1.8))*2.); }
  else if(mt==4||mt==5||mt==14){ alb*=.80+.36*vn(vec2(Q.x+Q.z,Q.y)*95.); if(mt==4&&abs(Q.x)>1.&&Q.z<-2.1) alb*=.8+.2*sin(Q.x*70.); }
  else if(mt==9){ alb*=.75+.5*vn(vec2(Q.x+Q.z,Q.y)*vec2(9.,30.)); }
  else if(mt==15){ float h=h21(vec2(floor(Q.z*19.),floor(Q.y*2.2))); alb=h<.25?vec3(.38,.06,.05):h<.5?vec3(.07,.17,.13):h<.72?vec3(.09,.13,.27):h<.88?vec3(.45,.30,.12):vec3(.55,.49,.40); }
  else if(mt==16){ alb*=.6+.6*step(.5,fract(Q.x*9.))+.2*vn(Q.xz*80.); }
  else if(mt==22){ float r=length(Q.xz-vec2(-.35,.15))/1.2; float a=atan(Q.x+.35,Q.z-.15); alb=r>.90?vec3(.74,.66,.54):r>.80?uAcc*.85:r>.70?vec3(.70,.62,.50):r>.36?mix(uAcc*.85,vec3(.72,.62,.48),smoothstep(.06,.03,abs(abs(fract(a*1.9099)-.5)*.34-abs(r-.53)*.9))):r>.30?vec3(.74,.66,.54):vec3(.06,.20,.13); alb*=.72+.40*vn(Q.xz*vec2(120.)); }
  else if(mt==11){ alb*=mix(.55,1.1,smoothstep(.30,.62,.5+.5*sin(Q.x*46.+3.*vn(Q.zy*9.)))); alb*=.82+.3*vn(Q.xz*130.+Q.y*60.); }
  else if(mt==10){ alb*=.92+.1*vn(P.xz*8.); }
  L=lightAt(P,n,0.); float rim=pow(1.-max(dot(n,V),0.),3.);
  // 墙角、地板边缘暗一点
  vec3 R=P-vec3(0.,300.,400.); float ao=1.; if(mt==0||mt==1) ao=mix(.45,1.,smoothstep(0.,.55,min(min(3.-abs(R.x),R.z+2.3),mt==1?9.:R.y+.05)));
  if(mt==10){ L=lightAt(P,n,0.)*.35+vec3(.020,.036,.078)*(n.y*.5+.5)+uAurCol*.05*(n.y*.5+.5)+vec3(.34,.44,.62)*max(dot(n,normalize(vec3(.35,.75,.5))),0.)*.42; }
  vec3 c=alb*L*ao+em+alb*L*rim*.35; if(mt==12) c+=vec3(1.,.7,.35)*pow(max(dot(reflect(-V,n),normalize(vec3(-.5,.6,.5))),0.),24.)*.6;
  o=vec4(c,1.);
}`;

  /* ---------- 雪上的痕迹：贴着地面的小片，按凹陷的形状重新受光 ---------- */
  S.markV = `layout(location=0) in vec2 c; layout(location=1) in vec4 a; layout(location=2) in vec4 b; layout(location=3) in vec3 n; uniform mat4 uVP; uniform vec3 uCam;
out vec3 P,F,S; out vec2 q; flat out vec3 N; flat out vec2 K; void main(){
  vec3 f=vec3(sin(a.w),0.,cos(a.w)); f=normalize(f-n*dot(f,n)); vec3 s=cross(n,f); q=c; N=n; F=f; S=s; K=vec2(b.x,b.w);
  P=a.xyz+s*c.x*b.y+f*c.y*b.z+n*.012; gl_Position=uVP*vec4(P,1.);
  // 雪面起伏不平，贴片会陷进去：只把深度往镜头方向挪一点，位置不变
  float k=b.x<.5?.09:b.x<1.5?.05:b.x<2.5?.38:b.x<4.5?.16:.22; vec4 z=uVP*vec4(P+normalize(uCam-P)*k,1.); gl_Position.z=z.z/z.w*gl_Position.w; }`;
  S.markF = SCENE + `in vec3 P,F,S; in vec2 q; flat in vec3 N; flat in vec2 K; out vec4 o; uniform sampler2D uShadow; uniform float uShadowR;
float el(vec2 p,vec2 c,vec2 r){ return length((p-c)/r); }
float fan(vec2 p,vec2 c,float a0,float a1,float r){ p-=c; float l=length(p),a=atan(p.x,p.y); return max(l/r,1.+max(a0-a,a-a1)*l*3.5); }
float shape(vec2 p){ // <1 为踩下去的部分
  if(K.x<.5) return min(el(p,vec2(0.,.26),vec2(.52,.50)),el(p,vec2(0.,-.46),vec2(.42,.34)));
  if(K.x>2.5) return length(p)*1.35+.25*vn(p*4.+N.xz*50.);
  p.x=abs(p.x); float g=.35+.65*K.y;
  float d=min(el(p,vec2(0.,.52),vec2(.17,.17)),el(p,vec2(0.,.06),vec2(.19,.36)));
  d=min(d,fan(p,vec2(.10,.30),1.57-.75*g,1.57+.62*g,.62)); return min(d,fan(p,vec2(.05,-.18),2.55-.18*g,3.05,.72));
}
float H(vec2 p){ float d=K.x>4.5?abs(p.x)*1.5+(vn(P.xz*9.)-.5)*.22:shape(p); return -smoothstep(1.12,.80,d)+.20*smoothstep(1.02,1.14,d)*smoothstep(1.42,1.14,d); }
void main(){
  vec3 sm=texture(uShadow,P.xz/uShadowR*.5+.5).rgb;
  if(uIn>.5) sm=vec3(1.);
  if(K.x>3.5&&K.x<4.5){ float r=length(q); o=vec4(0.,0.,0.,K.y*smoothstep(1.,.1,r)); return; }
  if(K.x>.5&&K.x<1.5){ float e=smoothstep(1.,.2,abs(q.x)); vec3 L=lightAt(P,N,1.); float a=e*.55*K.y; o=vec4(fog(vec3(.75,.88,1.)*L,P)*a,a); return; }
  float e=.05,h=H(q); vec2 g=vec2(H(q+vec2(e,0.))-h,H(q+vec2(0.,e))-h)/e; float dep=K.x>4.5?.13:K.x>2.5?-.10:K.x>1.5?.11:.17;
  float fb=(vn(P.xz*22.)-.5)*(K.x>4.5?.35:0.);
  vec3 n=normalize(N-(S*(g.x+fb)+F*g.y)*dep*1.5); vec3 L=lightAt(P,n,sm.r)*mix(.45,1.,sm.g);
  if(K.x>4.5){ float d=abs(q.x)*1.5+(vn(P.xz*9.)-.5)*.22, a=smoothstep(1.45,1.15,d)*smoothstep(1.,.45,abs(q.y)); vec3 c=vec3(.80,.86,.95)*L*mix(1.,.74,smoothstep(1.1,.7,d)); o=vec4(fog(c,P)*a,a); return; }
  float d=shape(q); float a=smoothstep(1.45,1.12,d)*(K.x>1.5?K.y:1.); float in_=smoothstep(1.1,.85,d);
  vec3 c=vec3(.80,.86,.95)*L*mix(1.,K.x>2.5?1.05:.50,in_); o=vec4(fog(c,P)*a,a);
}`;

  /* 碎雪 0、雪球 1、呵气 2、火星 3 */
  S.bitV = SCENE + `layout(location=0) in vec2 c; layout(location=1) in vec4 a; layout(location=2) in vec4 b; uniform mat4 uVP; uniform vec3 uR,uU; out vec2 q; out vec3 L0,L1; flat out vec2 K;
void main(){ q=c; K=b.xy; L0=lightAt(a.xyz,vec3(0.,1.,0.),1.); L1=lightAt(a.xyz,normalize(uCam-a.xyz),1.); gl_Position=uVP*vec4(a.xyz+(uR*c.x+uU*c.y)*a.w,1.); }`;
  S.bitF = `in vec2 q; in vec3 L0,L1; flat in vec2 K; out vec4 o; void main(){ float r=length(q); if(r>1.) discard;
  if(K.x<.5){ float a=smoothstep(1.,.1,r)*K.y*.75; o=vec4(vec3(.86,.91,.98)*(L0*.6+L1*.5)*a,a); }
  else if(K.x<1.5){ float a=smoothstep(1.,.88,r); o=vec4(vec3(.86,.91,.98)*mix(L1,L0,.5+.5*q.y)*a,a); }
  else if(K.x<2.5){ float a=smoothstep(1.,0.,r)*K.y; o=vec4((L0*.5+L1*.5+.02)*a,a); }
  else o=vec4(vec3(1.,.42,.10)*7.*K.y*smoothstep(1.,.2,r),0.); }`;

  /* 篝火 */
  S.flameV = `layout(location=0) in vec2 a; uniform mat4 uVP; uniform vec3 uFire,uR; uniform vec2 uFlS; out vec2 q; void main(){ q=a; vec3 r=normalize(vec3(uR.x,0.,uR.z)); gl_Position=uVP*vec4(uFire+r*a.x*.55*uFlS.x+vec3(0.,.12+(a.y*.5+.5)*1.25*uFlS.y,0.),1.); }`;
  S.flameF = NOISE + `in vec2 q; out vec4 o; uniform float uTime; void main(){ float y=q.y*.5+.5; vec2 p=vec2(q.x*1.5,y*2.2-uTime*1.7);
  float n=fbm(p*1.7)+.5*fbm(p*4.1+7.); float x=q.x+(n-.72)*.75*y; float w=mix(.62,.05,pow(y,.75)); float f=smoothstep(w,w*.15,abs(x))*smoothstep(1.,.35,y+(n-.7)*.7)*smoothstep(0.,.08,y);
  vec3 c=mix(vec3(1.,.16,.02),vec3(1.,.62,.18),smoothstep(.15,.8,f))+vec3(1.,.85,.5)*smoothstep(.7,1.,f)*.8; o=vec4(c*f*3.6+vec3(1.,.35,.08)*.16*exp(-dot(q*vec2(1.6,1.1)+vec2(0.,.5),q*vec2(1.6,1.1)+vec2(0.,.5))*2.2)*smoothstep(1.,.6,length(q)),0.); }`;

  /* ---------- 小屋：m = 材质（0 木墙 1 雪顶 2 窗 3 石烟囱 4 门 5 礼盒 6 丝带） ---------- */
  S.houseV = `layout(location=0) in vec3 p; layout(location=1) in vec3 n; layout(location=2) in vec4 m; uniform mat4 uVP;
out vec3 P,N; out vec4 M; void main(){ P=p; N=n; M=m; gl_Position=uVP*vec4(p,1.); }`;
  S.houseF = SCENE + `in vec3 P,N; in vec4 M; out vec4 o; uniform float uClip; uniform vec3 uGift[3];
void main(){
  if(uClip>.5&&P.y<0.) discard;
  vec3 n=normalize(N); vec3 L=lightAt(P,n,.8); vec3 c; int m=int(M.x+.5);
  if(m==0){ float b=fract(M.z*7.); float g=smoothstep(.0,.12,b)*smoothstep(1.,.88,b); c=vec3(.16,.085,.050)*(.55+.45*g)*(.8+.4*vn(vec2(M.y*5.,M.z*46.)))*L; }
  else if(m==1){ c=vec3(.80,.87,.96)*L; }
  else if(m==2){
    vec2 q=M.yz; vec2 a=abs(q-.5); float bar=step(.035,a.x)*step(.035,a.y)*step(a.x,.44)*step(a.y,.44);
    float glow=.62+.38*smoothstep(1.,.0,length(q-vec2(.5,.35)));
    float fl=.9+.1*sin(uTime*(2.+M.w*3.)+M.w*30.)*sin(uTime*3.7+M.w*11.);
    c=mix(vec3(.05,.025,.015)*2.,vec3(1.,.53,.17)*3.4*glow*fl,bar);
  }
  else if(m==3){ c=vec3(.12,.11,.12)*(.7+.5*h21(floor(P.xy*vec2(5.,8.))))*L; }
  else if(m==7){ c=vec3(.012,.036,.022)*(L+uTreeCol*uTreeL.y*.25); }
  else if(m==4){ c=vec3(.20,.05,.035)*L*(.7+.3*step(.1,fract(M.y*4.))); }
  else if(m==5){ c=uGift[int(M.w+.5)]*L*1.1; }
  else { c=vec3(1.,.86,.55)*L*1.25; }
  o=vec4(fog(c,P),1.);
}`;

  /* ---------- 圣诞树：每根松针一个三角形 ---------- */
  S.needleV = SCENE + `
layout(location=0) in float vi; layout(location=1) in vec3 b; layout(location=2) in vec3 d; layout(location=3) in vec4 k; // k: 雪, 灯光A, 灯光B, 随机
uniform mat4 uVP; uniform vec3 uColA,uColB; uniform float uWave; out vec3 C; out vec3 P;
void main(){
  float len=length(d); vec3 D=d/len; vec3 V=normalize(uCam-b);
  vec3 s=normalize(cross(D,V)); float w=mix(.0125,.021,k.x);
  vec3 q=b; float tip=0.;
  if(vi<.5) q-=s*w; else if(vi<1.5) q+=s*w; else { q+=d; tip=1.; }
  float amp=.010*length(b.xz-vec2(0.,-1.)); q.x+=sin(uTime*1.1+b.y*1.3+b.z)*amp; q.y+=sin(uTime*1.5+b.x*2.)*amp*.5;
  vec3 N=normalize(vec3(b.x,1.1,b.z+1.)*vec3(.55,1.,.55)+D*.5);
  float hy=(b.y-1.)/9.2; float on=smoothstep(uWave+.02,uWave-.08,1.-hy);
  vec3 L=mix(vec3(.010,.018,.034),vec3(.050,.082,.150),N.y*.5+.5)+vec3(.22,.30,.46)*max(dot(N,uMoon),0.)+uFlash*.7;
  vec3 warm=(uColA*k.y+uColB*k.z)*on;
  float r2=length(b-vec3(0.,10.9,-1.)); L+=vec3(.6,.8,1.)*uTreeL.w*1.6/(1.+r2*r2*1.6);
  float d2=length(b.xz-uPulse.xy)-uPulse.z; L+=uPulseCol*uPulse.w*exp(-d2*d2*.55)*.6;
  vec3 g=mix(vec3(.020,.075,.044),vec3(.055,.140,.066),k.w)*(.6+.9*tip);
  vec3 alb=mix(g,vec3(.80,.87,.96),k.x);
  float depth=smoothstep(.0,1.,length(b.xz-vec2(0.,-1.))/(.25+3.3*(1.-hy)));
  C=alb*(L*(.25+.75*depth)+warm*.50*(1.-.35*k.x));
  C=fog(C,q); P=q; gl_Position=uVP*vec4(q,1.);
}`;

  /* 灯泡：HDR 小亮点 + 自带光晕 */
  S.bulbV = SCENE + `
layout(location=0) in vec2 c; layout(location=1) in vec4 b; layout(location=2) in vec4 k; // b: 位置+尺寸, k: 颜色类, 相位, 顺序, 类型(0 灯 1 星)
uniform mat4 uVP; uniform vec3 uR,uU,uColA,uColB; uniform float uWave,uDim,uPx,uVil; out vec2 q; out vec3 C;
void main(){
  float hy=(b.y-1.)/9.2; float on=smoothstep(uWave+.01,uWave-.05,1.-hy);
  float hot=exp(-pow((uWave-1.+hy-.05)*14.,2.))*step(uWave,1.35)*step(.002,uWave);
  float tw=.62+.38*sin(uTime*(1.1+k.y*1.6)+k.y*37.); 
  float chase=pow(.5+.5*sin(k.z*42.-uTime*1.7),8.);
  vec3 col=k.x<.5?uColA:k.x<1.5?uColB:vec3(1.,.90,.74);
  float I=on*(tw*.85+chase*1.4)+hot*5.;
  float s=b.w; 
  if(k.w>1.5){ I=(.7+.3*sin(uTime*(1.+k.y)+k.y*50.))*uVil; col=vec3(1.,.56,.20); }
  else if(k.w>.5){ I=.55*uTreeL.w*(.9+.1*sin(uTime*2.)); col=vec3(.80,.91,1.); s*=1.; }
  float dist=length(uCam-b.xyz); s=max(s,uPx*dist*1.7); if(k.w>1.5) s=max(s,uPx*dist*2.4);
  C=col*I*uDim; q=c;
  vec3 P=b.xyz+(uR*c.x+uU*c.y)*s*4.+normalize(uCam-b.xyz)*.18;
  if(k.w>1.5) C/=max(uDim,.01); C*=exp(-dist*.004);
  gl_Position=I<.004?vec4(2,2,2,1):uVP*vec4(P,1.);
}`;
  S.bulbF = `in vec2 q; in vec3 C; out vec4 o; void main(){ float r=length(q); if(r>1.) discard; float f=1.-r;
  float core=smoothstep(.27,.15,r); o=vec4(C*(core*2.6+f*f*f*.24)+vec3(1.,.95,.88)*core*dot(C,vec3(.30)),0.); }`;

  /* 彩球 */
  S.ornV = `layout(location=0) in vec3 p; layout(location=1) in vec4 b; layout(location=2) in vec3 k; uniform mat4 uVP; uniform float uTime;
out vec3 P,N; flat out vec3 K; void main(){ N=p; vec3 c=b.xyz; c.x+=sin(uTime*1.1+b.y*1.3+b.z)*.02; P=c+p*b.w; K=k; gl_Position=uVP*vec4(P,1.); }`;
  S.ornF = SCENE + `in vec3 P,N; flat in vec3 K; out vec4 o; uniform vec3 uOrn[3]; uniform vec3 uColA,uColB; uniform float uWave;
void main(){
  vec3 n=normalize(N),V=normalize(uCam-P),R=reflect(-V,n);
  float hy=(P.y-1.)/9.2; float on=smoothstep(uWave+.02,uWave-.08,1.-hy);
  vec3 env=R.y>0.?skyBase(R)*2.+aurora(R)*1.6:lightAt(vec3(P.x,1.,P.z),vec3(0,1,0),1.)*.55;
  // 反射里的小灯
  vec2 g=vec2(atan(R.x,R.z)*4.,R.y*5.); vec2 i=floor(g); vec2 h=h22(i+K.y*31.);
  env+=(h.x<.5?uColA:uColB)*on*smoothstep(.20,.05,length(fract(g)-.25-h*.5))*2.6;
  float F=.32+.68*pow(1.-max(dot(n,V),0.),4.);
  vec3 alb=uOrn[int(K.x+.5)];
  vec3 c=alb*(lightAt(P,n,1.)*.55+uColA*on*.16)+env*mix(alb,vec3(1),F*.5)*F;
  c+=vec3(1.,.97,.9)*pow(max(dot(R,uMoon),0.),180.)*2.2;
  o=vec4(fog(c,P),1.);
}`;

  /* ---------- 雪花群：无状态粒子，位置 = f(种子, 时间)，绕着相机循环 ---------- */
  S.snowV = SCENE + `
layout(location=0) in vec2 c; layout(location=1) in vec4 s; layout(location=2) in vec4 k;
uniform mat4 uVP; uniform vec3 uR,uU,uF,uOff; uniform vec4 uSplit; uniform float uFocus,uCoc,uSnowT,uGlow;
out vec2 q; out vec4 K; out float vB; out vec3 L; out vec2 lp; flat out float A;
uniform vec3 uBox; uniform vec4 uNear; // uNear: 前移距离, 尺寸倍数, 淡入, -
#define BOX uBox
void main(){
  vec3 o=uOff; float sp=.65+.7*s.w; 
  vec3 p=s.xyz*BOX+vec3(o.x*sp,-uSnowT*.75*sp+o.y,o.z*sp);
  p.x+=sin(uSnowT*.55*sp+s.w*40.)*.5; p.z+=cos(uSnowT*.47*sp+s.x*40.)*.5;
  p=(fract((p-uCam-uF*uNear.x)/BOX+.5)-.5)*BOX+uCam+uF*uNear.x;
  float z=dot(p-uCam,uF); float vis=step(uSplit.x,z)*step(z,uSplit.y)*step(.06,p.y);
  float r=mix(.026,.060,k.x*k.x)*uNear.y;
  float coc=min(abs(1./z-1./uFocus)*uCoc,.35*r*30.)*z;   // 换算成该深度处的世界尺寸
  float px=uSplit.z*z; float R=max(r,px*.75)+coc;
  vB=clamp(coc/r,0.,40.);
  A=min(1.,r/(px*.75))*(r*r)/((r+coc*.75)*(r+coc*.75));
  // 每片雪自己翻滚
  float an=uSnowT*(.5+k.y)+k.z*40., tl=.95*sin(uSnowT*(.35+k.w*.5)+k.w*20.);
  float ca=cos(an),sa=sin(an); vec2 e=mat2(ca,sa,-sa,ca)*c;
  float ct=mix(cos(tl),1.,clamp(vB*.6,0.,1.)), st=sin(tl);
  vec3 P=p+(uR*e.x*ct+uU*e.y+uF*e.x*st*.5)*R;
  q=c; lp=c*(R/r); K=k;
  vec3 N=normalize(uF*-ct+uR*st);
  L=lightAt(p,vec3(0.,.55,0.)+N*.45,1.)*.9+vec3(.030,.042,.066);
  float spark=pow(max(0.,sin(an*1.7+k.x*30.)*cos(tl*2.+k.y*9.)),24.);
  L+=(L+.12)*spark*7.*(1.-clamp(vB*.25,0.,.8))+uGlow*vec3(.02,.03,.04);
  A*=smoothstep(uSplit.x,uSplit.x+.35,z)*smoothstep(27.,18.,z)*uNear.z;
  gl_Position=vis<.5?vec4(2,2,2,1):uVP*vec4(P,1.);
}`;
  S.snowF = `in vec2 q; in vec4 K; in float vB; in vec3 L; in vec2 lp; flat in float A; out vec4 o; uniform sampler2D uAtlas;
void main(){
  float r=length(q); if(r>1.) discard;
  float soft=clamp(vB*1.6,0.,1.); float disc=smoothstep(1.,mix(.35,.62,clamp(vB*.25,0.,1.)),r)*.80;
  float a=0.; vec3 c=L*1.4;
  if(soft<1.){
    vec2 u=lp*.5+.5; float id=floor(K.y*7.999); vec2 cell=vec2(mod(id,4.),floor(id/4.));
    if(u.x>.004&&u.x<.996&&u.y>.004&&u.y<.996){
      vec2 t=(cell+u)/vec2(4.,2.); vec4 x=texture(uAtlas,t,vB*2.5); vec2 g=(x.xy-.5)*2.; 
      a=x.z*(.42+.75*clamp(length(g)*1.2,0.,1.)); float lit=.75+1.3*max(0.,dot(g,vec2(-.55,.85)))+.7*length(g);
      c=L*lit*1.35;
    }
  }
  a=mix(a,disc,soft); c=mix(c,L*1.4,soft);
  o=vec4(c*a*A,a*A*.55);
}`;

  /* ---------- 字：雪粒聚成祝福，再散成雪 ---------- */
  S.textV = `layout(location=0) in vec2 c; layout(location=1) in vec4 a; layout(location=2) in vec4 h;
uniform mat4 uVP; uniform vec3 uR,uU,uTO,uTX,uTY,uTintA,uTintB; uniform vec3 uForm; uniform float uTime,uPx; uniform vec3 uCam; out vec2 q; out vec3 C;
vec3 swirl(vec3 p,float t){ return vec3(sin(p.y*.7+t*.6)+sin(p.z*.5-t*.4),cos(p.x*.6-t*.5)*.7,sin(p.x*.5+t*.45)+cos(p.y*.6+t*.3)); }
void main(){
  vec3 T=uTO+uTX*a.x+uTY*a.y;
  float dl=h.x*.42+a.z*.30; float e=clamp((uForm.x-dl)/.28,0.,1.); e=e*e*(3.-2.*e);
  vec3 S=vec3((h.y-.5)*26.,mix(1.,19.,h.z),mix(-9.,9.,h.w)-1.);
  float an=(1.-e)*2.6; vec2 rel=S.xz-T.xz; S.xz=T.xz+mat2(cos(an),sin(an),-sin(an),cos(an))*rel;
  vec3 p=mix(S,T,e)+swirl(S*.6,uTime)*1.5*e*(1.-e)*2.+swirl(T*2.+h.xyz*6.,uTime)*.016;
  float x=clamp((uForm.y-h.w*.45)/.55,0.,1.); 
  p+=vec3(sin(h.y*40.+uTime)*1.4*x,-x*x*7.-x*1.2,cos(h.z*30.+uTime*.8)*1.4*x);
  float tw=.6+.55*pow(.5+.5*sin(uTime*(1.6+h.y*3.)+h.x*50.),3.);
  float al=smoothstep(0.,.12,e)*(1.-x)*uForm.z;
  C=mix(uTintA,uTintB,smoothstep(.55,1.,h.z))*tw*al*(1.+1.6*e*(1.-e)*4.*.35);
  q=c; float d=length(uCam-p); float s=max(.030+.030*h.w,uPx*d*1.05);
  gl_Position=al<.004?vec4(2,2,2,1):uVP*vec4(p+(uR*c.x+uU*c.y)*s*2.3,1.);
}`;
  S.textF = `in vec2 q; in vec3 C; out vec4 o; void main(){ float r=length(q); if(r>1.)discard; float f=1.-r; o=vec4(C*(smoothstep(.45,.2,r)*1.25+f*f*.24),0.); }`;

  /* ---------- 烟花：位置解析求出，不存状态 ---------- */
  S.fireV = `uniform mat4 uVP; uniform vec4 uFw[8]; uniform vec4 uFc[8]; uniform vec3 uCam; uniform float uPx,uH; out vec3 C;
vec3 h31(float p){ vec3 q=fract(vec3(p)*vec3(.1031,.1030,.0973)); q+=dot(q,q.yzx+33.33); return fract((q.xxy+q.yzz)*q.zyx); }
void main(){
  int G=9, N=190; int id=gl_VertexID; int g=id%G; int n=(id/G)%N; int s=id/(G*N);
  vec4 f=uFw[s]; float t=f.w; float gt=t-float(g)*(.012+.012*min(t,1.5)); vec3 h=h31(float(n)+float(s)*331.+uFc[s].w*7.);
  gl_Position=vec4(2,2,2,1); gl_PointSize=1.; C=vec3(0);
  if(t<0.||t>4.2) return;
  float rise=.95; vec3 p; float a;
  if(gt<rise){
    if(n>5||gt<0.) return; float k=gt/rise; k=1.-(1.-k)*(1.-k); p=mix(vec3(f.x*.72,.6,f.z),f.xyz,k)+(h-.5)*.10; a=.55*(1.-float(g)/float(G));
    C=vec3(1.,.75,.42)*a;
  } else {
    float b=gt-rise; float z=h.x*2.-1.,ph=h.y*6.2831853; float rr=sqrt(1.-z*z); vec3 d=vec3(rr*cos(ph),z,rr*sin(ph));
    if(uFc[s].w>.5){ // 六出烟花：炸成一片雪
      float arm=floor(h.x*6.); float aa=arm*1.0471976+.5235988; float u=.12+.88*fract(h.y*7.1); vec2 q=vec2(cos(aa),sin(aa))*u; float sd=h.z<.5?-1.:1.;
      if(n%3!=0){ float o=.42; u=floor(fract(h.y*7.1)*4.+1.)/4.6; q=vec2(cos(aa),sin(aa))*u+vec2(cos(aa+sd*1.047),sin(aa+sd*1.047))*o*fract(h.z*13.)*(1.-u*.62); }
      d=vec3(q,(h.z-.5)*.08)*1.25;
    } else d*=.72+.36*h.z;
    float v=(1.-exp(-b*2.3))/2.3; p=f.xyz+d*v*11.+vec3(0.,-b*b*.75,0.);
    a=exp(-b*1.35)*(1.-float(g)/float(G)); a*=b>1.1?.45+.9*step(.5,fract(h.z*31.+uH*9.)):1.;
    C=mix(vec3(1.,.95,.85)*5.,(uFc[s].rgb+.03)*4.2,smoothstep(0.,.30,b))*a*smoothstep(3.2,1.8,b);
  }
  if(p.y<0.) return;
  gl_Position=uVP*vec4(p,1.); float dd=length(p-uCam); gl_PointSize=clamp(.125*(1.-.07*float(g))/(uPx*dd),1.8,12.);
}`;
  S.fireF = `in vec3 C; out vec4 o; void main(){ float r=length(gl_PointCoord-.5)*2.; o=vec4(C*smoothstep(1.,.2,r),0.); }`;

  /* 炊烟 */
  S.smokeV = SCENE + `layout(location=0) in vec2 c; layout(location=1) in vec4 b; uniform mat4 uVP; uniform vec3 uR,uU; out vec2 q; out vec4 C;
void main(){ float l=fract(uTime*.055+b.w); float s=.16+l*1.25; vec3 p=b.xyz+vec3(l*l*2.6+sin(l*7.+b.w*20.)*.2,l*4.6,l*.7);
  q=c; float a=smoothstep(0.,.1,l)*(1.-l)*(1.-l)*.30; C=vec4((vec3(.11,.15,.23)+vec3(.30,.14,.04)*exp(-l*7.)+uAurCol*.08+uFlash)*a,a);
  gl_Position=uVP*vec4(p+(uR*c.x+uU*c.y)*s,1.); }`;
  S.smokeF = `in vec2 q; in vec4 C; out vec4 o; void main(){ float r=length(q); o=C*smoothstep(1.,.0,r); }`;

  /* ================= 主角：冰晶 =================
   * 贴图给出每一点的附着时刻与厚度。片元里对这块高度场做光线行进，
   * 折射进冰、穿过厚度、从背面折射出来（红绿蓝分开算，得到色散），再去取背后的光。 */
  S.iceV = `layout(location=0) in vec2 a; uniform mat4 uVP; uniform mat3 uRot; uniform vec3 uPos,uR,uU; uniform float uRad; out vec3 W;
void main(){ W=uPos+(uR*a.x+uU*a.y)*uRad*1.22; gl_Position=uVP*vec4(W,1.); gl_Position.z=0.; }`;
  S.iceF = NOISE + `
in vec3 W; out vec4 o;
uniform sampler2D uIce,uBack; uniform mat3 uRot; uniform vec3 uPos,uCam,uMoon,uColA,uColB,uR,uU; uniform vec2 uRes; uniform float uRad,uGrow,uTime,uEmit,uKey,uLod;
const float TH=.030, MG=1.08;
vec4 tex(vec2 p){ return texture(uIce,p/MG*.5+.5,uLod); }
/* 半厚度。没长出来的地方是 0 */
float field(vec2 p){
  if(max(abs(p.x),abs(p.y))>1.07) return 0.;
  vec4 t=tex(p);
  float m=smoothstep(.40,.62,t.z)*smoothstep(-.004,.020,uGrow-t.x);
  float ring=.5+.5*cos(t.x*132.); float rib=.055*ring*ring*ring;       // 年轮：每一圈是当时的边界
  return m*TH*(.34+.50*min(t.y,2.6)+rib);
}
vec3 nrm(vec2 p,float s){ float e=.0034; float a=field(p+vec2(e,0))-field(p-vec2(e,0)),b=field(p+vec2(0,e))-field(p-vec2(0,e)); return normalize(vec3(-a,-b,2.*e/1.55)*vec3(1,1,s)); }
/* 环绕晶体的几盏有色灯（显微摄影里的侧光），d 为晶体坐标以外的世界方向 */
vec3 studio(vec3 d){
  vec3 c=vec3(0);
  vec3 L0=normalize(uU*.95+uR*.45-uKey*0.*uU), L1=normalize(-uU*.55-uR*.95), L2=normalize(uR*1.-uU*.35), L3=normalize(-uR*.8+uU*.75);
  c+=vec3(.66,.86,1.)*pow(max(dot(d,L0),0.),7.)*4.2;
  c+=uColA*pow(max(dot(d,L1),0.),8.)*4.0;
  c+=uColB*pow(max(dot(d,L2),0.),9.)*2.8;
  c+=vec3(.20,.38,1.)*pow(max(dot(d,L3),0.),6.)*2.6;
  return c;
}
vec3 behind(vec3 d,vec2 s,vec3 f){ vec2 k=vec2(dot(d-f,uR),dot(d-f,uU)); return texture(uBack,clamp(s+k*vec2(uRes.y/uRes.x,1.)*.55,0.,1.)).rgb*1.25+studio(d)*uKey; }
void main(){
  vec3 rw=normalize(W-uCam); vec3 ro=(uCam-uPos)*uRot/uRad, rd=rw*uRot;   // 右乘 = 转置：转到晶体坐标
  vec2 s=gl_FragCoord.xy/uRes;
  float HM=TH*1.75; float iz=1./(abs(rd.z)<1e-4?1e-4:rd.z);
  float t0=(-HM-ro.z)*iz,t1=(HM-ro.z)*iz; if(t0>t1){float q=t0;t0=t1;t1=q;}
  vec3 A=ro+rd*t0,B=ro+rd*t1; float hit=-1.,pv=0.; const int N=26; float jit=h21(gl_FragCoord.xy)*.6;
  for(int i=0;i<=N;i++){ float k=(float(i)+(i==0?0.:jit))/float(N+1); vec3 p=mix(A,B,k); if(abs(p.z)<field(p.xy)){ hit=k; break; } pv=k; }
  float glow=0.;
  if(hit<0.){ o=vec4(0); return; }
  float lo=pv,hi=hit; for(int i=0;i<5;i++){ float m=(lo+hi)*.5; vec3 p=mix(A,B,m); if(abs(p.z)<field(p.xy)) hi=m; else lo=m; }
  vec3 p=mix(A,B,hi); float sd=p.z>=0.?1.:-1.; if(hi<.001) sd=sign(-rd.z);
  vec3 n=nrm(p.xy,sd); n.z=abs(n.z)*sd; if(dot(n,rd)>0.) n=normalize(n-rd*dot(n,rd)*1.02);
  vec4 T=tex(p.xy); float h=field(p.xy);
  float ct=max(-dot(n,rd),0.); float F=.02+.98*pow(1.-ct,5.);
  vec3 ri=refract(rd,n,1./1.31); float path=min(2.*h/max(abs(ri.z),.25),.35);
  vec3 q=p+ri*path; vec3 nb=nrm(q.xy,-sd); nb.z=abs(nb.z)*-sd;
  vec3 c=vec3(0);
  for(int i=0;i<3;i++){
    float eta=i==0?1.285:i==1?1.315:1.355; vec3 r=refract(ri,-nb,eta); float g=1.; if(dot(r,r)<.01){ r=reflect(ri,-nb); g=.85; }
    vec3 b=behind(uRot*r,s,rw); c[i]=b[i]*g;
  }
  c*=mix(vec3(1),vec3(.80,.93,1.),clamp(path*9.,0.,1.));               // 冰的淡蓝
  vec3 rr=uRot*reflect(rd,n); vec3 sky=studio(rr)*uKey*1.3+vec3(.03,.05,.09);
  // 表面薄膜的一点虹彩
  float ph=ct*5.+T.y*3.+T.x*9.; vec3 film=.5+.5*cos(ph+vec3(0.,2.1,4.2));
  c=mix(c,sky,F)+sky*film*.055;
  vec3 H=normalize(normalize(uMoon+uU*.6)-rw); c+=vec3(1.,.98,.95)*pow(max(dot(uRot*n,H),0.),180.)*2.4;
  c+=vec3(.012,.022,.040)*uKey*(.35+.65*smoothstep(.3,2.,T.y));          // 体内散射
  // 生长前沿：水汽刚凝上去的那一圈在发亮
  float fr=(uGrow-T.x); float fz=exp(-max(fr,0.)*46.)*step(uGrow,.999); float tk=h21(floor(p.xy*170.)+floor(uTime*14.));
  c+=mix(vec3(.55,.80,1.),uColA,.35)*fz*(.55+2.6*step(.86,tk));
  c+=(vec3(.50,.74,1.)*(.16+.42*T.y)+.6*c)*uEmit;
  // 表面细小的闪
  float gl=h21(floor(p.xy*90.)); float tw=pow(.5+.5*sin(uTime*(1.+gl*3.)+gl*80.),30.); c+=vec3(1.)*tw*step(.972,gl)*1.6*uKey;
  o=vec4(c,smoothstep(.0,.35,h/TH));
}`;

  /* 大气里的水汽：生长时朝晶体聚过来的微粒 */
  S.vaporV = `layout(location=0) in vec2 c; layout(location=1) in vec4 s; uniform mat4 uVP; uniform vec3 uPos,uR,uU,uF,uCol; uniform float uRad,uTime,uAmt,uTip; out vec2 q; out vec3 C;
void main(){ float l=fract(uTime*(.10+.09*s.z)+s.w); float an=s.x*6.2831853+l*1.4*(s.y-.3); float r=mix(1.9,uTip*.9,pow(l,.75)); float z=(s.y-.5)*1.3*(1.-l);
 vec3 p=uPos+(uR*cos(an)*r+uU*sin(an)*r+uF*z)*uRad; q=c; float a=smoothstep(0.,.25,l)*smoothstep(1.,.86,l)*uAmt; C=uCol*a*(.06+.55*s.z*s.z);
 gl_Position=a<.003?vec4(2,2,2,1):uVP*vec4(p+(uR*c.x+uU*c.y)*uRad*(.003+.008*s.z*s.z),1.); gl_Position.z=0.; }`;
  S.vaporF = `in vec2 q; in vec3 C; out vec4 o; void main(){ float r=length(q); o=vec4(C*smoothstep(1.,.0,r),0.); }`;

  /* ---------- 后期 ---------- */
  S.copyF = `uniform sampler2D uT; void main(){ o=texture(uT,uv); }`;
  S.preF = `uniform sampler2D uT; uniform vec2 uPxl; void main(){ vec3 s=vec3(0); float w=0.; for(int y=-1;y<=1;y+=2)for(int x=-1;x<=1;x+=2){ vec3 c=min(texture(uT,uv+vec2(x,y)*uPxl).rgb,vec3(40.)); s+=c; } o=vec4(s*.25,1.); }`;
  /* 六边形光圈的散景 */
  S.bokehF = NOISE + `uniform sampler2D uT; uniform vec2 uR; void main(){ vec3 s=vec3(0); float w=0.; float j=h21(gl_FragCoord.xy)*.35;
  for(int i=0;i<72;i++){ float k=(float(i)+.5)/72.; float a=float(i)*2.39996323+j; float r=sqrt(k); float m=mod(a+.3,1.0471976)-.5235988; r*=.8660254/cos(m)*1.06;
    vec3 c=texture(uT,uv+vec2(cos(a),sin(a))*r*uR).rgb; float g=1.+.55*k; s+=c*g; w+=g; } o=vec4(s/w,1.); }`;
  S.tentF = `uniform sampler2D uT; uniform vec2 uPxl; void main(){ vec3 s=texture(uT,uv).rgb*4.; s+=(texture(uT,uv+uPxl*vec2(1,0)).rgb+texture(uT,uv-uPxl*vec2(1,0)).rgb+texture(uT,uv+uPxl*vec2(0,1)).rgb+texture(uT,uv-uPxl*vec2(0,1)).rgb)*2.;
  s+=texture(uT,uv+uPxl).rgb+texture(uT,uv-uPxl).rgb+texture(uT,uv+uPxl*vec2(1,-1)).rgb+texture(uT,uv+uPxl*vec2(-1,1)).rgb; o=vec4(s/16.,1.); }`;
  S.mixF = `uniform sampler2D uT,uB; uniform float uK,uDk; void main(){ vec3 a=texture(uT,uv).rgb; o=vec4((uK<=0.?a:mix(a,texture(uB,uv).rgb,uK))*uDk,1.); }`;
  S.downF = `uniform sampler2D uT; uniform vec2 uPxl; uniform float uFirst; 
vec3 t(vec2 d){ vec3 c=texture(uT,uv+d*uPxl).rgb; return min(c,vec3(30.)); }
float k(vec3 c){ return 1./(1.+max(c.r,max(c.g,c.b))); }
void main(){ vec3 a=t(vec2(-1,-1)),b=t(vec2(1,-1)),c=t(vec2(-1,1)),d=t(vec2(1,1)),e=t(vec2(0)),f=t(vec2(-2,0)),g=t(vec2(2,0)),h=t(vec2(0,-2)),i=t(vec2(0,2));
 if(uFirst>.5){ float ka=k(a),kb=k(b),kc=k(c),kd=k(d),ke=k(e); o=vec4((a*ka+b*kb+c*kc+d*kd+e*ke)/(ka+kb+kc+kd+ke),1.); }
 else o=vec4((a+b+c+d)*.15+e*.16+(f+g+h+i)*.06,1.); }`;
  S.finalF = NOISE + `uniform sampler2D uT,uB; uniform float uTime,uBloom,uFade,uExp,uVig; uniform vec2 uRes;
vec3 aces(vec3 x){ x*=.72; return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.); }
void main(){ vec2 d=uv-.5; float r=dot(d,d); vec2 ca=d*r*.0065;
 vec3 c=vec3(texture(uT,uv+ca).r,texture(uT,uv).g,texture(uT,uv-ca).b);
 c=mix(c,texture(uB,uv).rgb,uBloom);
 c*=uExp*(1.-uVig*smoothstep(.10,.62,r));
 c=aces(c*1.9); c=pow(c,vec3(1./2.2)); c=mix(c,c*c*(3.-2.*c),.48);
 c+=(h21(gl_FragCoord.xy+fract(uTime*7.)*91.)-.5)*.018; o=vec4(c*uFade,1.); }`;

  window.SHADERS = S;
})();
