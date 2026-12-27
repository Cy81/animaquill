// 参照物和特写用的东西：纯色背景墙、蓝鲸、站着的人、篮球、网球、高尔夫球、镊子和米、撞上去的冲击环、表。
// 都画进 stage.js 的那张画布：S.begin() 之后、S.end() 之前调用。全是参数的函数，没有时钟。坐标是 1920×1080 的画面像素，y 向下。
import { turn as deflect, fall, hole, seen, EDGE } from "./earth/world.js";
const W = 1920,
  H = 1080;
const VERT = `#version 300 es
void main(){ gl_Position = vec4(vec2((gl_VertexID<<1)&2, gl_VertexID&2)*2.-1., 0., 1.); }`;
const LIB = /* glsl */ `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
#define P vec2(gl_FragCoord.x, 1080.-gl_FragCoord.y)
const float PI=3.14159265; const vec3 KEY=vec3(-.6197,.4798,.6197);
uvec3 mixh(uvec3 v){ v=v*1664525u+1013904223u; v.x+=v.y*v.z; v.y+=v.z*v.x; v.z+=v.x*v.y; v^=v>>16u; v.x+=v.y*v.z; v.y+=v.z*v.x; v.z+=v.x*v.y; return v; }
vec3 hash3(ivec3 p){ return vec3(mixh(uvec3(p+9999))>>8u)/16777216.; }
float vn(vec3 p){ vec3 i=floor(p), f=p-i; f=f*f*(3.-2.*f); ivec3 q=ivec3(i);
  #define R(a,b,c) hash3(q+ivec3(a,b,c)).x
  return mix(mix(mix(R(0,0,0),R(1,0,0),f.x),mix(R(0,1,0),R(1,1,0),f.x),f.y),mix(mix(R(0,0,1),R(1,0,1),f.x),mix(R(0,1,1),R(1,1,1),f.x),f.y),f.z); }
float fbm(vec3 p){ return vn(p)*.5+vn(p*2.03+3.1)*.25+vn(p*4.1+7.7)*.125+vn(p*8.3+1.3)*.0625+.03; }
vec3 film(vec3 x){ x=max(x,0.); x=(x*(2.51*x+.03))/(x*(2.43*x+.59)+.14); return pow(clamp(x,0.,1.),vec3(1./2.2)); }
float sq(float x){ return x*x; }
// 影棚：左上一块暖的大柔光箱，右边一条冷的灯带，其余是背景墙的颜色
vec3 studio(vec3 r, vec3 wall){ float box=smoothstep(.20,.0,abs(r.x+.56)-.20)*smoothstep(.20,.0,abs(r.y-.50)-.22)*step(-.3,r.z), strip=smoothstep(.12,.0,abs(r.x-.88)-.05)*smoothstep(.5,.0,abs(r.y-.05)-.35);
  return vec3(1.,.92,.79)*box*3.4+(vec3(.55,.78,1.)*.55+wall)*strip*.8+wall*(.35+.65*smoothstep(-1.,1.,r.y)); }
`;
// ── 背景墙：单色，左上一道斜的强光，网格随世界的大小一起放大（换档时接着上一档），地球边上按真的弯光表弯过去 ──
const WALL =
  LIB +
  /* glsl */ `
uniform vec3 uCol, uE; uniform vec4 uShade[4]; uniform float uBend[64]; uniform float uFar, uZoom, uGrid, uGain, uLit, uBent; uniform vec2 uGo; out vec4 o;
float line(vec2 q, float cell, float wide){ vec2 g=abs(fract(q/cell)-.5)*cell; vec2 a=smoothstep(wide+.9,wide-.4,g); return max(a.x,a.y); }
void main(){ vec2 p=P, e=p-uE.xy; float d=length(e); vec2 q=p;
  if(uBent>.0){ float k=(d-uE.z)/(uFar-uE.z); if(k>0.){ float i=sqrt(clamp(k,0.,1.))*63.; int a=int(min(62.,floor(i))); float s=mix(uBend[a],uBend[a+1],i-float(a)); q=uE.xy+e/d*mix(d,s,uBent); } }
  float beam=dot(q-vec2(300.,-200.),normalize(vec2(.62,.78))), across=dot(q-vec2(960.,440.),normalize(vec2(.78,-.62)));
  float spot=exp(-sq(length((q-vec2(700.,360.))/vec2(1050.,720.)))), slab=smoothstep(-520.,-380.,across)*smoothstep(560.,380.,across);
  vec3 c=uCol*(.12+.70*spot+.40*slab*exp(-beam/1300.))*uLit;
  // 网格：十进一档，放大时粗的一档淡进来
  float z=log(uZoom)/log(10.), f=fract(z), g=0.; vec2 w=(q-uE.xy)+uGo; float cell=62.*pow(10.,f); 
  g=line(w,cell,.8)*.55*(1.-smoothstep(.75,1.,f)*.4)+line(w,cell*.1,.35)*.30*smoothstep(.25,.95,f); g+=line(w,cell*10.,1.2)*.25;
  g*=mix(1.,smoothstep(1.10,1.75,d/uE.z),min(1.,uBent*abs(uBend[0]-uE.z)/uE.z*2.)); c+=(uCol*.80+.006)*g*uGrid*(.25+spot);
  // 影子落在墙上：往右下偏，离得越远越糊。深浅写负的是一团打在墙上的光，衬剪影用
  for(int i=0;i<4;i++){ vec4 s=uShade[i]; if(s.w==0.) continue; float x=length(p-s.xy)/s.z; c*=1.-s.w*smoothstep(1.32,.62,x); }
  c*=.94+.12*vn(vec3(q*.7,1.))*vn(vec3(q*.013,4.))+.03; o=vec4(film(c)*uGain,1.); }`;
// ── 球：高尔夫、篮球、网球 ──
const SPHERE = (skin) =>
  LIB +
  /* glsl */ `
uniform vec3 uB, uWall; uniform mat3 uM; uniform float uGain, uEar; out vec4 o;
${skin}
void main(){ vec2 e=(P-uB.xy)*vec2(1,-1)/uB.z; float d=length(e), px=1./uB.z; if(d>1.05){ o=vec4(0); return; } float cover=clamp((1.-d)*uB.z+.5,0.,1.); vec2 e0=e; e*=min(1.,.9985/max(d,1e-4)); vec3 n=vec3(e,sqrt(max(0.,1.-dot(e,e))));
  vec4 r=skin(n,transpose(uM)*n,px,d,cover); o=vec4(film(r.rgb)*uGain*r.a,r.a); }`;
const GOLF = SPHERE(/* glsl */ `
// 斐波那契螺旋上离得最近的一个点（Keinert 2015），N 个凹坑铺满一个球
const float N=332., GOLD=1.618033988749895;
vec3 near(vec3 p, out float dist){ float phi=min(atan(p.y,p.x),PI), c=p.z, k=max(2.,floor(log(N*PI*sqrt(5.)*(1.-c*c))/log(GOLD*GOLD))); float Fk=pow(GOLD,k)/sqrt(5.), F0=round(Fk), F1=round(Fk*GOLD);
  #define FR(x) (fract((x)*(GOLD-1.))) 
  vec2 k0=2.*PI*vec2(FR((F0+1.))-(GOLD-1.),FR((F1+1.))-(GOLD-1.)), k1=-2.*vec2(F0,F1)/N; mat2 B=mat2(k0.x,k1.x,k0.y,k1.y); mat2 Bi=inverse(B); vec2 cc=floor(Bi*vec2(phi,c-(1.-1./N))); dist=9.; vec3 best=vec3(0,0,1);
  for(int s=0;s<4;s++){ float ct=dot(vec2(k1.x,k1.y),vec2(float(s&1),float(s>>1))+cc)+(1.-1./N); ct=clamp(ct,-1.,1.)*2.-ct; float i=floor(N*.5-ct*N*.5); float ph=2.*PI*FR(i); ct=1.-(2.*i+1.)/N; float st=sqrt(max(0.,1.-ct*ct)); vec3 q=vec3(cos(ph)*st,sin(ph)*st,ct); float x=dot(q-p,q-p); if(x<dist){ dist=x; best=q; } }
  dist=sqrt(dist); return best; }
vec4 skin(vec3 n, vec3 b, float px, float d, float cover){ float x; vec3 q=near(b,x); float R=.0905, u=x/R; // 坑的半径
  float in_=smoothstep(1.,.86,u), deep=u<1.?u:0.; vec3 away=b-q; away-=b*dot(away,b); away/=max(length(away),1e-5);
  vec3 t=normalize(b+away*(-.60*pow(deep,1.4)*in_ + .16*smoothstep(1.22,1.02,u)*smoothstep(.86,1.02,u))); vec3 m=normalize(uM*t);
  float l=max(0.,dot(m,KEY)), wrap=max(0.,dot(n,KEY)*.80+.20), ao=mix(1.,.72+.28*u*u,in_); 
  float facing=smoothstep(-.12,.22,dot(n,KEY)); vec3 c=vec3(.88,.87,.83)*(vec3(1.,.93,.82)*l*1.35*facing+vec3(1.,.90,.80)*wrap*wrap*.05+uWall*(.26+.5*max(0.,m.x*.7-m.y*.5))+vec3(.012,.018,.020))*ao;
  float F=.045+.95*pow(1.-max(0.,m.z),5.); c+=studio(reflect(vec3(0,0,-1),m),uWall)*F*mix(.9,.35,in_)*facing; c+=studio(reflect(vec3(0,0,-1),n),uWall)*.02;
  c+=vec3(1.,.95,.86)*pow(max(0.,dot(m,normalize(KEY+vec3(0,0,1)))),180.)*1.1; return vec4(c,cover); }`);
const BASKET = SPHERE(/* glsl */ `
float seam(vec3 b){ float a=min(abs(b.x),abs(b.y)); float k=atan(b.y,b.z); float r=acos(clamp(abs(b.x),0.,1.)), want=.98-.30*cos(2.*k); return min(a,abs(r-want)*.95); }
float rough(vec3 b){ vec3 q=b*46.; ivec3 k=ivec3(floor(q)); float a=9.; for(int i=0;i<27;i++){ ivec3 g=k+ivec3(i%3-1,(i/3)%3-1,i/9-1); vec3 r=vec3(g)+.2+.6*hash3(g); a=min(a,dot(q-r,q-r)); } return a; }
vec4 skin(vec3 n, vec3 b, float px, float d, float cover){ float s=seam(b), w=.017, line=smoothstep(w+px,w-px,s); float E=.0045; vec3 bx=vec3(E,0,0), by=vec3(0,E,0), bz=vec3(0,0,E); 
  float h0=exp(-rough(b)*3.2); vec3 g=vec3(exp(-rough(b+bx)*3.2),exp(-rough(b+by)*3.2),exp(-rough(b+bz)*3.2))-h0; vec3 gs=vec3(seam(b+bx),seam(b+by),seam(b+bz))-s; float groove=smoothstep(w*2.4,w*.7,s);
  vec3 t=normalize(b-g*.34*(1.-line)+gs/E*(-.55)*groove*(1.-line)); vec3 m=normalize(uM*t); float l=max(0.,dot(m,KEY)), facing=smoothstep(-.1,.2,dot(n,KEY));
  vec3 base=mix(vec3(.60,.175,.035),vec3(.72,.23,.05),fbm(b*5.)); base=mix(base,vec3(.010,.009,.009),line); base*=.72+.5*h0;
  vec3 c=base*(vec3(1.,.90,.76)*l*1.75*facing+uWall*(.6+.5*max(0.,m.x))+vec3(.035,.04,.045)); float F=.04+.6*pow(1.-max(0.,m.z),5.); c+=studio(reflect(vec3(0,0,-1),normalize(mix(n,m,.6))),uWall)*F*.55; c+=vec3(1.,.93,.82)*pow(max(0.,dot(m,normalize(KEY+vec3(0,0,1)))),34.)*.20*(1.-line*.7); return vec4(c,cover); }`);
const TENNIS = SPHERE(/* glsl */ `
vec3 at(float t){ const float A=.72, B=.28; return normalize(vec3(A*cos(t)+B*cos(3.*t),A*sin(t)-B*sin(3.*t),2.*sqrt(A*B)*sin(2.*t))); }
float seam(vec3 b){ float best=9., bi=0.; for(int i=0;i<40;i++){ float t=float(i)*.15708; vec3 q=at(t)-b; float x=dot(q,q); if(x<best){ best=x; bi=t; } } vec3 a=at(bi-.10), c=at(bi+.10), m=at(bi); vec3 u=m-a, v=c-m; float k1=clamp(dot(b-a,u)/dot(u,u),0.,1.), k2=clamp(dot(b-m,v)/dot(v,v),0.,1.); return min(length(b-a-u*k1),length(b-m-v*k2)); }
float fuzz(vec3 b){ vec3 w=vec3(vn(b*9.),vn(b*9.+4.),vn(b*9.+8.))-.5; vec3 q=b+w*.10; float a=1.-abs(vn(q*vec3(46.,52.,90.))*2.-1.), c=1.-abs(vn(q.zxy*vec3(60.,110.,52.)+7.)*2.-1.); return a*a*.6+c*c*.4; }
vec4 skin(vec3 n, vec3 b, float px, float d, float cover){ float s=seam(b), line=smoothstep(.034+px,.034-px,s), h=fuzz(b), E=.006; vec3 g=vec3(fuzz(b+vec3(E,0,0)),fuzz(b+vec3(0,E,0)),fuzz(b+vec3(0,0,E)))-h; vec3 m=normalize(uM*normalize(b-g*.55*(1.-line)));
  float wrap=max(0.,dot(m,KEY)*.82+.18), facing=smoothstep(-.25,.35,dot(n,KEY)); vec3 base=mix(vec3(.50,.66,.045),vec3(.74,.86,.10),h); base*=.80+.4*fbm(b*7.); base*=mix(.62,1.,smoothstep(.034,.075,s)); base=mix(base,vec3(.78,.80,.72),line);
  vec3 c=base*(vec3(1.,.92,.78)*pow(wrap,1.25)*1.25*facing+uWall*(.75+.5*max(0.,n.x))+vec3(.03,.045,.03)); float ed=1.-n.z; c+=vec3(.75,.88,.30)*pow(ed,2.6)*(.55*smoothstep(-.3,.6,dot(n,KEY))+.10)*(.6+.8*h);
  float a=atan(n.y,n.x), hair=vn(vec3(cos(a)*70.,sin(a)*70.,2.))*.6+vn(vec3(cos(a)*170.,sin(a)*170.,5.))*.4; float edge=clamp((1.-.012+.030*hair-d)*uB.z*.5+.5,0.,1.); return vec4(c,edge*mix(1.,.75,smoothstep(.985,1.012,d))); }`);
// ── 会走进去的实体：沿视线找表面。uM 是物体的姿态，uB 是 [x, y, 半长的像素] ──
const SOLID = (map, skin, { steps = 56, box = "vec3(1.2)", soft = 10 } = {}) =>
  LIB +
  /* glsl */ `
uniform vec3 uB, uWall; uniform mat3 uM; uniform float uGain, uA, uT; uniform vec4 uK; out vec4 o; mat3 I;
float smin(float a, float b, float k){ float h=max(k-abs(a-b),0.)/k; return min(a,b)-h*h*k*.25; }
float cap(vec3 p, vec3 a, vec3 b, float ra, float rb){ vec3 q=p-a, d=b-a; float h=clamp(dot(q,d)/dot(d,d),0.,1.); return length(q-d*h)-mix(ra,rb,h); }
float egg(vec3 p, vec3 r){ float k=length(p/r), g=length(p/(r*r)); return k*(k-1.)/max(g,1e-4); }
${map}
float M(vec3 p){ return map(I*p); }
${skin}
void main(){ I=transpose(uM); vec2 e=(P-uB.xy)*vec2(1,-1)/uB.z; vec3 bb=${box}; if(abs(e.x)>bb.x||abs(e.y)>bb.y){ o=vec4(0); return; } float z=bb.z, least=9.; vec3 p; float d=0.; bool hit=false; float px=1./uB.z;
  for(int i=0;i<${steps};i++){ p=vec3(e,z); d=M(p); least=min(least,d); if(d<px*.35){ hit=true; break; } z-=d*.86; if(z<-bb.z) break; }
  float cover=hit?1.:clamp(1.-least/px*.8,0.,1.); if(cover<=0.){ o=vec4(0); return; }
  vec2 h=vec2(1,-1)*max(px*.7,.0014); vec3 n=normalize(h.xyy*M(p+h.xyy)+h.yyx*M(p+h.yyx)+h.yxy*M(p+h.yxy)+h.xxx*M(p+h.xxx));
  float sh=1., t=.03; for(int i=0;i<12;i++){ float x=M(p+n*.012+KEY*t); sh=min(sh,.5+.5*x*${soft.toFixed(1)}/t); t+=clamp(x,.025,.16); if(sh<.01||t>1.4) break; } sh=smoothstep(0.,1.,clamp(sh,0.,1.));
  float ao=1.; for(int i=1;i<5;i++){ float s=.045*float(i); ao-=(s-M(p+n*s))*.9/float(i); } ao=clamp(ao,.12,1.);
  vec3 c=skin(I*p,n,sh,ao,p)*(hit?1.:.45); o=vec4(film(c)*uGain*cover*uA,cover*uA); }`;
// 蓝鲸：头朝 +x，全长 2。流线的身子、扁的头、喉下一道道褶、水平的尾鳍；uT 摆尾
const WHALE = SOLID(
  /* glsl */ `
vec3 swim(vec3 p){ float s=max(0.,.25-p.x); p.y-=.075*s*s*sin(uT*6.-s*2.1)*1.3+.02*s; return p; }
float map(vec3 p){ p=swim(p); float x=clamp(p.x,-.97,1.); float s=(x+1.)*.5; // 0 尾 1 头
  float rad=mix(.020,.158,smoothstep(.02,.62,s))*sqrt(max(0.,1.-pow(max(0.,(s-.66)/.342),2.6))); float ry=rad*(1.+.10*smoothstep(.45,.75,s)), rz=rad*.95; vec3 q=vec3(p.x-x,p.y+.028*smoothstep(.45,.85,s)*step(p.y,0.),p.z); 
  float body=(length(vec2(q.y/ry,q.z/rz))-1.)*min(ry,rz); body=max(body*.80,abs(p.x)-1.);
  vec3 f=p-vec3(-.95,0.,0.); f.z=abs(f.z); float back=f.x+.62*f.z-.9*f.z*f.z; vec3 fq=vec3(back+.045,f.y,f.z-.10); float fluke=egg(fq,vec3(.070,.011,.165)); body=smin(body,fluke,.035);
  vec3 a=p-vec3(.40,-.085,0.); a.z=abs(a.z)-.10; a.xy=mat2(.86,-.51,.51,.86)*a.xy; a.yz=mat2(.80,-.60,.60,.80)*a.yz; float fin=egg(a-vec3(-.13,0.,.02),vec3(.165,.013,.040)); body=smin(body,fin,.03);
  float dors=egg(p-vec3(-.50,.072,0.),vec3(.045,.032,.008)); return smin(body,dors,.03); }`,
  /* glsl */ `
vec3 skin(vec3 b, vec3 n, float sh, float ao, vec3 p){ b=swim(b); float s=b.x, low=smoothstep(.02,-.05,b.y+.02-.10*smoothstep(.6,1.,s)); float an=atan(b.z,-b.y); float g=smoothstep(.12,.25,s)*smoothstep(.97,.88,s)*low; float pl=sin(an*46.); vec3 m=normalize(n+uM*vec3(0,b.z,-b.y)*pl*1.6*g*.9);
  float mott=fbm(b*9.), spots=smoothstep(.50,.62,fbm(b*22.+3.)); vec3 base=mix(vec3(.10,.19,.27),vec3(.20,.33,.42),mott)*(1.-.30*spots); base=mix(base,vec3(.42,.52,.57),low*.75*smoothstep(-.1,.3,s)); base*=1.-.35*g*smoothstep(-.2,-.9,pl);
  float jaw=smoothstep(.007,.002,abs(b.y-(-.012+.052*smoothstep(.98,.60,s)-.075*smoothstep(.64,.55,s))))*smoothstep(.56,.60,s)*smoothstep(1.,.97,s); base*=1.-.75*jaw; float eye=length(b.xy-vec2(.575,-.030)); base*=1.-.9*smoothstep(.013,.009,eye);
  // 剪影：身子压到近乎全黑，背上一道暖的硬光，肚子底下一道冷的细边，喉褶只在边上带到一点
  float ed=pow(1.-max(0.,n.z),2.6), up=smoothstep(.30,.98,dot(m,normalize(vec3(-.42,.88,.18)))), dn=smoothstep(.25,.95,dot(m,normalize(vec3(.30,-.92,.10)))); vec3 c=base*.10*(uWall*5.+vec3(.12,.15,.18))*ao; float thin=smoothstep(-.80,-.62,b.x); c+=(base*.6+.13)*vec3(1.,.84,.62)*up*(ed*3.4+.03)*mix(.4,1.,sh)*mix(.22,1.,thin); c+=(vec3(.30,.62,.78)*.35+uWall)*dn*ed*1.1*ao*mix(.3,1.,thin); return c; }`,
  { steps: 64, box: "vec3(1.12,.55,.6)" },
);
// 站着的人：身高 2，石膏一样的灰白，一道侧光
const PERSON = SOLID(
  /* glsl */ `
float two(float a, float b, float k){ return smin(a,b,k); }
float map(vec3 p){ // 脸朝 +z：外套、长裤，头微微抬着看过去
  vec3 h=p-vec3(0.,.862,.030); h.yz=mat2(.97,.24,-.24,.97)*h.yz; float d=egg(h,vec3(.080,.112,.098)); d=smin(d,egg(h-vec3(0.,-.070,.046),vec3(.050,.048,.056)),.05); d=smin(d,egg(h-vec3(0.,-.010,.100),vec3(.013,.028,.022)),.025); d=smin(d,egg(h-vec3(.012,.040,-.034),vec3(.098,.088,.106))+.006*sin(h.x*70.+h.y*50.)*sin(h.z*60.),.012); // 头、下巴、鼻子、头发
  d=smin(d,cap(p,vec3(0.,.78,.0),vec3(0.,.66,-.025),.047,.060),.04);
  vec3 q=p; q.x*=mix(1.,.94,smoothstep(.3,.0,p.y)); float chest=egg(q-vec3(0.,.475,-.012),vec3(.192,.235,.128)); float sh=cap(vec3(abs(q.x),q.yz),vec3(.05,.668,-.020),vec3(.178,.605,-.015),.052,.070); float b=smin(chest,sh,.09);
  float y=clamp(q.y,-.10,.50), rad=.156+.020*smoothstep(.20,-.10,y)-.13*smoothstep(.20,.48,y); float coat=max((length(q.xz*vec2(1.,1.34)+vec2(0.,.012))-rad)*.8,max(q.y-.47,-.105-q.y)); b=smin(b,coat,.05); b=smin(b,cap(vec3(abs(p.x),p.yz),vec3(0.,.722,-.045),vec3(.062,.690,.030),.026,.022),.02);
  float L=cap(p,vec3(-.080,-.05,0.),vec3(-.088,-.47,.022),.088,.066); L=smin(L,cap(p,vec3(-.088,-.45,.018),vec3(-.092,-.905,-.030),.066,.054),.04); L=smin(L,cap(p,vec3(-.092,-.955,-.045),vec3(-.104,-.965,.125),.044,.033),.03);
  float R=cap(p,vec3(.080,-.05,0.),vec3(.104,-.46,.085),.088,.066); R=smin(R,cap(p,vec3(.104,-.44,.080),vec3(.112,-.895,.010),.066,.054),.04); R=smin(R,cap(p,vec3(.112,-.950,-.005),vec3(.140,-.965,.165),.044,.033),.03);
  float legs=min(L,R); float A=cap(p,vec3(-.225,.590,-.015),vec3(-.268,.275,-.055),.062,.050); A=smin(A,cap(p,vec3(-.268,.275,-.055),vec3(-.256,.000,.040),.050,.040),.03); A=smin(A,egg(p-vec3(-.252,-.070,.062),vec3(.026,.060,.040)),.02);
  float B=cap(p,vec3(.225,.590,-.015),vec3(.285,.300,-.075),.062,.050); B=smin(B,cap(p,vec3(.285,.300,-.075),vec3(.205,.045,.060),.050,.042),.03); // 右手插在兜里
  float body=smin(b,min(A,B),.03); return min(min(d,body),legs); }`,
  /* glsl */ `
vec3 skin(vec3 b, vec3 n, float sh, float ao, vec3 p){ bool head=b.y>.735, hand=b.x<-.21&&b.y<-.02&&b.y>-.2; vec3 base=(hand||head&&b.z>.028&&b.y-.28*b.z<.878?vec3(.085,.052,.036):head?vec3(.007):b.y<-.915?vec3(.014):b.y<-.095?vec3(.006,.008,.010):vec3(.012,.014,.015)); float fold=head?0.:fbm(vec3(b.x*7.+b.y*3.,b.y*8.,b.z*7.))-.5; vec3 m=normalize(n+vec3(fold,fold*.7,0.)*.8);
  // 剪影：看不清衣服和脸，只有轮廓。左边一道暖的硬边，右边一道冷的细边，中间沉下去
  float ed=pow(1.-max(0.,n.z),5.), side=smoothstep(.35,.98,dot(m,normalize(vec3(-.90,.42,.05)))), cool=smoothstep(.35,.95,dot(m,normalize(vec3(.95,.10,-.10)))); vec3 c=min(base,vec3(.012))*(uWall*4.+vec3(.16,.19,.20))*ao;
  c+=(min(base,vec3(.02))*3.+.13)*vec3(1.,.84,.62)*side*ed*5.2*mix(.45,1.,sh); c+=(vec3(.35,.62,.74)*.35+uWall)*cool*ed*.6*ao; return c; }`,
  { steps: 60, box: "vec3(.45,1.03,.35)" },
);

// 镊子和米：x 从尖往柄，y 是两片分开的方向。uK.x 张开多少，uK.y 有没有米，uK.z 有没有镊子
const GRIP = SOLID(
  /* glsl */ `
float grain(vec3 p){ p.x+=.17; float s=p.x/.44, r=.106*(1.-.08*s)*(1.+.02*sin(p.x*9.)); vec3 q=vec3(p.x,p.y+.030*s*s,p.z); float d=egg(q,vec3(.44,r,r*.80)); float an=atan(q.z,q.y); d+=.0030*pow(.5+.5*cos(an*7.),3.)*(1.-s*s); d=-smin(-d,length(q-vec3(.415,.075,.03))-.060,.05); return d; }
float blade(vec3 p, float side){ p.y*=side; float x=max(p.x,0.), bow=.112+uK.x*(1.+.3*x)+.30*smoothstep(0.,2.2,x)*x*.42+.030*x; float c=p.y-bow, wide=mix(.050,.23,smoothstep(.05,1.5,x)), thick=mix(.020,.042,smoothstep(0.,1.2,x)); c+=.0055*sin(p.x*88.)*smoothstep(.62,.5,p.x)*step(c,0.);
  vec3 q=vec3(p.x-2.2,c,p.z); vec3 b=vec3(2.28,thick,wide); vec3 d=abs(q)-b+.016; return (length(max(d,0.))+min(max(d.x,max(d.y,d.z)),0.)-.016)*.80; }
float steel(vec3 p){ return min(blade(p,1.),blade(p,-1.)); }
float map(vec3 p){ float d=9.; if(uK.z>.5) d=min(d,steel(p)); if(uK.y>.5) d=min(d,grain(p)); return d; }`,
  /* glsl */ `
vec3 skin(vec3 b, vec3 n, float sh, float ao, vec3 p){ bool rice=uK.y>.5&&(uK.z<.5||grain(b)<steel(b)); float hl=max(0.,dot(n,normalize(KEY+vec3(0,0,1))));
  if(rice){ float lit=smoothstep(-.35,1.,dot(n,KEY)), core=smoothstep(.36,.10,abs(b.x+.14)), thin=pow(1.-max(0.,n.z),1.5); float fib=vn(vec3(b.x*5.,atan(b.z,b.y)*8.,2.))*.6+vn(vec3(b.x*22.,atan(b.z,b.y)*20.,5.))*.4; vec3 base=mix(vec3(.66,.55,.38),vec3(.90,.86,.78),core*.65+.35*fib); base=mix(base,vec3(.62,.44,.24),smoothstep(.20,.27,b.x)*.6);
    vec3 c=base*(vec3(1.,.91,.76)*lit*lit*1.25*mix(.40,1.,sh)+vec3(.030,.040,.065)*ao); // 半透明：光从背光的一侧漏出来
    c+=vec3(1.,.60,.26)*(.10+.42*thin)*smoothstep(.75,-.35,dot(n,KEY))*.42*(1.-.55*core)*mix(.5,1.,ao); c+=vec3(.20,.38,.80)*thin*smoothstep(.2,.95,-n.y)*.32; c+=vec3(1.,.95,.86)*(pow(hl,90.)*.60+pow(hl,16.)*.08)*sh; return c; }
  float g=vn(vec3(b.x*.9,b.z*150.,b.y*20.))-.5, g2=vn(vec3(b.x*.3,b.z*46.,1.))-.5; vec3 m=normalize(n+uM*vec3(0.,0.,1.)*(g*.035+g2*.05)); vec3 r=reflect(vec3(0,0,-1),m); vec3 env=studio(r,vec3(.016,.022,.034)); float band=pow(max(0.,1.-abs(dot(normalize(m+KEY*.2),normalize(vec3(-.35,.55,.75)))-.93)*7.),2.);
  float pool=.25+1.05*exp(-sq((b.x-.75)/.62))+.35*exp(-sq((b.x-2.1)/.35)); vec3 c=vec3(.56,.61,.66)*(env*.55*mix(.45,1.,sh)*pool+vec3(1.,.94,.84)*band*.30*pool+vec3(.020,.030,.048)*(.4+.6*max(0.,n.y))+vec3(.012,.040,.12)*pow(max(0.,-n.y),1.5)*smoothstep(1.4,-.2,b.x)*.8)*ao; c+=vec3(1.,.95,.88)*pow(hl,90.)*.8*sh; return c; }`,
  { steps: 80, box: "vec3(2.6,2.2,1.4)", soft: 14 },
);
// 撞上去：一圈贴着球面跑的冲击环（按弯光表铺在球面上，所以会从背面绕出来），和一根往上的光柱。uHit 是撞在哪个方向，uA 是环跑到离撞点多少弧度
const BLAST =
  LIB +
  /* glsl */ `
uniform vec3 uB, uHit; uniform float uTab[64], uFront, uTau, uGain, uPillar; out vec4 o;
void main(){ vec2 e=(P-uB.xy)*vec2(1,-1)/uB.z; float d=length(e); vec3 c=vec3(0);
  if(d<1.){ float i=(1.-sqrt(1.-d))*63.; int a=int(min(62.,floor(i))); float th=mix(uTab[a],uTab[a+1],i-float(a)); vec3 n=vec3(e/max(d,1e-5)*sin(th),cos(th)); float g=acos(clamp(dot(n,uHit),-1.,1.)); vec3 w=normalize(n-uHit*dot(n,uHit)+1e-5);
    float rag=fbm(n*5.+uTau*1.5)*.34+fbm(n*16.)*.16, x=uFront+(rag-.24)*.55*smoothstep(0.,.8,uFront)-g; float fall_=1./(.55+.55*uFront);
    float line=exp(-sq(x/(x>0.?.075:.020))), wake=smoothstep(0.,.03,x)*exp(-x*2.6)*(.25+1.5*pow(fbm(n*11.-w*uTau*2.),1.6)), hot=exp(-g*g*7.)*exp(-uTau*3.2);
    c+=(vec3(1.,.90,.72)*line*2.0+vec3(1.,.42,.09)*(wake*.9+exp(-abs(x)/.10)*.5))*fall_+vec3(1.,.70,.36)*hot*1.6; c*=smoothstep(1.,.992,d)*.999; }
  // 光柱
  vec2 at=uHit.xy, up=normalize(uHit.xy+vec2(0.,.02)), q=e-at*.985; float h=dot(q,up), s=q.x*up.y-q.y*up.x; float grow=(1.-exp(-uTau*9.))*4.2; float w=(.020+.030*exp(-uTau*5.)+.05*max(0.,h)*(.25+uTau*.7)); float n1=vn(vec3(s/w*1.8,h*2.6-uTau*9.,1.)), n2=vn(vec3(s/w*5.,h*7.-uTau*16.,4.));
  float body=exp(-pow(abs(s/w)*(1.05-.5*n1),1.6))*smoothstep(-.03,.02,h)*smoothstep(grow,grow*.55,h)*(.45+.9*n1*n2*1.6); float veil=exp(-abs(s)/(w*3.2))*smoothstep(-.10,.10,h)*smoothstep(grow,0.,h);
  float root=exp(-dot(q,q)/(.012+.05*exp(-uTau*6.))); c+=(vec3(1.,.93,.80)*body*1.25+vec3(1.,.50,.14)*veil*.55)*uPillar+vec3(1.,.86,.62)*root*uPillar*1.4; o=vec4(c*uGain,0.); }`;
// 失焦：把已经画好的画面重新铺一遍，每个点摊成一个圆
const SOFT =
  LIB +
  /* glsl */ `
uniform sampler2D uTex; uniform float uR; out vec4 o; void main(){ vec2 u=vec2(gl_FragCoord.xy)/vec2(1920.,1080.); vec3 c=vec3(0); float sum=0., l=max(0.,log2(uR/4.5)), a=hash3(ivec3(ivec2(gl_FragCoord.xy),2)).x*.6; for(int i=0;i<56;i++){ float k=sqrt((float(i)+.5)/56.), f=float(i)*2.39996+a; vec3 s=textureLod(uTex,u+vec2(cos(f),sin(f))*k*uR/vec2(1920.,1080.),l).rgb; float w=.35+1.8*dot(s*s,vec3(.33)); c+=s*w; sum+=w; } o=vec4(c/sum,1.); }`;
// 表：金属表圈、立体的刻度、一根两面的针、走过的扇面、正中一扇转日子的窗。盘面是透的，后面是地球或月亮
const WATCH =
  LIB +
  /* glsl */ `
uniform vec3 uB, uTone; uniform float uTurn, uFill, uSweep, uWin, uDay, uDark, uShow, uT; uniform sampler2D uDig; out vec4 o; vec3 col; float al;
void lay(vec3 c, float a){ a=clamp(a,0.,1.); col=mix(col,c,a); al=al+(1.-al)*a; }
vec3 metal(vec3 n, float brushed, float ang){ vec3 r=reflect(vec3(0,0,-1),n); vec3 env=studio(r,uTone*.05+.012); float a=ang-uT*.05; float cone=pow(.5+.5*cos(2.*(a-2.25)),7.)*1.15+pow(.5+.5*cos(2.*(a-.95)),16.)*.55+.10; return uTone*(env*.72+cone*brushed*(.86+.28*vn(vec3(length(n.xy)*3.,ang*160.,3.)))+.05)+env*.10; }
float bar(vec2 q, float a, float b, float w){ vec2 d=vec2(max(a-q.y,q.y-b),abs(q.x)-w); return length(max(d,0.))+min(max(d.x,d.y),0.); }
void main(){ vec2 q=(P-uB.xy)*vec2(1,-1)/uB.z; float px=1./uB.z, d=length(q), ang=atan(q.y,q.x); col=vec3(0); al=0.; if(d>1.35){ o=vec4(0); return; }
  float cw=mod(PI*.5-ang,2.*PI)/(2.*PI); // 从 12 点顺时针 0..1
  // 表落在背景上的影子
  al=(1.-smoothstep(.96,1.30,length(q-vec2(.05,-.07))))*.55*step(1.,d);
  if(d<.875){ lay(vec3(0),uDark*(1.-.35*smoothstep(.8,.2,d))); lay(vec3(0),.75*smoothstep(.70,.875,d)*(.5+.5*smoothstep(-.5,.5,dot(q/max(d,1e-3),vec2(-.7,.7))))+.25*smoothstep(.80,.875,d));
    // 走过的扇面
    float full=floor(uFill+1e-5), part=uFill-full; float head=mod(uFill,1.), back=mod(head-cw,1.); float on=(uFill>=1.?1.:step(cw,uFill)); float edge=exp(-back*9.)*step(.0001,uFill); vec3 tint=pow(uTone,vec3(.8)); float ring=smoothstep(.12,.20,d)*smoothstep(.735,.728,d); lay(tint*(.62+.55*edge),ring*(on*.40+edge*.34)*uSweep);
    // 刻度：每五格一根大的，投一点影子
    for(int k=0;k<2;k++){ float n=k==0?60.:12.; float id=floor(cw*n+.5)/n, a=PI*.5-id*2.*PI; vec2 u=vec2(cos(a),sin(a)); vec2 l=vec2(dot(q,vec2(u.y,-u.x)),dot(q,u)); bool quart=k==1&&mod(id*12.+.5,3.)<1.; float w=k==0?.0034:(quart?.017:.011), a0=k==0?.800:(quart?.665:.715), a1=.838; if(k==0&&mod(floor(cw*60.+.5),5.)<.5) continue;
      float s=bar(l-vec2(u.y,-u.x)*0.+vec2(dot(vec2(.010,-.014),vec2(u.y,-u.x)),dot(vec2(.010,-.014),u))*-1.,a0,a1,w); lay(vec3(0),smoothstep(.012,-.004,s)*.6); float x=bar(l,a0,a1,w); float slope=clamp(l.x/w,-1.,1.); vec3 nn=normalize(vec3(vec2(u.y,-u.x)*(abs(slope)>.35?sign(slope)*.75:0.),1.)); vec3 c=metal(nn,.35,a)+uTone*max(0.,dot(nn,KEY))*.62; lay(c,smoothstep(px,-px*.4,x)); }
    // 针：两个斜面，一明一暗；影子落在盘面上
    float h=PI*.5-uTurn*2.*PI; vec2 u=vec2(cos(h),sin(h)), r=vec2(u.y,-u.x); for(int k=0;k<2;k++){ vec2 z=k==0?q-vec2(.022,-.030):q; float y=dot(z,u), x=dot(z,r), w=y>0.?mix(.040,.0025,smoothstep(.10,.765,y))*smoothstep(-.02,.13,y)+.010*step(y,.13):.018+.02*smoothstep(-.10,-.19,y); float s=max(abs(x)-w,max(y-.775,-y-.20)); if(k==0) lay(vec3(0),smoothstep(.022,-.010,s)*.62); else { vec3 nn=normalize(vec3(r*sign(x)*.62,1.)); lay(metal(nn,.25,h)*1.05+pow(uTone,vec3(.7))*max(0.,dot(nn,KEY))*.95,smoothstep(px,-px*.4,s)); } }
    float hub=length(q); vec3 hn=normalize(vec3(q/.055*.8,.7)); lay(metal(hn,.2,ang)+uTone*max(0.,dot(hn,KEY))*.5,smoothstep(.055+px,.055-px,hub));
    // 日子的窗：滚筒，字印在筒面上
    if(uWin>.001){ vec2 b=vec2(.455,.275)*vec2(1.,uWin), z=q; vec2 dd=abs(z)-b+.05*uWin; float bx=length(max(dd,0.))+min(max(dd.x,dd.y),0.)-.05*uWin; lay(vec3(0),smoothstep(.10,-.02,bx-.02)*.7*uWin); vec2 gn=normalize(max(dd,1e-4)*sign(z)); vec3 fn=normalize(vec3(gn*clamp((bx-.017)/.017,-1.,1.)*.9,.75)); lay(metal(fn,.45,ang)+uTone*max(0.,dot(fn,KEY))*.35,smoothstep(.034+px,.034-px,bx));
      float a=asin(clamp(z.y/.36,-1.,1.)), row=uDay-a/1.24; vec2 uv=vec2(z.x/.88+.5,fract(row+.5)); float id=floor(row+.5); vec3 c=vec3(.020,.023,.028); float ink=0.; if(id>=0.&&id<8.) ink=texture(uDig,vec2(uv.x,(id+uv.y)/8.)).r; c=mix(c,vec3(.93,.90,.84),ink); float seam_=smoothstep(.012,.0,abs(uv.y-.0))+smoothstep(.988,1.,uv.y); c*=1.-.5*seam_; float lit=pow(max(0.,cos(a-.35)),1.5); c=c*(.18+.95*lit)+vec3(1.,.93,.82)*pow(max(0.,cos(a-.62)),40.)*.045; c*=1.-.65*smoothstep(-.05,0.,bx); lay(c,smoothstep(px,-px,bx)); }
    // 玻璃
    float g=smoothstep(.0,.02,dot(q,vec2(.6,.8))-.20-.02*sin(uT*.7))*smoothstep(.36,.34,dot(q,vec2(.6,.8))-.02*sin(uT*.7)); lay(vec3(1.,.97,.92),(g*.045+.12*pow(d/.875,14.)*smoothstep(-.2,.9,dot(q,vec2(-.7,.7))))*(1.-.6*uWin)); }
  // 表圈：内圈一道斜坡，外圈鼓起来
  if(d>.86){ float f=(d-.945)/.055; vec2 u=q/d; vec3 n=d<.888?normalize(vec3(-u*.9,.65)):normalize(vec3(u*clamp(f,-1.,1.)*.92,.62)); vec3 c=metal(n,d<.888?.35:.95,ang); c*=1.-.55*exp(-sq((d-.888)/.006)); lay(c,smoothstep(1.+px,1.-px,d)*smoothstep(.862-px,.862+px,d)); }
  o=vec4(film(col*1.0)*al,al)*uShow; }`;
const eye = [1, 0, 0, 0, 1, 0, 0, 0, 1],
  mul = (a, b) => {
    const m = new Float32Array(9);
    for (let c = 0; c < 3; c++)
      for (let r = 0; r < 3; r++)
        m[c * 3 + r] = a[r] * b[c * 3] + a[3 + r] * b[c * 3 + 1] + a[6 + r] * b[c * 3 + 2];
    return m;
  };
const about = (i, v) => {
  const s = Math.sin(v),
    c = Math.cos(v);
  return i === 0
    ? [1, 0, 0, 0, c, s, 0, -s, c]
    : i === 1
      ? [c, 0, -s, 0, 1, 0, s, 0, c]
      : [c, s, 0, -s, c, 0, 0, 0, 1];
};
/** 姿态：先绕 x，再绕 y，最后绕 z，弧度。 */
export const pose = (x = 0, y = 0, z = 0) => mul(about(2, z), mul(about(1, y), about(0, x)));
const SOURCE = {
  wall: WALL,
  golf: GOLF,
  basket: BASKET,
  tennis: TENNIS,
  whale: WHALE,
  person: PERSON,
  grip: GRIP,
  blast: BLAST,
  soft: SOFT,
  watch: WATCH,
};
/** 往 S（stage.js 的舞台）上加东西。 */
export function props(S) {
  const gl = S.gl,
    programs = {},
    vao = gl.createVertexArray();
  let copy, copyTo, digits;
  const build = (name) => {
    const p = gl.createProgram();
    for (const [t, s] of [
      [gl.VERTEX_SHADER, VERT],
      [gl.FRAGMENT_SHADER, SOURCE[name]],
    ]) {
      const h = gl.createShader(t);
      gl.shaderSource(h, s);
      gl.compileShader(h);
      if (!gl.getShaderParameter(h, gl.COMPILE_STATUS))
        throw new Error(`${name}: ${gl.getShaderInfoLog(h)}`);
      gl.attachShader(p, h);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS))
      throw new Error(`${name}: ${gl.getProgramInfoLog(p)}`);
    const at = {};
    for (let i = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) - 1; i >= 0; i--) {
      const u = gl.getActiveUniform(p, i);
      at[u.name.replace("[0]", "")] = [gl.getUniformLocation(p, u.name), u.type];
    }
    return { p, at };
  };
  const put = (name, values, { add = false, box } = {}) => {
    const g = (programs[name] ??= build(name));
    gl.useProgram(g.p);
    for (const k in values) {
      const a = g.at[k];
      if (!a) continue;
      const [l, type] = a,
        v = values[k];
      if (type === gl.FLOAT) gl.uniform1fv(l, typeof v === "number" ? [v] : v);
      else if (type === gl.FLOAT_VEC2) gl.uniform2fv(l, v);
      else if (type === gl.FLOAT_VEC3) gl.uniform3fv(l, v);
      else if (type === gl.FLOAT_VEC4) gl.uniform4fv(l, v);
      else if (type === gl.FLOAT_MAT3) gl.uniformMatrix3fv(l, false, v);
      else gl.uniform1i(l, v);
    }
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
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.disable(gl.SCISSOR_TEST);
    gl.bindVertexArray(null);
  };
  const solid =
    (name, bx, by) =>
    ({ x, y, r, m = eye, wall = [0, 0, 0], gain = 1, alpha = 1, t = 0, k = [0, 0, 0, 0] }) =>
      put(
        name,
        { uB: [x, y, r], uWall: wall, uM: m, uGain: gain, uA: alpha, uT: t, uK: k },
        { box: [x - r * bx, y - r * by, x + r * bx, y + r * by] },
      );
  return {
    /** 画表以前先等它：窗里的数字要画进贴图，字体得先到。 */
    faces: () =>
      Promise.allSettled([
        document.fonts.load('700 236px "AQ B612"', "0123456789"),
        document.fonts.load('900 104px "Noto Sans SC"', "天"),
      ]),
    /** 背景墙。color 线性的底色；earth {x, y, r, d} 旁边的网格按 d 真的弯；shadows [[x, y, r, 多深], …]；zoom 世界放大了多少倍；far 弯到离球心多远为止；layer 墙在球后面多远。 */
    wall({
      color,
      earth,
      shadows = [],
      zoom = 1,
      grid = 1,
      gain = 1,
      lit = 1,
      layer = 420,
      far = 1500,
      bent = 1,
      go = [0, 0],
    }) {
      const u = Math.min(0.999, hole() / earth.d),
        edge = (earth.r * EDGE * u) / seen(u),
        bend = new Float32Array(64),
        s = new Float32Array(16);
      for (let i = 0; i < 64; i++) {
        const p = earth.r + (far - earth.r) * (i / 63) ** 2,
          a = u < 1e-5 ? 0 : deflect(Math.min(0.999, edge / p)),
          fade = 1 - (i / 63) ** 4;
        bend[i] = p - layer * Math.tan(Math.min(1.25, a)) * fade;
      }
      shadows.slice(0, 4).forEach((v, i) => s.set(v, i * 4));
      put("wall", {
        uCol: color,
        uE: [earth.x, earth.y, earth.r],
        uShade: s,
        uBend: bend,
        uFar: far,
        uZoom: zoom,
        uGrid: grid,
        uGain: gain,
        uLit: lit,
        uBent: bent,
        uGo: go,
      });
    },
    golf: solid("golf", 1.05, 1.05),
    basket: solid("basket", 1.05, 1.05),
    tennis: solid("tennis", 1.06, 1.06),
    /** 镊子和米。r 是一个单位多少像素（米长 0.88 个单位），(x, y) 是镊子尖；open 张开多少；grain、steel 要不要画。 */
    grip: ({ open = 0, grain = true, steel = true, ...p }) =>
      solid("grip", 2.6, 2.2)({ ...p, k: [open, grain ? 1 : 0, steel ? 1 : 0, 0] }),
    /** 撞击。ball {x, y, r, d}，hit 撞在哪个方向（x 右、y 上、z 朝观众），front 冲击环离撞点多少弧度，tau 过了多久。 */
    blast({ ball, hit = [0, 1, 0], front, tau, gain = 1, pillar = 1 }) {
      const u = hole() / ball.d,
        tab = new Float32Array(64),
        l = Math.hypot(...hit);
      for (let i = 0; i < 64; i++) tab[i] = fall(1 - (1 - i / 63) ** 2, u);
      put(
        "blast",
        {
          uB: [ball.x, ball.y, ball.r],
          uHit: hit.map((v) => v / l),
          uTab: tab,
          uFront: front,
          uTau: tau,
          uGain: gain,
          uPillar: pillar,
        },
        { add: true },
      );
    },
    /** 已经画好的都失焦，radius 像素。 */
    soft(radius) {
      if (radius < 0.7) return;
      const from = gl.getParameter(gl.DRAW_FRAMEBUFFER_BINDING);
      if (!copy) {
        copy = gl.createTexture();
        gl.activeTexture(gl.TEXTURE10);
        gl.bindTexture(gl.TEXTURE_2D, copy);
        gl.texStorage2D(gl.TEXTURE_2D, 7, gl.RGBA8, W, H);
        for (const [k, v] of [
          [gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR],
          [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
          [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
          [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
        ])
          gl.texParameteri(gl.TEXTURE_2D, k, v);
        copyTo = gl.createFramebuffer();
        gl.bindFramebuffer(gl.FRAMEBUFFER, copyTo);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, copy, 0);
      }
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, from);
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, copyTo);
      gl.blitFramebuffer(0, 0, W, H, 0, 0, W, H, gl.COLOR_BUFFER_BIT, gl.NEAREST);
      gl.activeTexture(gl.TEXTURE10);
      gl.bindTexture(gl.TEXTURE_2D, copy);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.bindFramebuffer(gl.FRAMEBUFFER, from);
      put("soft", { uTex: 10, uR: radius });
    },
    /** 表。r 是外圈半径，盘面占 0.86；turn 针转了几圈；fill 扇面几圈；day 窗里的数（可以停在两个数中间）；open 窗开了几成；tone 金属的颜色（线性）。盘面后面的东西先画好。 */
    watch({
      x,
      y,
      r,
      turn,
      fill = 0,
      sweep = 1,
      open = 0,
      day = 0,
      tone,
      dark = 0.45,
      show = 1,
      t = 0,
    }) {
      if (!digits) {
        const c = document.createElement("canvas");
        c.width = 512;
        c.height = 2048;
        const g = c.getContext("2d");
        g.fillStyle = "#000";
        g.fillRect(0, 0, 512, 2048);
        g.fillStyle = "#fff";
        g.textBaseline = "alphabetic";
        for (let i = 0; i < 8; i++) {
          g.font = `700 236px "AQ B612"`;
          g.textAlign = "center";
          g.fillText(String(i), 196, i * 256 + 214);
          g.font = `900 104px "Noto Sans SC"`;
          g.fillText("天", 366, i * 256 + 206);
        }
        digits = gl.createTexture();
        gl.activeTexture(gl.TEXTURE11);
        gl.bindTexture(gl.TEXTURE_2D, digits);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
        gl.generateMipmap(gl.TEXTURE_2D);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      }
      put(
        "watch",
        {
          uB: [x, y, r],
          uTone: tone,
          uTurn: turn,
          uFill: fill,
          uSweep: sweep,
          uWin: open,
          uDay: day,
          uDark: dark,
          uShow: show,
          uT: t,
          uDig: 11,
        },
        { box: [x - r * 1.35, y - r * 1.35, x + r * 1.35, y + r * 1.35] },
      );
    },
    /** r 是半长：蓝鲸从头到尾 2r。 */
    whale: solid("whale", 1.12, 0.55),
    person: solid("person", 0.45, 1.03),
  };
}
