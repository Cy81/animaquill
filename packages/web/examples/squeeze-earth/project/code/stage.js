// 舞台：一张 WebGL 画布。先把地球（或黑洞）画进一张中间画，再叠月亮、太阳、火光，最后统一加光晕、方向模糊、暗角。
// 全是参数的函数，没有时钟，没有上一帧。坐标都是 1920×1080 的画面像素，y 向下。
import { load } from "./earth/earth.js";

const W = 1920,
  H = 1080;
/** 贴图。 */
const PICTURES = {
  land: aq.asset("land"),
  water: aq.asset("water"),
  clouds: aq.asset("clouds"),
  lights: aq.asset("lights"),
  galaxy: aq.asset("galaxy"),
};
const VERT = `#version 300 es
void main(){ gl_Position = vec4(vec2((gl_VertexID<<1)&2, gl_VertexID&2)*2.-1., 0., 1.); }`;
const LIB = /* glsl */ `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
#define P vec2(gl_FragCoord.x, 1080.-gl_FragCoord.y)
const float PI=3.14159265;
uvec3 mixh(uvec3 v){ v=v*1664525u+1013904223u; v.x+=v.y*v.z; v.y+=v.z*v.x; v.z+=v.x*v.y; v^=v>>16u; v.x+=v.y*v.z; v.y+=v.z*v.x; v.z+=v.x*v.y; return v; }
vec3 hash3(ivec3 p){ return vec3(mixh(uvec3(p+9999))>>8u)/16777216.; }
float vn(vec3 p){ vec3 i=floor(p), f=p-i; f=f*f*(3.-2.*f); ivec3 q=ivec3(i); 
  #define R(a,b,c) hash3(q+ivec3(a,b,c)).x
  return mix(mix(mix(R(0,0,0),R(1,0,0),f.x),mix(R(0,1,0),R(1,1,0),f.x),f.y),mix(mix(R(0,0,1),R(1,0,1),f.x),mix(R(0,1,1),R(1,1,1),f.x),f.y),f.z); }
float fbm(vec3 p){ return vn(p)*.5+vn(p*2.03+3.1)*.25+vn(p*4.1+7.7)*.125+vn(p*8.3+1.3)*.0625+.03; }
`;
// ── 月面：烤一次存成贴图。看得见的那半边，月海照真的位置放 ──
const MOON_BAKE =
  LIB +
  /* glsl */ `
out vec4 o; const float D=PI/180.;
vec3 at(float lon, float lat){ lon*=D; lat*=D; return vec3(sin(lon)*cos(lat), sin(lat), cos(lon)*cos(lat)); }
float mare(vec3 p){ vec3 q=normalize(p+.13*(vec3(fbm(p*3.1),fbm(p*3.1+5.),fbm(p*3.1+9.))-.5)+.05*(vec3(fbm(p*11.),fbm(p*11.+5.),fbm(p*11.+9.))-.5)); float s=0.;
  #define M(lo,la,r,k) { float x=acos(clamp(dot(q,at(lo,la)),-1.,1.))/(r*D); s+=k*exp(-x*x*.75); }
  M(-17.,34.,17.,1.)M(18.,27.,11.,1.)M(31.,8.,13.,.95)M(59.,17.,7.5,1.)M(51.,-5.,11.,.8)M(35.,-15.,7.,.8)M(-15.,-20.,11.,.8)M(-39.,-24.,8.,.95)M(-50.,20.,19.,.85)M(-47.,2.,13.,.75)M(-23.,-8.,9.,.65)M(3.,13.,5.,.7)M(-31.,8.,9.,.7)M(-20.,57.,7.,.6)M(5.,57.,7.,.6)M(28.,55.,7.,.55)
  s+=(fbm(p*6.)-.5)*.75+(fbm(p*24.)-.5)*.34; return smoothstep(.62,.88,s)*(.72+.56*fbm(p*8.+3.)); }
float layer(vec3 p, float f, float want, float seed){ vec3 q=p*f+.16*(vec3(vn(p*f*2.7),vn(p*f*2.7+3.),vn(p*f*2.7+8.))-.5); ivec3 b=ivec3(floor(q-.5)); float h=0.;
  for(int i=0;i<8;i++){ ivec3 c=b+ivec3(i&1,(i>>1)&1,(i>>2)&1); vec3 a=hash3(c+int(seed)*131), e=hash3(c.zxy+int(seed)*57+500); if(e.x>want) continue;
    float R=.07+.37*pow(e.y,3.4); vec3 ce=vec3(c)+.28+.44*a; float x=length(q-ce)/R; if(x>1.9) continue;
    float bowl=x<1.?(max(x*x,.12)-1.)*.80:0.; h+=(bowl+.34*exp(-pow((x-1.02)/.17,2.))+.10*max(0.,1.9-x)*step(1.,x))*R/f*mix(1.,.45,e.z); }
  return h; }
float big(vec3 p, float lon, float lat, float r, float peak){ float x=acos(clamp(dot(p,at(lon,lat)),-1.,1.))/(r*D); if(x>2.2) return 0.; return ((x<1.?(max(x*x,.5)-1.)*.9:0.)+.30*exp(-pow((x-1.02)/.14,2.))+.12*max(0.,2.2-x)*step(1.,x)*.5+peak*exp(-x*x*50.))*r*D*.30; }
float height(vec3 p, float m){ float k=1.-.72*m; float h=layer(p,5.,.16*k,1.)*.6+layer(p,9.,.38*k,2.)*.75+layer(p,18.,.60*k,3.)*.9+layer(p,37.,.75*k,4.)+layer(p,75.,.75,5.)+layer(p,150.,.7,6.)*.9;
  h+=(fbm(p*9.)-.5)*.030*k+(fbm(p*26.)-.5)*.013*k+(fbm(p*80.)-.5)*.0042*k+(vn(p*160.)-.5)*.0007;
  h+=big(p,-11.,-43.,3.2,.5)+big(p,-20.,10.,3.6,.5)+big(p,-38.,8.,1.6,0.)+big(p,-9.,51.,3.4,0.)+big(p,-14.,-58.,7.,0.)+big(p,26.,-11.,3.2,.3)+big(p,60.,-9.,4.,.4)+big(p,-2.,-9.,4.6,.3)+big(p,-2.,-13.,3.,.3)+big(p,14.,-41.,4.,0.)+big(p,46.,47.,3.,0.);
  return h-.006*m; }
float rays(vec3 p, float lon, float lat, float reach, float n, float s){ vec3 c=at(lon,lat), t=normalize(cross(vec3(0,1,0),c)), b=cross(c,t); float d=acos(clamp(dot(p,c),-1.,1.)), a=atan(dot(p,b),dot(p,t)); float r=pow(vn(vec3(cos(a)*n,sin(a)*n,s)),3.)*2.2*(.6+.8*vn(p*22.)); return clamp(r,0.,1.3)*exp(-d/(reach*D))*smoothstep(1.5*D,3.*D,d)+.8*smoothstep(4.2*D*reach/20.,1.*D,d); }
void main(){ vec2 u=gl_FragCoord.xy/2048.; float lon=(u.x*200.-100.)*D, lat=(u.y*180.-90.)*D; vec3 p=vec3(sin(lon)*cos(lat),sin(lat),cos(lon)*cos(lat)), e=vec3(cos(lon),0,-sin(lon)), n=cross(p,e); float m=mare(p), E=.0011;
  float h=height(p,m); vec2 s=vec2(height(normalize(p+e*E),m)-h, height(normalize(p+n*E),m)-h)/E;
  float a=mix(.64,.36,m)*(.74+.52*fbm(p*5.))*(.88+.24*fbm(p*34.)); a+=.24*rays(p,-11.,-43.,24.,5.,2.)+.17*rays(p,-20.,10.,9.,4.,5.)+.14*rays(p,-38.,8.,6.,4.,8.)+.2*smoothstep(1.6*D,.4*D,acos(dot(p,at(-47.,24.))));
  o=vec4(clamp(s*.5+.5,0.,1.),clamp(a,0.,1.),1.); }`;
const MOON =
  LIB +
  /* glsl */ `
uniform sampler2D uMap; uniform vec3 uM, uSun; uniform float uTurn, uGain, uShine, uShow; out vec4 o;
void main(){ vec2 e=(P-uM.xy)*vec2(1,-1)/uM.z; float d=length(e), cover=clamp((1.-d)*uM.z+.5,0.,1.); if(cover<=0.){ o=vec4(0); return; } e*=min(1.,.9985/max(d,1e-4)); vec3 n=vec3(e,sqrt(max(0.,1.-dot(e,e))));
  float c=cos(uTurn), s=sin(uTurn); vec3 b=vec3(n.x*c-n.z*s,n.y,n.x*s+n.z*c); float lon=atan(b.x,b.z), lat=asin(clamp(b.y,-1.,1.)); vec2 uv=vec2(degrees(lon)/200.+.5,degrees(lat)/180.+.5);
  vec2 dx=dFdx(e), dy=dFdy(e); vec4 t=textureGrad(uMap,uv,vec2(length(dx)/3.49,0),vec2(0,length(dy)/3.14)); vec3 be=normalize(vec3(b.z,0,-b.x)), bn=cross(b,be); vec2 sl=(t.xy-.5)*2.*1.35; vec3 N=normalize(b-be*sl.x-bn*sl.y);
  vec3 S=normalize(vec3(uSun.x*c-uSun.z*s,uSun.y,uSun.x*s+uSun.z*c)); float m0=max(0.,dot(N,S))*smoothstep(-.03,.10,dot(b,S)), mu=max(.05,n.z); float ls=m0/(m0+mu*.75+.12)*1.72; vec3 col=mix(vec3(.93,.95,1.),vec3(1.,.965,.91),t.z*1.3)*t.z*ls;
  col=pow(max(col,0.),vec3(.92))*uGain+vec3(.10,.15,.24)*t.z*uShine; cover*=uShow; o=vec4(col*cover,cover); }`;
const SUN =
  LIB +
  /* glsl */ `
uniform vec3 uS; uniform float uT, uGain, uHot; out vec4 o; const float D=PI/180.;
vec3 at(float lon, float lat){ lon*=D; lat*=D; return vec3(sin(lon)*cos(lat), sin(lat), cos(lon)*cos(lat)); }
float ridge(vec3 p){ float a=1.-abs(vn(p)*2.-1.), b=1.-abs(vn(p*2.1+4.)*2.-1.), c=1.-abs(vn(p*4.3+9.)*2.-1.); return a*a*.5+b*b*.3+c*c*.2; }
vec3 heat(float I){ vec3 c=mix(vec3(.10,.008,.0),vec3(.62,.10,.008),smoothstep(.0,.28,I)); c=mix(c,vec3(.96,.36,.045),smoothstep(.22,.55,I)); c=mix(c,vec3(1.,.72,.26),smoothstep(.50,.92,I)); return mix(c,vec3(1.,.96,.82),smoothstep(.88,1.5,I)); }
void main(){ vec2 e=(P-uS.xy)*vec2(1,-1)/uS.z; float d=length(e), an=atan(e.y,e.x), x=max(0.,d-1.), px=1./uS.z; vec3 col=vec3(0);
  float cover=clamp((1.-d)*uS.z+.5,0.,1.); vec3 ring=vec3(cos(an),sin(an),0.);
  // 日冕：细长的射线；边上一层针状的色球；几处拱起来的日珥
  if(cover<1.){ float ray=vn(ring*7.+uT*.05)*.6+vn(ring*23.+2.)*.4, lon=pow(ray,2.2)*2.; col+=vec3(1.,.40,.10)*(.55*exp(-x*9.)*(.35+lon)+.16*exp(-x*2.6)*lon)+vec3(1.,.58,.20)*exp(-x*60.)*.75;
    float sp=vn(ring*170.+uT*.6); col+=vec3(1.,.42,.10)*smoothstep(.012+.016*sp,.0,x)*.7;
    for(int i=0;i<4;i++){ float c=i==0?2.25:i==1?.62:i==2?-2.5:-.75, w=i==0?.10:i==1?.075:i==2?.06:.085; float u=(mod(an-c+PI,2.*PI)-PI)/w, H=w*(i==0?.85:.6); vec2 q=vec2(u,x/H); q+=.34*(vec2(vn(vec3(q*2.6,uT*.4+float(i))),vn(vec3(q*2.6+7.,uT*.4)))-.5); float l=abs(length(q)-1.); float strand=.35+.65*ridge(vec3(q*4.,uT*.3+float(i)*3.)); col+=vec3(1.,.36,.09)*(exp(-l*l*22.)*.75+exp(-l*4.)*.18)*strand*smoothstep(1.9,1.,length(q)); } }
  col*=uGain*(1.-cover);
  if(cover>0.){ e*=min(1.,.9992/max(d,1e-4)); float z=sqrt(max(0.,1.-dot(e,e))); vec3 n=vec3(e,z); float c=cos(uT*.06), s=sin(uT*.06); n=vec3(n.x*c-n.z*s,n.y,n.x*s+n.z*c);
    // 磁场把等离子体拉成一缕一缕：沿着流场扭过的脊线
    vec3 f1=vec3(fbm(n*3.),fbm(n*3.+5.),fbm(n*3.+9.))-.5, w=n+f1*.55; vec3 f2=vec3(vn(w*13.+uT*.10),vn(w*13.+5.),vn(w*13.-uT*.10))-.5; w+=f2*.075; float hair=ridge(w*17.), fine=ridge(w*46.+uT*.25), grain=vn(n*230./max(1.,.35/ (uS.z/900.))+uT*1.5);
    float act=0., spot=0.; 
    #define S(lo,la,r) { vec3 k=at(lo,la); float q=acos(clamp(dot(normalize(n+f1*.03+f2*.012),k),-1.,1.))/(r*D); act+=exp(-q*q*.09); spot=max(spot,smoothstep(1.25,.75,q)*.55+smoothstep(.62,.42,q)*.45); }
    S(-24.,17.,2.6)S(-17.5,15.5,1.7)S(21.,-14.,2.2)S(28.,-15.5,1.3)S(47.,20.,1.8)S(-48.,-19.,1.9)S(4.,24.,1.0)
    float broad=fbm(n*2.6+2.); float I=.40+.30*(broad-.45)+.17*(hair-.45)+.15*(fine-.42)+.10*(grain-.5); I+=min(act,1.4)*(.26+.42*pow(fine,1.5)+.22*(hair-.3)); 
    float fil=smoothstep(.80,.93,ridge(n*2.1+f1*1.2+3.))*smoothstep(.35,.6,vn(n*3.3+1.)); I-=.17*fil; I*=1.-.80*spot;
    I*=mix(.42,1.,pow(z,.62)); I+=.20*pow(1.-z,5.); col+=heat(I*uHot*1.12)*cover*uGain; }
  o=vec4(col,cover); }`;
const MARBLE =
  LIB +
  /* glsl */ `
uniform vec3 uB; uniform float uT, uGain; out vec4 o;
void main(){ vec2 e=(P-uB.xy)*vec2(1,-1)/uB.z; float d=length(e), cover=clamp((1.-d)*uB.z+.5,0.,1.); if(cover<=0.){ o=vec4(0); return; } e*=min(1.,.998/max(d,1e-4)); float z=sqrt(max(0.,1.-dot(e,e))); vec3 n=vec3(e,z), v=vec3(0,0,-1), r=refract(v,n,1./1.52);
  // 玻璃里拧着的三片彩带：沿折射进去的光走几步
  float c=cos(uT), s=sin(uT); vec3 col=vec3(0); float tr=1.; for(int i=0;i<22;i++){ vec3 p=n+r*(float(i)+.5)*.085; if(dot(p,p)>1.) break; p=vec3(p.x*c-p.z*s,p.y,p.x*s+p.z*c); p.xy=mat2(.88,.47,-.47,.88)*p.xy; float a=atan(p.z,p.x)+p.y*2.7, q=length(p.xz); float band=smoothstep(.55,.95,cos(a*3.))*smoothstep(.62*sqrt(max(0.,1.-p.y*p.y))+.02,.5*sqrt(max(0.,1.-p.y*p.y)),q)*smoothstep(.0,.12,q); vec3 k=mix(vec3(.05,.42,1.),vec3(1.,.50,.10),smoothstep(-.4,.4,sin(a+.6))); col+=tr*band*k*.42*(.65+.5*p.y); tr*=1.-band*.34; }
  col+=tr*(vec3(.03,.06,.08)+vec3(.20,.42,.50)*pow(1.-z,2.6)*.8+vec3(.55,.75,.85)*.30*smoothstep(-.1,-.95,e.y)*smoothstep(1.,.65,d));
  float F=.04+.96*pow(1.-z,5.); vec3 R=reflect(v,n); float box=smoothstep(.10,.0,abs(R.x+.50)-.11)*smoothstep(.10,.0,abs(R.y-.60)-.11); col+=vec3(1.,.97,.92)*box*(.9*step(0.,R.z+.9))+F*vec3(.5,.62,.72)*.7; float sp=pow(max(0.,dot(n,normalize(vec3(-.5,.55,.68)))),260.); col+=sp*1.2; o=vec4(min(col,1.)*uGain*cover,cover); }`;
/** 裂纹、火、碎光原来的颜色；tint 是在它上面再乘几成红、绿、蓝。 */
const PLAIN = [1, 1, 1];
const CRACK =
  LIB +
  /* glsl */ `
uniform vec3 uB, uTint; uniform float uGrow, uGain, uTurn, uT; out vec4 o;
void main(){ vec2 e=(P-uB.xy)*vec2(1,-1)/uB.z; float d=length(e); vec3 col=vec3(0); if(d<1.){ vec3 n=vec3(e,sqrt(1.-d*d)); float c=cos(uTurn), s=sin(uTurn); vec3 b=vec3(n.x*c-n.z*s,n.y,n.x*s+n.z*c);
    vec3 q=b*3.4+.55*vec3(vn(b*7.),vn(b*7.+5.),vn(b*7.+11.)); ivec3 k=ivec3(floor(q)); float a=9., a2=9.; vec3 id=vec3(0), pa=vec3(0), pb=vec3(0); for(int i=0;i<27;i++){ ivec3 g=k+ivec3(i%3-1,(i/3)%3-1,i/9-1); vec3 h=hash3(g), r=vec3(g)+.15+.7*h; float x=dot(q-r,q-r); if(x<a){ a2=a; pb=pa; a=x; pa=r; id=h; } else if(x<a2){ a2=x; pb=r; } }
    float edge=dot(q-.5*(pa+pb),normalize(pa-pb+1e-5)), when=vn(b*2.1+3.)*.75+id.x*.25; float g=smoothstep(when-.05,when+.16,uGrow*1.2); float w=mix(.004,.030,g*uGrow); float line=exp(-abs(edge)/w)*g, haze=exp(-abs(edge)/.13)*g*.30*uGrow; 
    float pulse=.75+.25*sin(uT*50.+id.y*40.); col=(vec3(1.,.93,.78)*line*1.5*pulse+vec3(1.,.42,.10)*haze)*uGain; col*=smoothstep(1.,.93,d); }
  float x=max(0.,d-1.); col+=vec3(1.,.52,.18)*uGrow*uGrow*uGain*.35*exp(-x*7.)*step(1.,d); o=vec4(col*uTint,0); }`;
const FIRE =
  LIB +
  /* glsl */ `
uniform vec3 uB, uTint; uniform float uTau, uGain, uShock; out vec4 o;
void main(){ vec2 e=P-uB.xy; float d=length(e), a=atan(e.y,e.x), r0=uB.z; float grow=1.-exp(-uTau*7.); 
  vec3 dir=vec3(cos(a),sin(a),0); float n=fbm(dir*3.+vec3(0,0,d/r0*.9-uTau*5.)), n2=fbm(dir*9.+vec3(4.,1.,d/r0*1.6-uTau*9.)), n3=vn(vec3(cos(a)*46.,sin(a)*46.,3.));
  float R=r0*(.55+1.15*grow)*(.62+.75*n), core=exp(-pow(d/R,2.2)), heat=exp(-uTau*3.4);
  vec3 col=vec3(1.,.95,.84)*core*(1.35*heat+.10)+vec3(1.,.50,.13)*exp(-pow(d/(R*1.7),1.6))*(.95*heat+.16)*(.25+1.5*n2);
  float rays=pow(n3,5.)*2.6*exp(-d/(r0*(1.6+3.2*grow)))*heat; col+=vec3(1.,.72,.38)*rays;
  float S=r0*.7+1280.*(1.-exp(-uTau*4.6)), w=mix(10.,60.,grow); float sh=exp(-pow((d-S)/w,2.)*(d>S?7.:.55))*exp(-uTau*5.5); col+=(vec3(.62,.86,1.)*.95+vec3(1.,.8,.5)*.35)*sh*(.55+.9*n2)*uShock;
  o=vec4(col*uTint*uGain,0); }`;
const TAIL =
  LIB +
  /* glsl */ `
uniform float uFront, uGain, uT; uniform vec3 uB; out vec4 o;
// 一束束平行的光，从左往右。每束断在不同的地方，断过的地方就没有了；地球挡住的那一条是影子
float beam(vec2 p, float tall, float seed){ float row=p.y/tall, i=floor(row), f=fract(row)-.5; vec3 h=hash3(ivec3(int(i),int(seed),11)); float end=uFront+h.x*h.x*620., on=smoothstep(.55,1.,h.y);
  float dust=.35+1.3*pow(vn(vec3((p.x-uT*1500.)*.0026,i*3.7,seed)),2.); return on*exp(-f*f*14.)*(smoothstep(end,end+240.,p.x)*dust+.9*exp(-abs(p.x-end)/26.)*step(end-60.,p.x)*h.z); }
void main(){ vec2 p=P, e=p-uB.xy; float clear=smoothstep(uB.z-2.,uB.z+3.,e.x>0.?abs(e.y):length(e)); float a=beam(p,9.,3.)*.30+beam(p+vec2(0.,17.),31.,7.)*.34+beam(p,97.,9.)*.22; a*=smoothstep(1000.,200.,abs(e.y))*(1.-.75*smoothstep(uB.x-200.,1920.,p.x)); o=vec4(vec3(1.,.80,.50)*a*clear*uGain,0); }`;
const DISC =
  LIB +
  /* glsl */ `
uniform vec3 uB; uniform float uGain, uSolid; out vec4 o; void main(){ float d=length(P-uB.xy), c=clamp(uB.z-d+.5,0.,1.)*uSolid; float rim=exp(-pow((d-uB.z*1.03)/(uB.z*.045+1.),2.))*.55+exp(-max(0.,d-uB.z)/(uB.z*.30))*.16*(1.-c); o=vec4(vec3(1.,.88,.70)*rim*uGain,c); }`;
const ORBIT =
  LIB +
  /* glsl */ `
uniform vec4 uE; uniform float uPh, uGain, uWide, uDrawn, uDir; uniform vec3 uCol; out vec4 o;
void main(){ vec2 e=(P-uE.xy)*vec2(1,-1); vec2 q=e/uE.zw; float l=length(q), f=(l-1.)*l/max(length(e/(uE.zw*uE.zw)),1e-6); float a=atan(q.y,q.x), back=mod(uDir*(uPh-a),2.*PI); float seen=smoothstep(uDrawn+.02,uDrawn-.02,back/(2.*PI)); float tr=exp(-back*1.5)*smoothstep(0.,.13,back);
  float w=uWide*(.8+2.2*tr); float I=exp(-pow(f/w,2.))*(.26+1.1*tr)+exp(-abs(f)/(w*7.))*.22*tr; o=vec4(uCol*I*uGain*seen,0); }`;
const TRAIL =
  LIB +
  /* glsl */ `
uniform vec2 uP[32]; uniform float uWide, uGain, uHead, uFade; uniform vec3 uCol; out vec4 o;
void main(){ vec2 p=P; float best=0.; for(int i=0;i<31;i++){ vec2 a=uP[i], b=uP[i+1], ab=b-a; float k=clamp(dot(p-a,ab)/max(dot(ab,ab),1e-4),0.,1.), d=length(p-a-ab*k), u=(float(i)+k)/31.; float w=uWide*mix(1.,.25+.75*u,uFade); best=max(best,(exp(-d*d/(w*w))+.30*exp(-d/(w*4.)))*mix(1.,u*u,uFade)); }
  float h=length(p-uP[31]); vec3 c=uCol*best+mix(uCol,vec3(1),.6)*uHead*(exp(-h*h/(uWide*uWide*9.))*1.6+.5*exp(-h/(uWide*9.))); o=vec4(c*uGain,0); }`;
// 成千条光丝：每条只由编号和时刻决定
const STREAK_V = /* glsl */ `#version 300 es
precision highp float; uniform vec4 uO; uniform vec4 uDirs; uniform float uTau, uLen, uDrag, uSpeed, uWide, uSeed, uSwirl, uLife; out vec2 vQ; out vec3 vC;
uint h1(uint x){ x^=x>>16u; x*=0x45d9f3bu; x^=x>>16u; x*=0x45d9f3bu; x^=x>>16u; return x; } float f(uint i,uint k){ return float(h1(i*7u+k*1000003u+uint(uSeed)*911u)>>8u)/16777216.; }
vec3 place(uint i, float t){ float z, a; vec3 d; if(uDirs.z>.5){ a=uDirs.x+(f(i,1u)+f(i,9u)-1.)*uDirs.y; d=normalize(vec3(cos(a),sin(a),(f(i,2u)-.5)*1.2)); } else { z=f(i,1u)*2.-1.; a=f(i,2u)*6.2832; float s=sqrt(1.-z*z); d=vec3(s*cos(a),s*sin(a),z); }
  float v=uSpeed*mix(.10,1.,pow(f(i,3u),1.7)), s=v*(1.-exp(-uDrag*t))/uDrag; float w=uSwirl*s*.0011*(f(i,5u)-.5)*2.; d.xy=mat2(cos(w),sin(w),-sin(w),cos(w))*d.xy; vec3 q=d*(s+uO.z*(.55+.45*f(i,6u))); if(uDirs.z>.5) q.y+=uO.w*t*t; return q; }
void main(){ uint i=uint(gl_InstanceID); float len=uLen*(.4+1.2*f(i,4u)); vec3 A=place(i,uTau), B=place(i,max(0.,uTau-len)); float wa=max(.18,1.-A.z/1500.), wb=max(.18,1.-B.z/1500.); vec2 a=uO.xy+A.xy/wa, b=uO.xy+B.xy/wb; vec2 d=a-b; float l=length(d); d=l>1e-3?d/l:vec2(1,0); vec2 n=vec2(-d.y,d.x);
  float wd=uWide*(.5+1.3*f(i,7u))/mix(1.,wa,.8); int k=gl_VertexID; vec2 c=vec2((k==0||k==2||k==3)?0.:1.,(k==0||k==1||k==3)?-1.:1.); if(k==5) c=vec2(1,1); if(k==4) c=vec2(1,-1); if(k==3) c=vec2(0,1); if(k==2) c=vec2(0,1); if(k==1) c=vec2(1,-1);
  if(k==3) c=vec2(0,1); vec2 p=mix(b-d*wd,a+d*wd,c.x)+n*c.y*wd; vQ=c; float life=mix(.35,1.,f(i,8u))*uLife, age=exp(-uTau/life*1.1); float t=f(i,3u); vec3 hot=mix(vec3(1.,.38,.09),vec3(1.,.74,.36),smoothstep(.0,.5,t)); hot=mix(hot,vec3(1.,.96,.88),smoothstep(.45,.95,t)); vC=hot*age*min(1.6,.5+30./(l+20.));
  gl_Position=vec4(p/vec2(960.,-540.)+vec2(-1,1),0,1); }`;
const STREAK_F = `#version 300 es
precision highp float; in vec2 vQ; in vec3 vC; uniform vec3 uTint; uniform float uGain; out vec4 o; void main(){ float a=exp(-vQ.y*vQ.y*3.2)*smoothstep(0.,.75,vQ.x)*smoothstep(1.0,.96,vQ.x*.96); o=vec4(vC*a*uTint*uGain,0); }`;
const POST =
  LIB +
  /* glsl */ `
uniform sampler2D uTex; uniform vec2 uSmear; uniform vec3 uZoom; uniform vec4 uShade; uniform float uBloom, uVig, uGain; out vec4 o;
vec3 at(vec2 p){ return textureLod(uTex,vec2(p.x,1080.-p.y)/vec2(1920.,1080.),0.).rgb; }
vec3 blob(vec2 p,float l){ vec2 u=vec2(p.x,1080.-p.y)/vec2(1920.,1080.), s=exp2(l)*.75/vec2(1920.,1080.); return (textureLod(uTex,u,l).rgb*2.+textureLod(uTex,u+s,l).rgb+textureLod(uTex,u-s,l).rgb+textureLod(uTex,u+vec2(s.x,-s.y),l).rgb+textureLod(uTex,u+vec2(-s.x,s.y),l).rgb)/6.; }
void main(){ vec2 p=P; vec3 c; vec2 v=uSmear+(p-uZoom.xy)*uZoom.z; if(dot(v,v)>.6){ float j=hash3(ivec3(ivec2(p),1)).x; c=vec3(0); for(int i=0;i<32;i++) c+=at(p+v*((float(i)+j)/32.-.5)); c/=32.; } else c=at(p);
  if(uBloom>0.){ vec3 b=vec3(0); b+=blob(p,2.)*.30+blob(p,3.)*.28+blob(p,4.)*.24+blob(p,5.)*.20+blob(p,6.)*.16; b=max(vec3(0),b-.16); c=1.-(1.-min(c,1.))*(1.-min(b*uBloom,vec3(1))); }
  c*=1.-uShade.w*smoothstep(uShade.y,uShade.x,p.x)*mix(1.,smoothstep(uShade.z-260.,uShade.z+60.,p.y),step(.5,uShade.z));
  vec2 q=(p-vec2(960.,540.))/vec2(1100.,620.); c*=1.-uVig*smoothstep(.5,1.5,dot(q,q)); c*=uGain;
  c+=(hash3(ivec3(ivec2(p),7)).x-.5)/255.; o=vec4(c,1); }`;

/**
 * canvas 上搭一个舞台，贴图读完才返回。maps 换掉其中几张，比如染了金色的地貌。
 * draws：这一镜要画哪几样（"moon"、"streaks"…），先备好，用到那一刻才不会顿一下。
 */
export async function stage(canvas, { maps = {}, draws = [] } = {}) {
  canvas.width = W;
  canvas.height = H;
  const earth = await load(canvas, {
      maps: { ...PICTURES, ...maps },
      context: { antialias: false },
    }),
    gl = earth.gl,
    programs = {};
  const build = (vs, fs) => {
    const p = gl.createProgram();
    for (const [t, s] of [
      [gl.VERTEX_SHADER, vs],
      [gl.FRAGMENT_SHADER, fs],
    ]) {
      const h = gl.createShader(t);
      gl.shaderSource(h, s);
      gl.compileShader(h);
      if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(h));
      gl.attachShader(p, h);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const at = {};
    for (let i = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) - 1; i >= 0; i--) {
      const u = gl.getActiveUniform(p, i),
        n = u.name.replace("[0]", "");
      at[n] = [gl.getUniformLocation(p, u.name), u.type, u.size];
    }
    return { p, at };
  };
  const SOURCE = {
    moon: [VERT, MOON],
    sun: [VERT, SUN],
    crack: [VERT, CRACK],
    fire: [VERT, FIRE],
    orbit: [VERT, ORBIT],
    disc: [VERT, DISC],
    marble: [VERT, MARBLE],
    tail: [VERT, TAIL],
    trail: [VERT, TRAIL],
    streak: [STREAK_V, STREAK_F],
    post: [VERT, POST],
    bake: [VERT, MOON_BAKE],
  };
  const use = (name, values) => {
    const g = (programs[name] ??= build(...SOURCE[name]));
    gl.useProgram(g.p);
    for (const k in values) {
      const a = g.at[k];
      if (!a) continue;
      const [l, type] = a,
        v = values[k];
      if (type === gl.FLOAT) gl.uniform1f(l, v);
      else if (type === gl.FLOAT_VEC2) gl.uniform2fv(l, v);
      else if (type === gl.FLOAT_VEC3) gl.uniform3fv(l, v);
      else if (type === gl.FLOAT_VEC4) gl.uniform4fv(l, v);
      else gl.uniform1i(l, v);
    }
  };
  const vao = gl.createVertexArray();
  const many = gl.createFramebuffer(),
    paint = gl.createRenderbuffer(),
    depth = gl.createRenderbuffer(),
    one = gl.createFramebuffer(),
    tex = gl.createTexture(),
    n = Math.min(4, gl.getParameter(gl.MAX_SAMPLES));
  gl.bindFramebuffer(gl.FRAMEBUFFER, many);
  gl.bindRenderbuffer(gl.RENDERBUFFER, paint);
  gl.renderbufferStorageMultisample(gl.RENDERBUFFER, n, gl.RGBA8, W, H);
  gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, paint);
  gl.bindRenderbuffer(gl.RENDERBUFFER, depth);
  gl.renderbufferStorageMultisample(gl.RENDERBUFFER, n, gl.DEPTH_COMPONENT24, W, H);
  gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth);
  gl.activeTexture(gl.TEXTURE8);
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texStorage2D(gl.TEXTURE_2D, 8, gl.RGBA8, W, H);
  const par = (min) => {
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, min);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  };
  par(gl.LINEAR_MIPMAP_LINEAR);
  gl.bindFramebuffer(gl.FRAMEBUFFER, one);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
  let moonMap;
  const bake = () => {
    moonMap = gl.createTexture();
    gl.activeTexture(gl.TEXTURE9);
    gl.bindTexture(gl.TEXTURE_2D, moonMap);
    gl.texStorage2D(gl.TEXTURE_2D, 11, gl.RGBA8, 2048, 2048);
    par(gl.LINEAR_MIPMAP_LINEAR);
    const f = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, moonMap, 0);
    gl.viewport(0, 0, 2048, 2048);
    gl.disable(gl.BLEND);
    gl.disable(gl.DEPTH_TEST);
    gl.bindVertexArray(vao);
    use("bake", {});
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.deleteFramebuffer(f);
  };
  const over = (name, values, { add = true, box, count } = {}) => {
    use(name, values);
    gl.bindVertexArray(vao);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.CULL_FACE);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, add ? gl.ONE : gl.ONE_MINUS_SRC_ALPHA);
    if (box) {
      const x = Math.max(0, Math.floor(box[0])),
        y = Math.max(0, Math.floor(box[1])),
        X = Math.min(W, Math.ceil(box[2])),
        Y = Math.min(H, Math.ceil(box[3]));
      if (X <= x || Y <= y) return;
      gl.enable(gl.SCISSOR_TEST);
      gl.scissor(x, H - Y, X - x, Y - y);
    }
    if (count) gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, count);
    else gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.disable(gl.SCISSOR_TEST);
    gl.bindVertexArray(null);
  };
  for (const each of draws) {
    const name = each === "streaks" ? "streak" : each;
    programs[name] ??= build(...SOURCE[name]);
  }
  if (draws.includes("moon")) bake();
  return {
    gl,
    begin() {
      gl.bindFramebuffer(gl.FRAMEBUFFER, many);
      gl.disable(gl.SCISSOR_TEST);
      gl.clearColor(0, 0, 0, 1);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    },
    /** 地球、黑洞、卡尺、星空。box 只画画面的一块。 */
    earth(p, box) {
      if (box) {
        gl.enable(gl.SCISSOR_TEST);
        gl.scissor(box[0], H - box[3], box[2] - box[0], box[3] - box[1]);
      }
      const q = earth.draw(p);
      gl.disable(gl.SCISSOR_TEST);
      return q;
    },
    moon({ x, y, r, sun = [-0.6, 0.35, 0.7], turn = 0, gain = 1, shine = 0, show = 1 }) {
      if (!moonMap) {
        bake();
        gl.bindFramebuffer(gl.FRAMEBUFFER, many);
        gl.viewport(0, 0, W, H);
      }
      const l = Math.hypot(...sun);
      over(
        "moon",
        {
          uMap: 9,
          uM: [x, y, r],
          uSun: sun.map((v) => v / l),
          uTurn: turn,
          uGain: gain,
          uShine: shine,
          uShow: show,
        },
        { add: false, box: [x - r - 2, y - r - 2, x + r + 2, y + r + 2] },
      );
    },
    sun({ x, y, r, t, gain = 1, hot = 1 }) {
      over("sun", { uS: [x, y, r], uT: t, uGain: gain, uHot: hot }, { add: false });
    },
    crack({ x, y, r, grow, gain = 1, turn = 0, t = 0, tint = PLAIN }) {
      over("crack", { uB: [x, y, r], uGrow: grow, uGain: gain, uTurn: turn, uT: t, uTint: tint });
    },
    fire({ x, y, r, tau, gain = 1, shock = 1, tint = PLAIN }) {
      over("fire", { uB: [x, y, r], uTau: tau, uGain: gain, uShock: shock, uTint: tint });
    },
    streaks({
      x,
      y,
      from = 0,
      tau,
      len = 0.05,
      drag = 3,
      speed = 3000,
      wide = 2,
      seed = 1,
      swirl = 0,
      life = 1,
      gain = 1,
      count = 2000,
      aim,
      spread = 1,
      fall = 0,
      tint = PLAIN,
    }) {
      if (tau <= 0 || gain <= 0) return;
      over(
        "streak",
        {
          uO: [x, y, from, fall],
          uDirs: [aim ?? 0, spread, aim === undefined ? 0 : 1, 0],
          uTau: tau,
          uLen: len,
          uDrag: drag,
          uSpeed: speed,
          uWide: wide,
          uSeed: seed,
          uSwirl: swirl,
          uLife: life,
          uGain: gain,
          uTint: tint,
        },
        { count },
      );
    },
    disc({ x, y, r, gain = 1, solid = 1 }) {
      if (gain <= 0) return;
      over(
        "disc",
        { uB: [x, y, r], uGain: gain, uSolid: solid },
        { add: false, box: [x - r * 3, y - r * 3, x + r * 3, y + r * 3] },
      );
    },
    orbit({
      x,
      y,
      a,
      b,
      phase,
      gain = 1,
      wide = 2,
      drawn = 1.1,
      dir = -1,
      color = [0.76, 0.8, 0.83],
    }) {
      over(
        "orbit",
        {
          uE: [x, y, a, b],
          uPh: phase,
          uGain: gain,
          uWide: wide,
          uDrawn: drawn,
          uDir: dir,
          uCol: color,
        },
        { box: [x - a - 260, y - b - 260, x + a + 260, y + b + 260] },
      );
    },
    /** 阳光的尾巴：front 右边还有光，左边已经没有了。ball 是挡在路上的地球 [x, y, r]。 */
    tail({ front, ball, t = 0, gain = 1 }) {
      if (front > 1920 || gain <= 0) return;
      over("tail", { uFront: front, uB: ball, uT: t, uGain: gain });
    },
    /** 只有一颗小地球，不画星空，叠在画好的东西上。 */
    ball({ x, y, r, lon, lat = 22, sun }) {
      const l = Math.hypot(...sun);
      gl.enable(gl.SCISSOR_TEST);
      const m = r * 1.02,
        a = Math.floor(x - m),
        b = Math.floor(H - y - m),
        w = Math.ceil(2 * m);
      gl.scissor(a, b, w, w);
      earth.draw({
        d: 12742e6,
        x,
        y,
        r,
        lon,
        lat,
        sun: sun.map((v) => v / l),
        alpha: true,
        over: true,
        glow: 0.6,
      });
      gl.disable(gl.SCISSOR_TEST);
    },
    marble({ x, y, r, turn = 0, gain = 1 }) {
      over(
        "marble",
        { uB: [x, y, r], uT: turn, uGain: gain },
        { add: false, box: [x - r - 2, y - r - 2, x + r + 2, y + r + 2] },
      );
    },
    /** 一条光：points 是一串点，自动均匀取 32 个。 */
    trail({ points, wide = 3, gain = 1, head = 0, fade = 1, color = [1, 0.886, 0.69] }) {
      const f = new Float32Array(64);
      for (let i = 0; i < 32; i++) {
        const k = (i / 31) * (points.length - 1),
          a = Math.min(points.length - 2, Math.floor(k)),
          q = k - a;
        f[i * 2] = points[a][0] + (points[a + 1][0] - points[a][0]) * q;
        f[i * 2 + 1] = points[a][1] + (points[a + 1][1] - points[a][1]) * q;
      }
      let x0 = 1e9,
        y0 = 1e9,
        x1 = -1e9,
        y1 = -1e9;
      for (let i = 0; i < 32; i++) {
        x0 = Math.min(x0, f[i * 2]);
        x1 = Math.max(x1, f[i * 2]);
        y0 = Math.min(y0, f[i * 2 + 1]);
        y1 = Math.max(y1, f[i * 2 + 1]);
      }
      const m = wide * 24 * (1 + head * 1.5);
      over(
        "trail",
        { uP: f, uWide: wide, uGain: gain, uHead: head, uFade: fade, uCol: color },
        { box: [x0 - m, y0 - m, x1 + m, y1 + m] },
      );
    },
    /** smear 方向模糊（像素），zoom 从一点往外的模糊，shade [从, 到, 上沿, 多暗] 给字垫暗。 */
    end({
      smear = [0, 0],
      zoom = [960, 540, 0],
      bloom = 0.7,
      vignette = 0.35,
      shade = [0, 1, 0, 0],
      gain = 1,
    } = {}) {
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, many);
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, one);
      gl.blitFramebuffer(0, 0, W, H, 0, 0, W, H, gl.COLOR_BUFFER_BIT, gl.NEAREST);
      gl.activeTexture(gl.TEXTURE8);
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, W, H);
      gl.disable(gl.BLEND);
      gl.disable(gl.DEPTH_TEST);
      gl.disable(gl.CULL_FACE);
      gl.bindVertexArray(vao);
      use("post", {
        uTex: 8,
        uSmear: smear,
        uZoom: zoom,
        uBloom: bloom,
        uVig: vignette,
        uShade: shade,
        uGain: gain,
      });
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.bindVertexArray(null);
    },
  };
}
