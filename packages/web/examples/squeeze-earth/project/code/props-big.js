// 道具：体重秤、海报墙、谷神星和火卫一、雪山、原子的雾和小球、天平、铁塔、小人。画在 stage 的同一张画布里，光晕和暗角一起算。
// 只在 S.begin() 和 S.end() 之间用。全是参数的函数，没有时钟。坐标和 stage 一样：1920×1080，y 向下。
import { lerp, random } from "./motion.js";

const W = 1920,
  H = 1080;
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
float sat(float x){ return clamp(x,0.,1.); }
// 棚里的样子：左上一块大柔光箱，右边一条冷的窄灯，头顶一条，脚下一点回光。room 1 是黑棚，0 是白棚。rough 把边糊开
uniform float uRoom;
vec3 studio(vec3 d, float rough){ float w=.05+rough*.75; 
  vec3 k=normalize(vec3(-.62,.55,.56)); vec3 r=normalize(cross(vec3(0,1,0),k)), u=cross(k,r); vec2 q=vec2(dot(d,r),dot(d,u)); float key=step(0.,dot(d,k))*smoothstep(.34+w,.34-w*.5,abs(q.x))*smoothstep(.46+w,.46-w*.5,abs(q.y));
  float strip=smoothstep(.10+w,.0,abs(d.x-.90))*smoothstep(1.,.2,abs(d.y)), top=smoothstep(.12+w,0.,abs(d.y-.93))*.6, foot=smoothstep(-.1,-1.,d.y);
  vec3 dark=vec3(.020,.026,.036)+vec3(1.,.93,.82)*key*(1.75/(1.+rough*1.1))+vec3(.40,.62,.90)*strip*.55+vec3(.75,.85,1.)*top*.55+vec3(.10,.10,.11)*foot*.5+vec3(.085,.11,.15)*smoothstep(-.5,.9,d.y);
  vec3 light=vec3(.80,.78,.73)*(.62+.38*d.y)+vec3(1.,.98,.94)*key*.9-vec3(.62,.58,.52)*smoothstep(.30+w,.0,abs(d.x-.45))*.95-vec3(.30)*smoothstep(-.05,-.6,d.y);
  return mix(max(light,vec3(.03)),dark,uRoom); }
`;

// ── 体重秤 ──
const DIAL =
  LIB +
  /* glsl */ `
uniform sampler2D uInk, uCrack; uniform vec3 uB; uniform float uTurn, uNeedle, uSweep, uGrow, uT, uLit, uBody; uniform vec2 uHit; out vec4 o;
float over(float f, float h, float s){ float a=max(f-h,-s), b=min(f+h,s); return sat(max(0.,b-a)/max(2.*min(h,s),1e-5))*min(1.,h/max(s,1e-5)); }
void main(){ vec2 e=(P-uB.xy)/uB.z; float d=length(e), px=1./uB.z; vec3 c;
  vec2 L=normalize(vec2(-.72,-.69)); float fall=exp(-pow(length(e-L*.55)/1.12,2.)*1.1);
  // 秤身：黑漆的铸铁，细颗粒，一圈压进去的槽
  float grit=vn(vec3(P*.55,1.))*.5+vn(vec3(P*.23,4.))*.5; vec3 body=vec3(.030,.036,.045)*(.55+1.0*grit)*(.3+1.8*exp(-pow(length(e-L*1.15)/.9,2.)));
  float sh=smoothstep(1.32,.96,length(e-vec2(.075,.095))); body*=1.-.85*sh; c=body*uBody;
  c+=vec3(.30,.36,.44)*uBody*exp(-pow((d-1.115)/.006,2.))*.35*sat(.35-dot(normalize(e),L)); 
  if(d<1.03){ float cs=cos(uTurn), sn=sin(uTurn); vec2 f=vec2(e.x*cs+e.y*sn,-e.x*sn+e.y*cs), uv=f*.5/.92+.5;
    // 盘面：微微下凹的米白搪瓷
    float lit=mix(.075,1.,fall); vec3 paper=vec3(.925,.885,.80)*(.985+.03*vn(vec3(f*160.,2.)));
    // 碎了的地方，一片一片歪着：刻度错开，亮暗也不一样
    vec4 shard=texture(uCrack,uv); float gone=smoothstep(shard.g-.02,shard.g-.05,1.-uGrow), split=uGrow>0.?smoothstep(uGrow*1.75,uGrow*1.75-.12,length(f-uHit))*step(.02,shard.b)*smoothstep(1.25,.25,length(f-uHit)):0.; float lean=(shard.b-.5)*split; uv+=vec2(cos(shard.b*40.),sin(shard.b*40.))*.011*abs(lean)*2.;
    vec4 ink=texture(uInk,uv); vec3 face=mix(paper,vec3(.055,.06,.07),ink.r); face=mix(face,vec3(1.35,.30,.10),ink.g);
    float inner=smoothstep(.905,.60,length(e-L*-.050)); vec3 shade=face*lit*mix(.34,1.,inner);
    // 指针的影子，再是指针
    float na=uNeedle, sw=uSweep*.5; 
    for(int k=0;k<2;k++){ vec2 g=k==0?e-vec2(.030,.040):e; float gd=length(g), ga=atan(g.x,-g.y)-na; ga=mod(ga+PI,2.*PI)-PI; float tail=mod(ga+2.*PI,2.*PI)-PI; 
      float hw=mix(.026,.0055,sat(gd/.80)), soft=k==0?.016:px*1.1; float along=smoothstep(.80+soft,.80-soft,gd), alongT=smoothstep(.235+soft,.235-soft,gd), hh=hw/max(gd,.02);
      float m=sw>hh*.25?over(ga,hh+soft/max(gd,.05)*.5,sw+hh):smoothstep(hw+soft,hw-soft,abs(gd*sin(ga)))*step(cos(ga),2.)*step(0.,cos(ga)); float mt=sw>hh*.25?over(tail,.05/max(gd,.03)*.5,sw+hh):smoothstep(.030+soft,.030-soft,abs(gd*sin(ga)))*step(cos(ga),0.);
      float cov=max(m*along,mt*alongT); if(k==0) shade*=1.-.62*cov; else { float edge=clamp(gd*sin(ga)/max(hw,1e-4),-1.,1.); float dirl=dot(vec2(cos(na),sin(na)),L)*edge; shade=mix(shade,vec3(1.,.235,.085)*(.42+.62*lit)*(1.+.42*dirl)+vec3(1.,.8,.7)*.10*sat(dirl),cov); } }
    float hs=length(e-vec2(.022,.028)); shade*=1.-.55*smoothstep(.135,.085,hs)*step(.095,d);
    if(d<.10){ float z=sqrt(max(0.,1.-pow(d/.10,2.))); vec3 n=normalize(vec3(e.x/.10,-e.y/.10,z*.9+.35)); shade=mix(shade,studio(reflect(vec3(0,0,-1),n),.25)*.95+.02,smoothstep(.10,.10-px*2.,d)); }
    // 玻璃：一片斜着的柔光；裂纹一边亮一边暗
    float win=smoothstep(.0,.05,e.x*.82-e.y*.57+.62)*smoothstep(.30,.22,e.x*.82-e.y*.57+.62)+.55*smoothstep(.0,.03,e.x*.82-e.y*.57+.26)*smoothstep(.10,.06,e.x*.82-e.y*.57+.26); shade+=vec3(.80,.90,1.)*win*.055*smoothstep(.90,.5,d)*(1.-.5*ink.r);
    if(uGrow>0.){ shade*=1.+.34*lean; float glint=smoothstep(.40,.5,lean)*split; shade+=vec3(.75,.86,1.)*glint*.16*lit;
      // 裂口：一边亮、一边投下细影，撞的那一点碎成白霜
      vec2 cu=f*.5/.92+.5; vec4 k2=texture(uCrack,cu+vec2(.0016,.0022)); float on=shard.r*gone, on2=k2.r*smoothstep(k2.g-.02,k2.g-.05,1.-uGrow); shade*=1.-.55*on2; float side=.35+.9*vn(vec3(e*13.,3.)); shade=mix(shade,vec3(.97,.985,1.)*(.35+.75*lit)*side,on*.88);
      float hd=length(f-uHit); shade=mix(shade,vec3(.95,.97,1.)*(.5+.6*lit),smoothstep(.085,.0,hd+.05*(vn(vec3(f*60.,9.))-.5))*min(1.,uGrow*8.)*.8); }
    // 镀铬的圈
    float rr=(d-.955)/.052; if(abs(rr)<1.){ vec2 u=normalize(e); float z=sqrt(max(0.,1.-rr*rr)); vec3 n=normalize(vec3(u.x*rr,-u.y*rr,z)); vec3 m=studio(reflect(vec3(0,0,-1),n),.12); m+=studio(normalize(vec3(u.x*.5+rr*u.x,-u.y*.5-rr*u.y,.6)),.5)*.35; shade=mix(shade,m*.95,smoothstep(1.,1.-px*30.,abs(rr))); }
    else if(d>.95) shade=c; else shade*=mix(.45,1.,smoothstep(.903,.885,d));
    c=mix(c,shade,smoothstep(1.007,1.007-px*2.,d)); }
  o=vec4(c*uLit,1); }`;

// ── 海报墙：一块颜色，左上打来的光，球在上面投一团软影 ──
const WALL =
  LIB +
  /* glsl */ `
uniform vec3 uCol, uB; uniform float uShadow, uT, uRay; uniform vec2 uFrom; out vec4 o;
void main(){ vec2 p=P; float d=length((p-vec2(330.,120.))/vec2(1750.,1250.)); vec3 c=uCol*(1.45*exp(-d*d*1.7)+.26); c*=1.+.05*(vn(vec3(p*.012,1.))-.5);
  vec2 s=p-uB.xy-vec2(.34,.36)*uB.z; float k=length(s*vec2(.94,1.))/uB.z; c*=1.-uShadow*.80*smoothstep(1.42,.62,k);
  // 世界往外长的时候，墙上的光丝从正中往外甩
  if(uRay>0.){ vec2 q=p-uFrom; float a=atan(q.y,q.x), r=length(q); float n=pow(vn(vec3(cos(a)*60.,sin(a)*60.,floor(uT*2.5)*7.+r*.0016)),6.)*3.; c+=(uCol*2.2+.10)*n*uRay*smoothstep(250.,900.,r); }
  o=vec4(c,1); }`;

// ── 小天体：烤一张起伏图（xy 是坡度，z 是明暗，w 是高低），再画 ──
const CRATER = /* glsl */ `
float layer(vec3 p, float f, float want, float seed){ vec3 q=p*f+.16*(vec3(vn(p*f*2.7),vn(p*f*2.7+3.),vn(p*f*2.7+8.))-.5); ivec3 b=ivec3(floor(q-.5)); float h=0.;
  for(int i=0;i<8;i++){ ivec3 c=b+ivec3(i&1,(i>>1)&1,(i>>2)&1); vec3 a=hash3(c+int(seed)*131), e=hash3(c.zxy+int(seed)*57+500); if(e.x>want) continue;
    float R=.07+.37*pow(e.y,2.6); vec3 ce=vec3(c)+.28+.44*a; float x=length(q-ce)/R; if(x>1.9) continue;
    float bowl=x<1.?(max(x*x,.12)-1.)*.80:0.; h+=(bowl+.34*exp(-pow((x-1.02)/.17,2.))+.10*max(0.,1.9-x)*step(1.,x))*R/f*mix(1.,.45,e.z); }
  return h; }
float dent(vec3 p, vec3 c, float r, float k){ float x=acos(clamp(dot(p,normalize(c)),-1.,1.))/r; if(x>2.2) return 0.; return ((x<1.?(max(x*x,.25)-1.)*.9:0.)+.30*exp(-pow((x-1.03)/.16,2.)))*r*k; }`;
const ROCK_BAKE =
  LIB +
  CRATER +
  /* glsl */ `
uniform float uKind; out vec4 o;
float height(vec3 p){ float h=layer(p,3.2,.55,11.+uKind)*.55+layer(p,7.,.62,12.+uKind)*.8+layer(p,15.,.72,13.+uKind)+layer(p,31.,.8,14.+uKind)+layer(p,64.,.8,15.)+(fbm(p*7.)-.5)*.05+(fbm(p*30.)-.5)*.018;
  if(uKind>.5){ h+=dent(p,vec3(-.55,.12,.83),.52,.42)+dent(p,vec3(.35,-.5,.8),.20,.4)+dent(p,vec3(.42,.52,.74),.15,.4); float g=dot(p,normalize(vec3(.35,.90,.1))); h+=.0022*sin(g*64.+5.*vn(p*4.))*smoothstep(.25,.7,vn(p*3.+2.))*2.; }
  else h+=dent(p,vec3(-.42,.34,.84),.085,.5)+dent(p,vec3(-.35,-.42,.84),.17,.3); return h; }
void main(){ vec2 u=gl_FragCoord.xy/vec2(1536.,768.); float lon=(u.x-.5)*2.*PI, lat=(u.y-.5)*PI; vec3 p=vec3(sin(lon)*cos(lat),sin(lat),cos(lon)*cos(lat)), e=vec3(cos(lon),0,-sin(lon)), n=cross(p,e); float E=.0030, h=height(p); vec2 s=vec2(height(normalize(p+e*E))-h,height(normalize(p+n*E))-h)/E;
  float a=.42+.26*(fbm(p*5.)-.5)+.20*(fbm(p*38.)-.5); if(uKind<.5){ float x=acos(dot(p,normalize(vec3(-.42,.34,.84)))); a+=.50*smoothstep(.030,.008,x)+.22*exp(-x*13.)*(.5+vn(p*30.)); }
  o=vec4(sat(s.x*.4+.5),sat(s.y*.4+.5),sat(a),sat(h*1.6+.5)); }`;
const ROCK =
  LIB +
  /* glsl */ `
uniform sampler2D uMap; uniform vec3 uB, uSun, uTint, uShape; uniform float uTurn, uTilt, uGain, uLump, uShine; out vec4 o;
vec3 back(vec3 p){ float c=cos(uTilt), s=sin(uTilt); p.xy=vec2(p.x*c+p.y*s,-p.x*s+p.y*c); c=cos(uTurn); s=sin(uTurn); return vec3(p.x*c-p.z*s,p.y,p.x*s+p.z*c); }
vec2 uvOf(vec3 b){ return vec2(atan(b.x,b.z)/(2.*PI)+.5,asin(clamp(b.y,-1.,1.))/PI+.5); }
float size(vec3 b){ float r=1./length(b/uShape); return r*(1.+uLump*(vn(b*1.7+4.)-.5)+uLump*.45*(vn(b*4.1+2.)-.5)+uLump*.62*(textureLod(uMap,uvOf(b),2.).w-.5)); }
float F(vec3 b){ float l=length(b); return l-size(b/l); }
void main(){ vec2 e=(P-uB.xy)*vec2(1,-1)/uB.z; float px=1./uB.z; if(length(e)>1.45){ o=vec4(0); return; }
  float z=1.45, best=9.; vec3 b; bool hit=false; if(uLump>0.){ for(int i=0;i<46;i++){ b=back(vec3(e,z)); float f=F(b); best=min(best,f); if(f<.0025){ hit=true; break; } z-=max(f*.62,.004); if(z<-1.2) break; } }
  else { float d=length(e); best=d-1.; vec2 q=e*min(1.,.9985/max(d,1e-4)); z=sqrt(max(0.,1.-dot(q,q))); b=back(vec3(q,z)); hit=d<1.+px; }
  float cover=uLump>0.?(hit?1.:smoothstep(px*1.6,0.,best)):sat(.5-best*uB.z); if(cover<=0.){ o=vec4(0); return; }
  vec3 n=normalize(b), g=n; if(uLump>0.){ vec2 k=vec2(.02,0.); g=normalize(vec3(F(b+k.xyy)-F(b-k.xyy),F(b+k.yxy)-F(b-k.yxy),F(b+k.yyx)-F(b-k.yyx))); }
  vec4 t=textureLod(uMap,uvOf(n),max(0.,log2(1536./6.283*px))); vec3 be=normalize(vec3(n.z,0,-n.x)), bn=cross(n,be); vec2 s=(t.xy-.5)/.4*1.5; vec3 N=normalize(g-be*s.x-bn*s.y), S=back(normalize(uSun)), V=back(vec3(0,0,1)); 
  float m0=max(0.,dot(N,S))*smoothstep(-.05,.14,dot(g,S)), mu=max(.05,dot(g,V)); float l=m0/(m0+mu*.7+.12)*1.85; vec3 c=uTint*t.z*l*vec3(1.,.96,.89)*uGain+uTint*t.z*vec3(.35,.55,.95)*uShine*(.35+.65*max(0.,dot(N,back(normalize(vec3(.8,-.1,.5))))));
  o=vec4(c*cover,cover); }`;

// ── 雪山：先烤高低，再烤坡度、影子，最后把一张网顶起来 ──
const PEAK_H =
  LIB +
  /* glsl */ `
out vec4 o; float rid(vec3 p){ float a=1.-abs(vn(p)*2.-1.); return a*a; }
void main(){ vec2 u=gl_FragCoord.xy/1024.*vec2(5.2,3.)-vec2(2.6,1.5); vec2 w=u+.16*(vec2(vn(vec3(u*2.3,1.)),vn(vec3(u*2.3,5.)))-.5)+.05*(vec2(vn(vec3(u*7.,1.)),vn(vec3(u*7.,5.)))-.5); w-=.16*(vec2(vn(vec3(0,0,1.)),vn(vec3(0,0,5.)))-.5); float r=length(u);
  float d=max(max(dot(w,normalize(vec2(-.86,.50))),dot(w,normalize(vec2(.80,.62)))),dot(w,normalize(vec2(.05,-1.)))); d=max(d,0.); d=max(d,r*.52);
  float far=smoothstep(0.,.55,r), rib=rid(vec3(w*3.1,2.))*.5+rid(vec3(w*6.7,4.))*.27+rid(vec3(w*14.,7.))*.13+rid(vec3(w*29.,9.))*.036+rid(vec3(w*60.,3.))*.012;
  float h=1.-1.42*pow(d,.90)+(rib-.42)*mix(.05,.34,far); float low=.06+.44*(rid(vec3(w*1.5,6.))*.55+rib*.45)*(.5+.7*vn(vec3(u*1.2,8.)))-.10*smoothstep(.2,1.4,u.y)-.03*r; float k=.10; float m=sat(.5+.5*(h-low)/k); h=mix(low,h,m)+k*m*(1.-m); h=min(h,1.-.30*smoothstep(0.,.03,r)*min(r,.06));
  h=clamp(h/1.25,0.,.9999); float a=floor(h*255.)/255.; o=vec4(a,(h-a)*255.,0,1); }`;
const PEAK_S =
  LIB +
  /* glsl */ `
uniform sampler2D uMap; out vec4 o; float at(ivec2 q){ vec4 t=texelFetch(uMap,clamp(q,ivec2(0),ivec2(1023)),0); return (t.r+t.g/255.)*1.25; }
void main(){ ivec2 q=ivec2(gl_FragCoord.xy); float h=at(q); vec2 sz=vec2(5.2,3.)/1024.; vec2 g=vec2(at(q+ivec2(1,0))-at(q-ivec2(1,0)),at(q+ivec2(0,1))-at(q-ivec2(0,1)))/(2.*sz); 
  // 光从左边低低地来
  vec3 L=normalize(vec3(-.80,.50,.42)); float sh=1.; for(int i=1;i<70;i++){ float t=float(i)*.013*(1.+float(i)*.02); vec2 a=vec2(q)+L.xz*t/sz; float up=h+L.y*t-at(ivec2(a)); sh=min(sh,sat(.5+up/(t*.10))); if(sh<=0.) break; }
  float ao=0.; for(int i=0;i<12;i++){ float a=float(i)*2.4; ao+=at(q+ivec2(vec2(cos(a),sin(a))*(4.+float(i)*2.4))); } ao=sat(.5+(h-ao/12.)*9.); o=vec4(clamp(g*.16+.5,0.,1.),sh,ao); }`;
const PEAK_V = /* glsl */ `#version 300 es
precision highp float; precision highp sampler2D; uniform sampler2D uMap; uniform vec4 uB; out vec2 vU; out float vH;
void main(){ int c=gl_VertexID%6, k=gl_VertexID/6, x=k%360, y=k/360; ivec2 q=ivec2(x,y)+ivec2(c==1||c==2||c==4?1:0,c==2||c==4||c==5?1:0); vec2 u=vec2(q)/vec2(360.,200.); vec4 t=texelFetch(uMap,min(ivec2(u*1024.),ivec2(1023)),0); float h=(t.r+t.g/255.)*1.25; vec3 p=vec3(u*vec2(5.2,3.)-vec2(2.6,1.5),h).xzy; vU=u; vH=h;
  float cs=cos(uB.w), sn=sin(uB.w); p.xz=vec2(p.x*cs+p.z*sn,-p.x*sn+p.z*cs); vec2 s=uB.xy+vec2(p.x,-p.y+p.z*.12)*uB.z; gl_Position=vec4(s/vec2(960.,-540.)+vec2(-1,1),-p.z*.3,1.); }`;
const PEAK_F =
  LIB +
  /* glsl */ `
uniform sampler2D uShade; uniform vec3 uCol; uniform vec4 uB; uniform float uShow; in vec2 vU; in float vH; out vec4 o;
void main(){ vec4 t=texture(uShade,vU); vec2 g=(t.xy-.5)/.16; vec2 w=vU*vec2(5.2,3.); float e1=fbm(vec3(w*34.,1.)); g+=5.5*(vec2(fbm(vec3(w*34.+vec2(.25,0.),1.)),fbm(vec3(w*34.+vec2(0.,.25),1.)))-e1); vec3 n=normalize(vec3(-g.x,1.,-g.y)), L=normalize(vec3(-.80,.50,.42)); float nz=fbm(vec3(w*13.,2.)), band=vn(vec3(w.x*2.,vH*26.+w.y*2.,4.));
  float snow=smoothstep(.36,.60,n.y+.34*(nz-.5)+.16*(vH-.4)); vec3 rock=mix(vec3(.085,.085,.095),vec3(.215,.20,.19),band)*(.45+1.1*e1), c=mix(rock,vec3(.88,.91,.95),snow);
  float d=max(0.,dot(n,L))*t.z; vec3 l=vec3(1.,.90,.76)*d*1.38+vec3(.20,.36,.62)*(.20+.34*max(0.,n.y))*t.w*1.3+vec3(.35,.5,.8)*.12*max(0.,n.x); c*=l; 
  vec2 p=P; float wd=length((p-vec2(330.,120.))/vec2(1750.,1250.)); vec3 wall=uCol*(1.45*exp(-wd*wd*1.7)+.26); float haze=smoothstep(.52,.03,vH); c=mix(c,wall*.85,haze*.97); float edge=smoothstep(0.,.10,vU.x)*smoothstep(1.,.90,vU.x); edge*=uShow; o=vec4(c*edge,edge); }`;

// 能平铺的云纹：r 是四层叠起来的，g 是单层的
// ── 原子 ──
// 一团电子的雾：越往外越淡，里面亮着的细点是“这一刻电子可能在这里”，一颗一颗地亮了又灭。
const CLOUD_V = /* glsl */ `#version 300 es
precision highp float; layout(location=0) in vec4 aB; layout(location=1) in vec4 aC; out vec2 vQ; flat out vec4 vC; flat out float vR;
void main(){ int k=gl_VertexID; vec2 c=vec2(k==1||k==2||k==4?1.:-1.,k==2||k==4||k==5?1.:-1.)*1.9; vQ=c; vC=aC; vR=max(aB.z,1.); gl_Position=vec4((aB.xy+c*aB.zw)/vec2(960.,-540.)+vec2(-1,1),0,1); }`;
// vC：第几团（每团长得不一样）、往核里收了几成、多深、多亮
const CLOUD_F =
  LIB +
  /* glsl */ `
in vec2 vQ; flat in vec4 vC; flat in float vR; uniform float uT, uOpen; out vec4 o;
float dots(vec2 q, float n, float s, float d){ vec2 g=q*n, c=floor(g); vec3 h=hash3(ivec3(c,int(s)+int(vC.x)*17)); vec2 e=g-c-(.25+.5*h.xy); float beat=.5+.5*sin(uT*(2.2+4.*h.z)+h.x*40.); float r=mix(.10,.17,h.y), px=n/vR; return smoothstep(r+px,r-px*.5,length(e))*step(h.z*.95+.05,d*1.25)*beat; }
void main(){ float open=uOpen>0.?smoothstep(uOpen+2.,uOpen-2.,length(P-vec2(960.,540.))):1.; vec2 q=vQ; float r=length(q), k=vC.y; if(r>1.9||open<=0.){ o=vec4(0); return; }
  float a=k*2.6*exp(-r)+uT*.05; q=mat2(cos(a),sin(a),-sin(a),cos(a))*q; vec3 f=vec3(q*1.25+vC.x*3.7,uT*.22+vC.x); vec2 w=q+.34*(vec2(vn(f),vn(f+19.))-.5); 
  float d=exp(-1.75*dot(w,w)); d*=.90+.20*vn(vec3(q*2.4+vC.x,uT*.3+5.)); float al=(1.-exp(-d*2.5))*smoothstep(1.9,1.25,r);
  float lit=.5+.5*clamp(dot(vQ,vec2(-.62,-.72))*.95+.12,-1.,1.); vec3 pale=vec3(.66,.81,.93), mid=vec3(.30,.54,.80), deep=mix(vec3(.24,.47,.74),vec3(.055,.165,.40),vC.z);
  vec3 c=mix(pale,mid,smoothstep(.15,.62,al)); c=mix(c,deep,smoothstep(.45,.93,al)*(1.05-.55*lit)); c=mix(c,vec3(.86,.95,1.),smoothstep(.55,1.,lit)*.34*(1.-.4*al));
  float p=dots(q,11.,3.,d)*.8+dots(q*mat2(.8,.6,-.6,.8),17.,8.,d)*.6; c=mix(c,vec3(.95,.99,1.),min(p,1.)*.62); c=mix(c,vec3(.90,.98,1.),vC.w); al*=open; o=vec4(c*al,al); }`;
// 往核里扎：雾里到处一样，看得见的只有迎面冲过来的细点，一层大的过去了，小的又长大。uRush 是冲得多快
const DIVE =
  LIB +
  /* glsl */ `
uniform vec2 uC; uniform vec4 uIn; uniform float uZoom, uT, uOpen, uShow, uHalo, uRush, uPaper, uWide; out vec4 o;
void main(){ vec2 p=P; vec3 c=vec3(.925,.905,.859)*(1.05-.16*length((p-vec2(600.,330.))/vec2(1500.,1000.))); float open=uOpen>0.?smoothstep(uOpen+2.,uOpen-2.,length(p-vec2(960.,540.))):1.; if(uIn.z>0.) open*=smoothstep(uIn.z+uIn.w,uIn.z,length(p-uIn.xy)); if(open<=0.){ o=vec4(0); return; }
  if(uShow>0.){ vec2 v=p-uC; float far=length(v), L=log2(max(1.,uZoom)); vec2 dir=v/max(far,1.); vec3 fog=mix(vec3(.60,.765,.905),vec3(.40,.61,.825),smoothstep(80.,1150.,far)); float soft=0., spark=0.;
    for(int i=0;i<7;i++){ float k=float(i)+fract(L), id=float(i)-floor(L), s=22.*exp2(k), w=smoothstep(0.,2.,k)*smoothstep(7.,5.2,k); float a=id*1.7; vec2 g=mat2(cos(a),sin(a),-sin(a),cos(a))*v/s, b=mat2(cos(a),sin(a),-sin(a),cos(a))*dir, z=floor(g+.5); vec3 h=hash3(ivec3(z,int(id)+90)); vec2 e=g-z-(h.xy-.5)*.4; soft+=w*(h.z-.5)*exp(-dot(e,e)*9.);
      float y=dot(e,b), r=mix(.030,.062,h.y); e-=b*clamp(y,-uRush*.26,uRush*.26); spark+=w*step(.35,h.z)*smoothstep(r+1./s,r*.4,length(e))*(.55+.45*sin(uT*5.+h.x*30.)); }
    fog*=1.+.16*soft; fog=mix(fog,vec3(.96,.99,1.),min(1.,spark)*.72); fog=mix(fog,vec3(1.,.975,.93),uHalo*exp(-far*far/uWide)); if(uPaper<.5){ o=vec4(fog,1.)*uShow*open; return; } c=mix(c,fog,uShow); }
  o=vec4(c*open,open); }`;

// ── 小球：红的是质子，灰的是中子；也能一颗一个颜色，见 paint ──
const BALL_V = /* glsl */ `#version 300 es
precision highp float; layout(location=0) in vec4 aB; layout(location=1) in vec4 aC; out vec2 vQ; out vec4 vC; flat out float vR, vM; flat out vec3 vB;
void main(){ float q=-aC.x-1.; vB=q>=0.?vec3(mod(q,64.),mod(floor(q/64.),64.),floor(q/4096.))/63.:mix(vec3(.42,.455,.50),vec3(.95,.215,.075),aC.x); int k=gl_VertexID; vec2 c=vec2(k==1||k==2||k==4?1.:-1.,k==2||k==4||k==5?1.:-1.); float m=aB.w+1.5; vQ=c*m/max(aB.w,.01); vR=aB.w; vM=aB.z; vC=aC; gl_Position=vec4((aB.xy+c*m)/vec2(960.,-540.)+vec2(-1,1),0,1); }`;
const BALL_F =
  LIB +
  /* glsl */ `
in vec2 vQ; in vec4 vC; flat in float vR, vM; flat in vec3 vB; uniform float uDark; out vec4 o;
void main(){ float d=length(vQ), cover=sat((1.-d)*vR+.5)*vC.a; if(cover<=0.){ o=vec4(0); return; } vec2 e=vQ*vec2(1,-1)*min(1.,.998/max(d,1e-4)); float z=sqrt(max(0.,1.-dot(e,e))); vec3 n=vec3(e,z), L=normalize(vec3(-.55,.66,.60));
  vec3 base=vB; float dif=max(0.,dot(n,L)*.82+.18), nl=pow(dif,1.15); vec3 amb=mix(vec3(.62,.60,.56),vec3(.10,.13,.19),uDark); float occ=mix(.30,1.,smoothstep(.0,.85,z)); occ*=vC.y;
  vec3 c=base*(amb*occ*(.62+.38*n.y)+vec3(1.25,1.17,1.04)*nl*mix(.92,1.,occ)*vC.y); vec3 r=reflect(vec3(0,0,-1),n); vec3 h=normalize(L+vec3(0,0,1)); float sp=pow(max(0.,dot(n,h)),64.); float sheen=smoothstep(.93,.985,dot(r,normalize(vec3(-.60,.62,.50)))); c+=vec3(1.,.97,.92)*(sheen*.38+sp*.16)*vC.y*(1.-vM); c+=mix(vec3(.6,.58,.54),vec3(.16,.24,.36),uDark)*pow(1.-z,3.2)*.42*vC.y; c*=1.+vC.z;
  o=vec4(min(c,vec3(1.))*cover,cover); }`;

// ── 三维零件：天平、方块、铁塔 ──
const CAM = /* glsl */ `
uniform vec4 uCam, uAt; uniform mat4 uM; uniform float uFlip;
vec4 view(vec3 q, out vec3 v){ float c=cos(uCam.x), s=sin(uCam.x); q=vec3(q.x*c+q.z*s,q.y,-q.x*s+q.z*c); c=cos(uCam.y); s=sin(uCam.y); q=vec3(q.x,q.y*c-q.z*s,q.y*s+q.z*c); v=q; float w=1.-q.z*uCam.z; vec2 p=vec2(q.x,-q.y*uFlip)*uAt.z/w+uAt.xy; return vec4((p/vec2(960.,-540.)+vec2(-1,1))*w,-q.z*.0004*w,w); }
vec3 turn(vec3 n){ float c=cos(uCam.x), s=sin(uCam.x); n=vec3(n.x*c+n.z*s,n.y,-n.x*s+n.z*c); c=cos(uCam.y); s=sin(uCam.y); return vec3(n.x,n.y*c-n.z*s,n.y*s+n.z*c); }`;
const PART_V = `#version 300 es
precision highp float; layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; out vec3 vN, vO, vV; out vec3 vG;${CAM}
void main(){ vec3 q=(uM*vec4(aP,1.)).xyz; vO=aP; vG=q; vN=turn(mat3(uM)*aN); gl_Position=view(q,vV); }`;
const PART_F =
  LIB +
  /* glsl */ `
in vec3 vN, vO, vV, vG; uniform float uKind, uGain; uniform vec4 uBlob, uWarm; out vec4 o;
void main(){ vec3 n=normalize(vN); if(!gl_FrontFacing) n=-n; float rough=.20, occ=1.; vec3 base=vec3(.74,.77,.80);
  if(uKind<.5){ float g=vn(vec3(vO.xy*vec2(.05,2.6),vO.z*2.6)); rough=.17+.22*g; base*=.90+.14*g; } // 车出来的钢
  else if(uKind<1.5){ float r=length(vO.xz); float g=vn(vec3(r*2.2,2.,1.))*.6+vn(vec3(r*.7,4.,1.))*.4; rough=.22+.25*g; n=normalize(n+vec3(.05*(g-.5))*vec3(1.,0.,1.)); base*=.88+.2*g; } // 盘子：一圈圈的车纹
  else if(uKind<2.5){ // 核物质：挤得没有缝的小球
    vec3 a=abs(vO), q=vO*.155; vec2 u=a.x>a.y&&a.x>a.z?q.zy:a.y>a.z?q.xz:q.xy; u.y/=.866; float row=floor(u.y), bs=9.; vec2 bc=vec2(0); for(int j=-1;j<=1;j++) for(int i=0;i<=1;i++){ float yy=row+float(j)+.5; vec2 cc=vec2(floor(u.x-.5*mod(row+float(j),2.))+float(i)+.5+.5*mod(row+float(j),2.)-0.,yy); vec2 dd=(u-cc)*vec2(1.,.866); if(dot(dd,dd)<bs){ bs=dot(dd,dd); bc=dd; } } float z=sqrt(max(0.,.30-bs)); vec3 T=normalize(cross(abs(n.y)>.8?vec3(0,0,1):vec3(0,1,0),n)), B=cross(n,T); vec3 m=normalize(n*z*1.6+T*bc.x+B*bc.y); occ=.25+.75*smoothstep(.29,.10,bs); vec3 L=normalize(vec3(-.55,.62,.56)); vec3 c=vec3(.33,.35,.38)*(max(0.,dot(m,L))*1.5*step(0.,dot(n,L)+.12)+.10)*occ+studio(reflect(vec3(0,0,-1),m),.35)*.20*occ; c+=vec3(.4,.6,.9)*.10*pow(1.-abs(n.z),2.); o=vec4(c*uGain,1); return; }
  if(uBlob.w>0.){ vec3 e=vG-uBlob.xyz; occ*=1.-.80*exp(-dot(e.xz,e.xz)/(uBlob.w*uBlob.w))*exp(-abs(e.y)/90.); }
  vec3 V=vec3(0,0,-1), r=reflect(V,n); vec3 c=base*studio(r,rough); c+=base*studio(n,1.)*.20; float F=pow(1.-max(0.,n.z),4.); c+=studio(r,rough*.6)*F*.35; c*=occ;
  if(uWarm.w>0.){ vec3 e=uWarm.xyz-vG; float d=length(e); c+=vec3(1.,.62,.26)*uWarm.w*(.25+.75*max(0.,dot(normalize(n),e/d)))/(1.+d*d/9000.)*base; }
  o=vec4(c*uGain,1); }`;
// 桁架：一根一根的方管
const BEAM_V = `#version 300 es
precision highp float; layout(location=0) in vec3 aA; layout(location=1) in vec3 aB; layout(location=2) in vec2 aW; out vec3 vN; out vec3 vG; out float vK; uniform vec3 uRise;${CAM}
const int I[36]=int[36](0,1,3,0,3,2, 5,4,6,5,6,7, 4,0,2,4,2,6, 1,5,7,1,7,3, 2,3,7,2,7,6, 4,5,1,4,1,0);
void main(){ int k=I[gl_VertexID], f=gl_VertexID/6; vec3 c=vec3(float(k&1),float((k>>1)&1),float((k>>2)&1))*2.-1.; vec3 d=normalize(aB-aA), u=normalize(cross(abs(d.y)>.9?vec3(1,0,0):vec3(0,1,0),d)), v=cross(d,u); vec3 q=mix(aA,aB,c.z*.5+.5)+(u*c.x+v*c.y)*aW.x*1.3+d*c.z*aW.x*.5; vec3 n=f==0?d*-1.:f==1?d:f==2?-u:f==3?u:f==4?v:-v; if(f==0) n=-d; 
  q.y=q.y*uRise.y+uRise.x; vG=q; vK=aW.y; vec3 vv; vN=turn((uM*vec4(n,0.)).xyz); gl_Position=view((uM*vec4(q,1.)).xyz,vv); }`;
const BEAM_F =
  LIB +
  /* glsl */ `
in vec3 vN, vG; in float vK; uniform vec4 uCam; uniform float uGain, uTall; uniform vec3 uHeat; out vec4 o;
void main(){ if(vG.y<0.) discard; vec3 n=normalize(vN); vec3 L=normalize(vec3(-.80,.42,.44)); float h=vG.y/uTall; vec3 base=vec3(.40,.445,.50); vec3 c=base*(vec3(.93,.97,1.)*max(0.,dot(n,L))*1.75*(.55+.6*h)+vec3(.30,.44,.70)*max(0.,dot(n,normalize(vec3(.92,.10,.25))))*.4+vec3(.030,.042,.062)*(1.+n.y)); c+=vec3(.90,.95,1.)*pow(max(0.,dot(reflect(vec3(0,0,-1),n),L)),18.)*.35;
  // 光从左边来：左边亮，右边沉进暗处
  float side=(vG.x*cos(uCam.x)+vG.z*sin(uCam.x))/(5.+56.*pow(1.-h,1.9)); c*=mix(2.1,.30,smoothstep(-1.,.55,side)); c*=mix(.42,1.,vK); c+=uHeat*exp(-vG.y/28.)*.5; o=vec4(c*uGain,1); }`;

// ── 地面：一条光线，下面是镜子一样的黑石 ──
const GROUND =
  LIB +
  /* glsl */ `
uniform float uY, uT, uHit, uMode, uGain; uniform vec2 uX; out vec4 o;
void main(){ vec2 p=P; float d=p.y-uY; if(uMode<.5){ o=vec4(vec3(.004,.006,.010),smoothstep(-.5,.5,d)); o.rgb*=o.a; return; }
  float fade=smoothstep(0.,190.,d); float side=exp(-pow((p.x-uX.x)/1050.,2.)); vec3 c=vec3(0); float k=0.;
  if(d>0.){ k=.40+.60*fade; float n=vn(vec3(p.x*.004,d*.05,1.)); c+=vec3(.16,.19,.25)*exp(-d/46.)*side*(.30+.7*n)*.55; }
  // 落地的一下，沿着地面往两边跑的亮
  float run=uT*2700., w=90.+uT*500.; float wave=exp(-pow((abs(p.x-uX.x)-run)/w,2.))*uHit; float line=exp(-abs(d)/1.15), glow=exp(-abs(d)/16.);
  c+=vec3(1.,.90,.74)*line*side*(.75+2.2*wave)+vec3(1.,.78,.52)*glow*side*(.10+.65*wave); c+=vec3(1.,.8,.55)*exp(-abs(d)/5.)*exp(-pow((p.x-uX.x)/120.,2.))*uHit*1.6*exp(-uT*9.);
  o=vec4(c*uGain,k); }`;

// ── 八十亿个小人 ──
const MEN_V = `#version 300 es
precision highp float; uniform float uTime, uSpan, uFall; uniform vec3 uPan, uHeap; uniform float uSize; out vec2 vQ; out float vL; flat out float vS;${CAM}
uint h1(uint x){ x^=x>>16u; x*=0x45d9f3bu; x^=x>>16u; x*=0x45d9f3bu; x^=x>>16u; return x; } float f(uint i,uint k){ return float(h1(i*13u+k*7919u)>>8u)/16777216.; }
void main(){ uint i=uint(gl_InstanceID); float u=(float(i)+.5)/uHeap.z, tl=uSpan*u, s=tl-uTime; vQ=vec2(9); vL=0.; vS=0.; gl_Position=vec4(2,2,2,1); if(s>uFall) return;
  float g=pow(u,.3333), rho=uHeap.x*g, a=f(i,1u)*6.2832, r=rho*sqrt(f(i,2u)); vec3 rest=vec3(cos(a)*r,uHeap.y*g*(1.-r/max(rho,1.))*(.90+.2*f(i,3u))+2.+uSize*.62+15.*pow(r/168.,2.),sin(a)*r); 
  float air=max(0.,s); vec3 q=uPan+rest; float vl=2050., gr=4200.; q.y+=vl*air-.5*gr*air*air*.30; float k=air/uFall; vec2 st=(vec2(f(i,4u)+f(i,5u),f(i,6u)+f(i,7u))-1.)*vec2(74.,60.); q.xz=mix(q.xz,uPan.xz+vec2(120.*k*k,0.)+st*(1.+.7*k),smoothstep(0.,.35,k));
  float back=max(0.,-s); q.y+=9.*abs(sin(back*26.))*exp(-back*9.); // 落下来弹一下
  vec3 vv; vec4 c=view(q,vv); int v=gl_VertexID; vec2 b=vec2(v==1||v==2||v==4?1.:-1.,v==2||v==4||v==5?1.:-1.); float an=(f(i,8u)-.5)*(1.9)+air*(f(i,9u)-.5)*18.; float z=uSize*(.80+.45*f(i,10u)); vec2 e=mat2(cos(an),sin(an),-sin(an),cos(an))*(b*vec2(.62,1.)*z); e.y*=mix(1.,1.35,step(.001,air)); c.xy+=e*uAt.z/vec2(960.,540.); vQ=b*vec2(.62,1.); c.z-=.00002*float(i%64u); gl_Position=c;
  vec3 nn=normalize(vec3(rest.x,uHeap.x*.75,rest.z)); vL=air>0.?.55+.55*f(i,12u):.16+.95*max(0.,dot(nn,normalize(vec3(-.70,.45,.62))))*(.62+.6*f(i,11u)); vS=air>0.?1.:0.; }`;
const MEN_F = `#version 300 es
precision highp float; in vec2 vQ; in float vL; flat in float vS; uniform float uGain; out vec4 o;
float cap(vec2 p, vec2 a, vec2 b, float r){ vec2 d=b-a; return length(p-a-d*clamp(dot(p-a,d)/dot(d,d),0.,1.))-r; }
void main(){ vec2 p=vec2(abs(vQ.x),vQ.y); float d=length(p-vec2(0.,.70))-.235; d=min(d,cap(p,vec2(0.,.28),vec2(0.,-.02),.215)); d=min(d,cap(p,vec2(.23,.28),vec2(.36,-.16),.085)); d=min(d,cap(p,vec2(.10,-.10),vec2(.15,-.84),.105)); float a=smoothstep(.06,-.06,d); if(a<.3) discard; vec3 c=mix(vec3(.20,.24,.30),vec3(.88,.92,.97),clamp(vL,0.,1.)); o=vec4(c*(vL*(1.-.45*smoothstep(-.09,.0,d)))*uGain,a); }`;

const mul = (a, b) => {
  const o = new Float32Array(16);
  for (let c = 0; c < 4; c++)
    for (let r = 0; r < 4; r++) {
      let s = 0;
      for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k];
      o[c * 4 + r] = s;
    }
  return o;
};
const move = (x, y, z) => new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1]);
const spinZ = (a) =>
  new Float32Array([
    Math.cos(a),
    Math.sin(a),
    0,
    0,
    -Math.sin(a),
    Math.cos(a),
    0,
    0,
    0,
    0,
    1,
    0,
    0,
    0,
    0,
    1,
  ]);
const spinY = (a) =>
  new Float32Array([
    Math.cos(a),
    0,
    -Math.sin(a),
    0,
    0,
    1,
    0,
    0,
    Math.sin(a),
    0,
    Math.cos(a),
    0,
    0,
    0,
    0,
    1,
  ]);
const ONE = move(0, 0, 0);

// ── 零件的网格 ──
/** 车出来的形状：profile 是 [半径, 高] 的折线，从下到上走外面。 */
function lathe(profile, n = 72, out = []) {
  const put = (r, y, a, nr, ny) =>
    out.push(Math.cos(a) * r, y, Math.sin(a) * r, Math.cos(a) * nr, ny, Math.sin(a) * nr);
  for (let i = 0; i + 1 < profile.length; i++) {
    const [r0, y0] = profile[i],
      [r1, y1] = profile[i + 1],
      l = Math.hypot(r1 - r0, y1 - y0) || 1,
      nr = (y1 - y0) / l,
      ny = -(r1 - r0) / l;
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2,
        b = ((k + 1) / n) * Math.PI * 2;
      put(r0, y0, a, nr, ny);
      put(r1, y1, a, nr, ny);
      put(r1, y1, b, nr, ny);
      put(r0, y0, a, nr, ny);
      put(r1, y1, b, nr, ny);
      put(r0, y0, b, nr, ny);
    }
  }
  return out;
}
/** 一根圆杆，两头可以不一样粗。 */
function rod(a, b, r0, r1 = r0, n = 14, out = []) {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]],
    l = Math.hypot(...d),
    w = d.map((v) => v / l),
    h = Math.abs(w[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
  let u = [w[1] * h[2] - w[2] * h[1], w[2] * h[0] - w[0] * h[2], w[0] * h[1] - w[1] * h[0]];
  const ul = Math.hypot(...u);
  u = u.map((v) => v / ul);
  const v = [w[1] * u[2] - w[2] * u[1], w[2] * u[0] - w[0] * u[2], w[0] * u[1] - w[1] * u[0]];
  const put = (p, r, t) => {
    const c = Math.cos(t),
      s = Math.sin(t),
      m = [0, 1, 2].map((i) => u[i] * c + v[i] * s);
    out.push(p[0] + m[0] * r, p[1] + m[1] * r, p[2] + m[2] * r, ...m);
  };
  for (let k = 0; k < n; k++) {
    const s = (k / n) * Math.PI * 2,
      t = ((k + 1) / n) * Math.PI * 2;
    put(a, r0, s);
    put(b, r1, s);
    put(b, r1, t);
    put(a, r0, s);
    put(b, r1, t);
    put(a, r0, t);
  }
  return out;
}
/** 沿 z 轴的圆片，倒了边。 */
function disc(x, y, r, h, n = 56, out = []) {
  const raw = lathe(
    [
      [0, -h],
      [r - 3, -h],
      [r, -h + 3],
      [r, h - 3],
      [r - 3, h],
      [0, h],
    ],
    n,
  );
  for (let i = 0; i < raw.length; i += 6) {
    out.push(raw[i] + x, -raw[i + 2] + y, raw[i + 1], raw[i + 3], -raw[i + 5], raw[i + 4]);
  }
  return out;
}
/** 倒了角的方块。 */
function block(s, c) {
  const out = [],
    a = s / 2,
    b = a - c,
    q = (...p) => {
      const e1 = p[1].map((v, i) => v - p[0][i]),
        e2 = p[2].map((v, i) => v - p[0][i]);
      let n = [
        e1[1] * e2[2] - e1[2] * e2[1],
        e1[2] * e2[0] - e1[0] * e2[2],
        e1[0] * e2[1] - e1[1] * e2[0],
      ];
      const l = Math.hypot(...n);
      n = n.map((v) => v / l);
      if (n[0] * p[0][0] + n[1] * p[0][1] + n[2] * p[0][2] < 0) n = n.map((v) => -v);
      for (const i of p.length === 4 ? [0, 1, 2, 0, 2, 3] : [0, 1, 2]) out.push(...p[i], ...n);
    };
  const at = (ax, s1, u, v) => {
    const p = [0, 0, 0];
    p[ax] = s1;
    p[(ax + 1) % 3] = u;
    p[(ax + 2) % 3] = v;
    return p;
  };
  for (let x = 0; x < 3; x++) {
    for (const s1 of [-1, 1])
      q(at(x, s1 * a, -b, -b), at(x, s1 * a, b, -b), at(x, s1 * a, b, b), at(x, s1 * a, -b, b));
    for (const s1 of [-1, 1])
      for (const s2 of [-1, 1]) {
        const e = (m, u, v) => {
          const p = [0, 0, 0];
          p[x] = m;
          p[(x + 1) % 3] = u;
          p[(x + 2) % 3] = v;
          return p;
        };
        q(e(-b, s1 * a, s2 * b), e(b, s1 * a, s2 * b), e(b, s1 * b, s2 * a), e(-b, s1 * b, s2 * a));
      }
  }
  for (const x of [-1, 1])
    for (const y of [-1, 1])
      for (const z of [-1, 1])
        q([x * a, y * b, z * b], [x * b, y * a, z * b], [x * b, y * b, z * a]);
  return out;
}
/** 铁塔那一镜的地面、比例尺和球落在哪里：前一镜的结尾也用它，接得上。dense 是球的直径（米）。 */
export const landing = (dense) => {
  const tall = 672,
    m = tall / 330;
  return { ground: 902, m, tall, x: 1176, r: (dense * m) / 2, y: 902 - (dense * m) / 2 };
};
const ARM = 380,
  HANG = 400; // 天平：半根横梁多长，盘子吊多低
function balanceParts() {
  const stand = [];
  lathe(
    [
      [0, -668],
      [186, -668],
      [186, -654],
      [178, -646],
      [150, -642],
      [146, -628],
      [138, -622],
      [40, -612],
      [30, -596],
      [22, -570],
      [17, -520],
      [15, -300],
      [15, -120],
      [19, -112],
      [19, -100],
      [14, -94],
      [13, -40],
      [17, -30],
      [17, -22],
      [0, -22],
    ],
    96,
    stand,
  );
  const beam = [],
    n = 7;
  const top = (x) => 30 * (1 - (Math.abs(x) / ARM) ** 1.5) + 4,
    low = (x) => -30 * (1 - (Math.abs(x) / ARM) ** 1.5) - 4;
  for (const s of [-1, 1])
    for (let i = 0; i < n; i++) {
      const a = (s * ARM * i) / n,
        b = (s * ARM * (i + 1)) / n;
      rod([a, top(a), 0], [b, top(b), 0], 6.5, 6.5, 14, beam);
      rod([a, low(a), 0], [b, low(b), 0], 6.5, 6.5, 14, beam);
      if (i < n - 1) {
        rod([b, top(b), 0], [b, low(b), 0], 3.6, 3.6, 10, beam);
        rod([a, i % 2 ? top(a) : low(a), 0], [b, i % 2 ? low(b) : top(b), 0], 3.2, 3.2, 10, beam);
      }
      disc(b, top(b), 6.5, 6.5, 16, beam);
    }
  disc(0, 0, 46, 17, 64, beam);
  disc(0, 0, 22, 25, 48, beam);
  for (const s of [-1, 1]) disc(s * ARM, 0, 15, 13, 40, beam);
  rod([0, -40, 20], [0, -330, 20], 4.6, 1.2, 12, beam); // 指针
  const pan = [];
  lathe(
    [
      [0, -HANG - 20],
      [70, -HANG - 19],
      [130, -HANG - 12],
      [160, -HANG - 1],
      [168, -HANG + 10],
      [171, -HANG + 13],
      [168, -HANG + 15],
      [156, -HANG + 5],
      [128, -HANG - 5],
      [70, -HANG - 11],
      [0, -HANG - 12],
    ],
    112,
    pan,
  );
  const wire = [];
  disc(0, -26, 11, 4, 24, wire);
  rod([0, 0, 0], [0, -30, 0], 3.2, 3.2, 10, wire);
  for (let k = 0; k < 3; k++) {
    const a = k * 2.0944 + 0.52,
      p = [Math.cos(a) * 168, -HANG + 12, Math.sin(a) * 168];
    rod([0, -28, 0], p, 1.7, 1.7, 8, wire);
    lathe(
      [
        [0, -5],
        [5, 0],
        [0, 5],
      ],
      12,
    ).forEach((v, i, all) => {
      if (i % 6 === 0)
        wire.push(
          all[i] + p[0],
          all[i + 1] + p[1],
          all[i + 2] + p[2],
          all[i + 3],
          all[i + 4],
          all[i + 5],
        );
    });
  }
  return { stand, beam, pan, wire };
}
/** 一座 330 米的铁塔：四条腿收成一根，直线桁架。单位是米。 */
const TALL = 330;
function towerBeams() {
  const out = [],
    put = (a, b, w, k = 1) => out.push(...a, ...b, w, k),
    wide = (h) => 61 * Math.exp(-h / 92) + 1.6,
    leg = (h) => lerp(25, 11, Math.min(1, h / 115)),
    mid = (a, b, p = 0.5) => a.map((v, i) => lerp(v, b[i], p));
  const face = (a, b, c, d, w, deep = 1) => {
    put(a, d, w, deep);
    put(b, c, w, deep);
    put(c, d, w * 1.2, deep);
    const m = mid(mid(a, d), mid(b, c));
    put(mid(a, c), m, w * 0.6, deep);
    put(mid(b, d), m, w * 0.6, deep);
    put(mid(c, d), m, w * 0.6, deep);
  };
  const lv = [0, 9, 18, 27, 36, 45, 53, 61, 70, 79, 88, 97, 106, 115];
  for (const sx of [-1, 1])
    for (const sz of [-1, 1])
      for (let i = 0; i + 1 < lv.length; i++) {
        const cor = (h) => {
            const o = wide(h),
              n = Math.max(1.5, o - leg(h));
            return [
              [o, o],
              [n, o],
              [n, n],
              [o, n],
            ].map(([x, z]) => [x * sx, h, z * sz]);
          },
          A = cor(lv[i]),
          B = cor(lv[i + 1]);
        for (let k = 0; k < 4; k++) {
          const j = (k + 1) % 4,
            deep = k === 1 || k === 2 ? 0.55 : 1;
          put(A[k], B[k], k === 2 ? 0.75 : 1.05, k === 2 ? 0.5 : 1);
          face(A[k], A[j], B[k], B[j], 0.36, deep);
        }
      }
  let h = 115;
  while (h < 274) {
    const g = Math.min(276, h + Math.max(4.2, wide(h) * 0.74)),
      q = (y) => {
        const w = wide(y);
        return [
          [w, w],
          [-w, w],
          [-w, -w],
          [w, -w],
        ].map(([x, z]) => [x, y, z]);
      },
      A = q(h),
      B = q(g);
    for (let k = 0; k < 4; k++) {
      const j = (k + 1) % 4;
      put(A[k], B[k], lerp(0.95, 0.55, (h - 115) / 160));
      face(A[k], A[j], B[k], B[j], lerp(0.36, 0.24, (h - 115) / 160));
      if (h < 190) {
        const u = mid(A[k], A[j], 0.32),
          v = mid(B[k], B[j], 0.32),
          x = mid(A[k], A[j], 0.68),
          y = mid(B[k], B[j], 0.68);
        put(u, v, 0.45);
        put(x, y, 0.45);
      }
    }
    h = g;
  }
  const deck = (y, w, t) => {
    for (const [dy, r] of [
      [0, t],
      [t * 2.6, t * 0.5],
    ])
      for (let k = 0; k < 4; k++) {
        const c = [
            [w, w],
            [-w, w],
            [-w, -w],
            [w, -w],
          ],
          a = c[k],
          b = c[(k + 1) % 4];
        put([a[0], y + dy, a[1]], [b[0], y + dy, b[1]], r);
      }
    for (let k = 0; k < 4; k++)
      for (let i = 0; i < 26; i++) {
        const c = [
            [w, w],
            [-w, w],
            [-w, -w],
            [w, -w],
          ],
          a = c[k],
          b = c[(k + 1) % 4],
          p = lerp(a[0], b[0], i / 26),
          q = lerp(a[1], b[1], i / 26);
        put([p, y, q], [p, y + t * 2.6, q], 0.22);
      }
    for (let i = -5; i <= 5; i++) put([-w, y, (i * w) / 5.5], [w, y, (i * w) / 5.5], t * 0.8, 0.35);
  };
  deck(57, 36.5, 1.5);
  deck(115, 21.5, 1.2);
  deck(276, 7.4, 0.9);
  deck(283, 5.2, 0.6);
  for (const [ax, s] of [
    [0, 1],
    [0, -1],
    [1, 1],
    [1, -1],
  ]) {
    const at = (p, up) => {
      const x = Math.cos(p) * (37 - up),
        y = 10 + Math.sin(p) * (40 - up),
        z = s * (wide(y) - 0.6);
      return ax ? [z, y, x] : [x, y, z];
    };
    for (let i = 0; i < 24; i++) {
      const a = (Math.PI * i) / 24,
        b = (Math.PI * (i + 1)) / 24;
      put(at(a, 0), at(b, 0), 0.7);
      put(at(a, 4), at(b, 4), 0.5);
      put(at(a, 0), at(b, 4), 0.25);
      put(at(b, 0), at(a, 4), 0.25);
    }
  }
  for (let k = 0; k < 4; k++) {
    const a = (k * Math.PI) / 2 + Math.PI / 4;
    put(
      [Math.cos(a) * 5.4, 284, Math.sin(a) * 5.4],
      [Math.cos(a) * 1.4, 300, Math.sin(a) * 1.4],
      0.5,
    );
  }
  put([0, 283, 0], [0, 300, 0], 1.9);
  put([0, 300, 0], [0, 317, 0], 1.0);
  put([0, 317, 0], [0, 330, 0], 0.45);
  for (const y of [303, 308, 313]) {
    put([-2.6, y, 0], [2.6, y, 0], 0.28);
    put([0, y, -2.6], [0, y, 2.6], 0.28);
  }
  for (const x of [-1, 1])
    for (const z of [-1, 1]) {
      put([x * 49.5, 0, z * 49.5], [x * 49.5, 4, z * 49.5], 8.6, 0.25);
    }
  return new Float32Array(out);
}

// ── 秤盘上印的字，和玻璃的裂纹 ──
/** 家里的体重秤，刻度只到 150 公斤：零在左下，满了在右下，再过去一点有根挡针。 */
const FULL = 150;
const SPREAD = (2 * Math.PI) / 3;
const TURN = (kg) => (kg / FULL) * 2 * SPREAD - SPREAD;
const STOP = SPREAD + 0.2;
async function dialArt() {
  await Promise.allSettled([
    document.fonts.load('700 120px "AQ B612"', "0123456789"),
    document.fonts.load('900 90px "Noto Sans SC"', "公斤"),
  ]);
  const N = 2048,
    a = document.createElement("canvas");
  a.width = a.height = N;
  const g = a.getContext("2d"),
    half = N / 2;
  g.fillStyle = "#000";
  g.fillRect(0, 0, N, N);
  g.translate(half, half);
  g.lineCap = "butt";
  const R = half / 0.92; // 贴图里 1 = 盘的半径
  // 最后三十公斤是一段朱红
  g.strokeStyle = "#0f0";
  g.lineWidth = 0.05 * R;
  g.beginPath();
  g.arc(0, 0, R * 0.845, TURN(120) - Math.PI / 2, TURN(FULL) - Math.PI / 2);
  g.stroke();
  for (let i = 0; i <= 75; i++) {
    const long = i % 15 === 0 ? 2 : i % 5 === 0 ? 1 : 0;
    g.save();
    g.rotate(TURN(i * 2));
    g.strokeStyle = "#f00";
    g.lineWidth = [4, 8, 14][long];
    g.beginPath();
    g.moveTo(0, -R * 0.872);
    g.lineTo(0, -R * [0.835, 0.805, 0.775][long]);
    g.stroke();
    g.restore();
  }
  g.fillStyle = "#f00";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.font = '700 150px "AQ B612"';
  for (let kg = 0; kg <= FULL; kg += 30)
    g.fillText(String(kg), Math.sin(TURN(kg)) * R * 0.63, -Math.cos(TURN(kg)) * R * 0.63);
  // 挡针
  g.beginPath();
  g.arc(Math.sin(STOP + 0.045) * R * 0.74, -Math.cos(STOP + 0.045) * R * 0.74, 17, 0, 7);
  g.fill();
  g.font = '900 92px "Noto Sans SC", sans-serif';
  g.fillText("公斤", 0, R * 0.34);
  g.strokeStyle = "#f00";
  g.lineWidth = 3;
  g.beginPath();
  g.arc(0, 0, R * 0.872, TURN(0) - Math.PI / 2, TURN(FULL) - Math.PI / 2);
  g.stroke();
  // 玻璃从指针撞上的地方碎开：放射的裂口，一圈一圈横着断，夹出一片一片。
  // 红：裂口；绿：多久以后裂到这里（越早越大）；蓝：这一片歪成什么样，看过去的刻度跟着错开
  const b = document.createElement("canvas");
  b.width = b.height = N;
  const c = b.getContext("2d"),
    q = half / 0.92,
    rnd = random(29),
    O = [Math.sin(STOP) * 0.8, -Math.cos(STOP) * 0.8],
    far = 1.75;
  c.fillStyle = "#000";
  c.fillRect(0, 0, N, N);
  c.translate(half, half);
  c.lineCap = "round";
  c.lineJoin = "round";
  c.beginPath();
  c.arc(0, 0, 0.905 * q, 0, 7);
  c.clip();
  const RINGS = [0.02, 0.05, 0.1, 0.18, 0.3, 0.48, 0.76, 1.15, 1.8];
  const COUNT = 19;
  const rays = Array.from({ length: COUNT }, (_, i) => {
    let dir = ((i + 0.75 * (rnd() - 0.5)) / COUNT) * 2 * Math.PI;
    let [x, y, last] = [O[0], O[1], 0];
    return RINGS.map((d) => {
      const l = (d - last) * (0.8 + 0.4 * rnd());
      x += Math.cos(dir) * l;
      y += Math.sin(dir) * l;
      last = d;
      dir += (rnd() - 0.5) * 0.24;
      return [x, y, d];
    });
  });
  const when = (d) => Math.round((1 - Math.min(1, d / far)) * 255);
  const crack = ([x0, y0, d0], [x1, y1, d1], w) => {
    c.strokeStyle = `rgb(255,${when((d0 + d1) / 2)},0)`;
    c.lineWidth = w;
    c.beginPath();
    c.moveTo(x0 * q, y0 * q);
    // 中间拐一下，不是尺子画的直线
    const bend = (rnd() - 0.5) * 0.09;
    c.lineTo(((x0 + x1) / 2 + (y1 - y0) * bend) * q, ((y0 + y1) / 2 - (x1 - x0) * bend) * q);
    c.lineTo(x1 * q, y1 * q);
    c.stroke();
  };
  c.globalCompositeOperation = "lighten";
  for (let i = 0; i < COUNT; i++)
    for (let k = 0; k < RINGS.length - 1; k++) {
      const next = rays[(i + 1) % COUNT];
      const four = [rays[i][k], rays[i][k + 1], next[k + 1], next[k]];
      c.fillStyle = `rgb(0,0,${Math.round(30 + 225 * rnd())})`;
      c.beginPath();
      four.forEach(([x, y]) => c.lineTo(x * q, y * q));
      c.fill();
    }
  rays.forEach((ray, i) => {
    const next = rays[(i + 1) % COUNT];
    // 有长有短，长的一直裂到盘边
    const reach = [9, 5, 7, 4, 9, 6][i % 6];
    crack([O[0], O[1], 0], ray[0], 8);
    for (let k = 0; k < RINGS.length; k++) {
      if (k + 1 < RINGS.length && k < reach) crack(ray[k], ray[k + 1], lerp(8, 2.6, k / 8));
      if (k < 3 || (k < reach && k < 7 && rnd() < 0.62))
        crack(ray[k], next[k], lerp(6, 2.4, k / 7));
    }
  });
  return [a, b, O];
}

/** props(S, ["dial", …])：要用哪几样，读场景时就编译好。 */
export async function props(S, want) {
  const gl = S.gl,
    programs = {},
    empty = gl.createVertexArray(),
    tex = {};
  let unit = 10;
  const SOURCE = {
    dial: [VERT, DIAL],
    wall: [VERT, WALL],
    rock: [VERT, ROCK],
    peak: [PEAK_V, PEAK_F],
    cloud: [CLOUD_V, CLOUD_F],
    dive: [VERT, DIVE],
    balls: [BALL_V, BALL_F],
    part: [PART_V, PART_F],
    beams: [BEAM_V, BEAM_F],
    ground: [VERT, GROUND],
    men: [MEN_V, MEN_F],
    rockBake: [VERT, ROCK_BAKE],
    peakH: [VERT, PEAK_H],
    peakS: [VERT, PEAK_S],
  };
  const build = (name) => {
    const p = gl.createProgram(),
      [vs, fs] = SOURCE[name];
    for (const [t, s] of [
      [gl.VERTEX_SHADER, vs],
      [gl.FRAGMENT_SHADER, fs],
    ]) {
      const h = gl.createShader(t);
      gl.shaderSource(h, s);
      gl.compileShader(h);
      if (!gl.getShaderParameter(h, gl.COMPILE_STATUS))
        throw new Error(name + "：" + gl.getShaderInfoLog(h));
      gl.attachShader(p, h);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS))
      throw new Error(name + "：" + gl.getProgramInfoLog(p));
    const at = {};
    for (let i = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) - 1; i >= 0; i--) {
      const u = gl.getActiveUniform(p, i);
      at[u.name.replace("[0]", "")] = [gl.getUniformLocation(p, u.name), u.type];
    }
    return { p, at };
  };
  const use = (name, v) => {
    const g = (programs[name] ??= build(name));
    gl.useProgram(g.p);
    v = { uRoom: 1, uFlip: 1, uGain: 1, ...v };
    for (const k in v) {
      const a = g.at[k];
      if (!a) continue;
      const [l, t] = a,
        x = v[k];
      if (t === gl.FLOAT) gl.uniform1f(l, x);
      else if (t === gl.FLOAT_VEC2) gl.uniform2fv(l, x);
      else if (t === gl.FLOAT_VEC3) gl.uniform3fv(l, x);
      else if (t === gl.FLOAT_VEC4) gl.uniform4fv(l, x);
      else if (t === gl.FLOAT_MAT4) gl.uniformMatrix4fv(l, false, x);
      else gl.uniform1i(l, x);
    }
  };
  const picture = (name, w, h, image, levels = true, filter = gl.LINEAR) => {
    const u = unit++,
      t = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0 + u);
    gl.bindTexture(gl.TEXTURE_2D, t);
    const n = levels ? Math.floor(Math.log2(Math.max(w, h))) + 1 : 1;
    gl.texStorage2D(gl.TEXTURE_2D, n, gl.RGBA8, w, h);
    if (image) {
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, image);
      if (levels) gl.generateMipmap(gl.TEXTURE_2D);
    }
    gl.texParameteri(
      gl.TEXTURE_2D,
      gl.TEXTURE_MIN_FILTER,
      levels ? gl.LINEAR_MIPMAP_LINEAR : filter,
    );
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return (tex[name] = { u, t });
  };
  const calm = () => {
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.CULL_FACE);
    gl.disable(gl.BLEND);
    gl.disable(gl.SCISSOR_TEST);
    gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);
    gl.depthMask(true);
  };
  const bake = (name, program, w, h, values, levels, filter) => {
    const t = picture(name, w, h, null, levels, filter),
      f = gl.createFramebuffer(),
      was = gl.getParameter(gl.FRAMEBUFFER_BINDING);
    gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t.t, 0);
    gl.viewport(0, 0, w, h);
    calm();
    gl.bindVertexArray(empty);
    use(program, values);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (levels) {
      gl.activeTexture(gl.TEXTURE0 + t.u);
      gl.generateMipmap(gl.TEXTURE_2D);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, was);
    gl.deleteFramebuffer(f);
    gl.viewport(0, 0, W, H);
    gl.bindVertexArray(null);
  };
  const full = (name, values, { box, blend = "over" } = {}) => {
    gl.viewport(0, 0, W, H);
    calm();
    use(name, values);
    gl.bindVertexArray(empty);
    if (blend) {
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, blend === "add" ? gl.ONE : gl.ONE_MINUS_SRC_ALPHA);
    }
    if (box) {
      const x = Math.max(0, Math.floor(box[0])),
        y = Math.max(0, Math.floor(box[1])),
        X = Math.min(W, Math.ceil(box[2])),
        Y = Math.min(H, Math.ceil(box[3]));
      if (X <= x || Y <= y) {
        calm();
        gl.bindVertexArray(null);
        return;
      }
      gl.enable(gl.SCISSOR_TEST);
      gl.scissor(x, H - Y, X - x, Y - y);
    }
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    calm();
    gl.bindVertexArray(null);
  };
  const mesh = (data) => {
    const v = gl.createVertexArray(),
      b = gl.createBuffer(),
      f = new Float32Array(data);
    gl.bindVertexArray(v);
    gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, f, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 24, 12);
    gl.bindVertexArray(null);
    return { v, n: f.length / 6 };
  };
  const need = (n) => want.includes(n);
  let art, parts, cube, iron, bag;
  if (need("dial")) {
    const [a, b, O] = await dialArt();
    art = { hit: O };
    picture("ink", 2048, 2048, a);
    picture("crack", 2048, 2048, b);
    programs.dial = build("dial");
  }
  if (need("rocks")) {
    bake("ceres", "rockBake", 1536, 768, { uKind: 0 }, true);
    bake("phobos", "rockBake", 1536, 768, { uKind: 1 }, true);
    programs.rock = build("rock");
  }
  if (need("peak")) {
    bake("height", "peakH", 1024, 1024, {}, false, gl.NEAREST);
    bake("snow", "peakS", 1024, 1024, { uMap: tex.height.u }, true);
    programs.peak = build("peak");
  }
  if (need("balance")) {
    const p = balanceParts();
    parts = Object.fromEntries(Object.entries(p).map(([k, v]) => [k, mesh(v)]));
    cube = mesh(block(100, 5));
    programs.part = build("part");
  }
  if (need("tower")) {
    const d = towerBeams(),
      v = gl.createVertexArray(),
      b = gl.createBuffer();
    gl.bindVertexArray(v);
    gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, d, gl.STATIC_DRAW);
    [
      [0, 3, 0],
      [1, 3, 12],
      [2, 2, 24],
    ].forEach(([i, n, o]) => {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, n, gl.FLOAT, false, 32, o);
      gl.vertexAttribDivisor(i, 1);
    });
    gl.bindVertexArray(null);
    iron = { v, n: d.length / 8 };
    programs.beams = build("beams");
    programs.ground = build("ground");
  }
  if (need("balls") || need("cloud")) {
    const v = gl.createVertexArray(),
      b = gl.createBuffer();
    gl.bindVertexArray(v);
    gl.bindBuffer(gl.ARRAY_BUFFER, b);
    [
      [0, 4, 0],
      [1, 4, 16],
    ].forEach(([i, n, o]) => {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, n, gl.FLOAT, false, 32, o);
      gl.vertexAttribDivisor(i, 1);
    });
    gl.bindVertexArray(null);
    bag = { v, b };
  }
  for (const n of ["wall", "balls", "cloud", "dive", "men"]) if (need(n)) programs[n] = build(n);
  const sprites = (name, list, values, box) => {
    if (!list.length) return;
    calm();
    gl.viewport(0, 0, W, H);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    use(name, values);
    if (box) {
      gl.enable(gl.SCISSOR_TEST);
      gl.scissor(
        0,
        H - Math.min(H, Math.ceil(box[1])),
        W,
        Math.max(0, Math.min(H, Math.ceil(box[1])) - Math.max(0, Math.floor(box[0]))),
      );
    }
    gl.bindVertexArray(bag.v);
    gl.bindBuffer(gl.ARRAY_BUFFER, bag.b);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(list), gl.DYNAMIC_DRAW);
    gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, list.length / 8);
    calm();
    gl.bindVertexArray(null);
  };
  const solid = () => {
    calm();
    gl.viewport(0, 0, W, H);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LESS);
    gl.depthMask(true);
  };
  return {
    turn: TURN,
    stop: STOP,
    hit: art?.hit,
    /** 秤盘：圆心、半径；needle 指针的弧度，sweep 这一帧扫过多少弧度，grow 裂了几成。 */
    dial({ x, y, r, turn = 0, needle, sweep = 0, grow = 0, lit = 1, body = 1 }) {
      full("dial", {
        uInk: tex.ink.u,
        uCrack: tex.crack.u,
        uB: [x, y, r],
        uTurn: turn,
        uNeedle: needle,
        uSweep: Math.abs(sweep),
        uGrow: grow,
        uHit: art.hit,
        uLit: lit,
        uBody: body,
      });
    },
    wall({ color, x, y, r, shadow = 1, t = 0, ray = 0, from = [960, 540] }) {
      full("wall", { uCol: color, uB: [x, y, r], uShadow: shadow, uT: t, uRay: ray, uFrom: from });
    },
    rock(
      kind,
      {
        x,
        y,
        r,
        turn = 0,
        tilt = 0,
        sun = [-0.62, 0.48, 0.62],
        gain = 1,
        shine = 0.25,
        tint = [1, 1, 1],
      },
    ) {
      full(
        "rock",
        {
          uMap: tex[kind].u,
          uB: [x, y, r],
          uSun: sun,
          uTint: tint,
          uShape: kind === "phobos" ? [1.22, 0.82, 1] : [1, 1, 1],
          uTurn: turn,
          uTilt: tilt,
          uGain: gain,
          uLump: kind === "phobos" ? 0.3 : 0,
          uShine: shine,
        },
        { box: [x - r * 1.45, y - r * 1.45, x + r * 1.45, y + r * 1.45] },
      );
    },
    /** 雪山：x 是山顶正下方，y 是山脚，r 是山多高（像素）。 */
    peak({ x, y, r, yaw = 0, color, show = 1 }) {
      solid();
      gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      use("peak", {
        uMap: tex.height.u,
        uShade: tex.snow.u,
        uB: [x, y, r, yaw],
        uCol: color,
        uShow: show,
      });
      gl.bindVertexArray(empty);
      gl.drawArrays(gl.TRIANGLES, 0, 360 * 200 * 6);
      calm();
      gl.bindVertexArray(null);
    },
    /** 亮底（paper），和扎进原子里看到的雾。x、y 是核在哪；zoom 放大了多少倍；rush 冲得多快，点跟着拉长；show 雾几成；halo 核周围多亮，亮到多远是 wide；open 从正中炸开多大；within 是 [x, y, 半径, 边有多软]，只剩这个圆里有雾；rows 同 clouds。 */
    dive({
      x,
      y,
      zoom = 1,
      t = 0,
      show = 0,
      halo = 0,
      wide = 339,
      rush = 0,
      open = 0,
      paper = true,
      within = [0, 0, 0, 0],
      rows = [0, H],
    }) {
      full(
        "dive",
        {
          uPaper: paper ? 1 : 0,
          uC: [x, y],
          uIn: within,
          uZoom: zoom,
          uT: t,
          uShow: show,
          uHalo: halo,
          uWide: wide * wide,
          uRush: rush,
          uOpen: open,
        },
        { box: [0, rows[0], W, rows[1]] },
      );
    },
    /** 一团一团电子的雾。list 每团八个数：x, y, 横着多大, 竖着多大, 第几团, 往核里收了几成, 多深, 多亮。rows 是只画从上到下哪一段：别处反正被挡着。 */
    clouds(list, { t = 0, open = 0, rows } = {}) {
      sprites("cloud", list, { uT: t, uOpen: open }, rows);
    },
    /** list 每颗八个数：x, y, 1 是不反光, 半径, 红几成（或者 paint 给的颜色）, 亮几成, 加亮, 不透明。先后就是谁盖住谁。 */
    balls(list, dark = 0) {
      sprites("balls", list, { uDark: dark });
    },
    /** 天平。angle 横梁转多少（正的是左边低），sway 两个盘子各晃多少。返回两个盘面正中在画面里的位置。 */
    balance({
      x,
      y,
      scale = 1,
      yaw = 0.2,
      pitch = 0.2,
      angle = 0,
      sway = [0, 0],
      room = 1,
      gain = 1,
      blob = [0, 0],
      warm = 0,
      men,
      cubeOn = 0,
      cubeAt = [0, 0, 0],
      cubeTurn = 0.5,
    }) {
      const cam = {
        uCam: [yaw, pitch, 0.00016, 0],
        uAt: [x, y, scale, 0],
        uRoom: room,
        uGain: gain,
      };
      solid();
      gl.clear(gl.DEPTH_BUFFER_BIT);
      const draw = (m, M, kind, more = {}) => {
        use("part", {
          ...cam,
          uM: M,
          uKind: kind,
          uBlob: [0, 0, 0, 0],
          uWarm: [0, 0, 0, 0],
          ...more,
        });
        gl.bindVertexArray(m.v);
        gl.drawArrays(gl.TRIANGLES, 0, m.n);
      };
      const ends = [-1, 1].map((s) => [s * ARM * Math.cos(angle), s * ARM * Math.sin(angle), 0]);
      const dishes = ends.map((e, i) => mul(move(...e), spinZ(sway[i]))),
        mid = dishes.map((m) => [m[4] * -(HANG + 10) + m[12], m[5] * -(HANG + 10) + m[13], 0]);
      draw(parts.stand, ONE, 0);
      draw(parts.beam, spinZ(angle), 0);
      dishes.forEach((M, i) => {
        const glowAt = warm && i === 1 ? [mid[1][0], mid[1][1] + 40, 0, warm] : [0, 0, 0, 0];
        draw(parts.pan, M, 1, { uBlob: [mid[i][0], mid[i][1], 0, blob[i]], uWarm: glowAt });
        draw(parts.wire, M, 0, { uWarm: glowAt });
      });
      if (warm) draw(parts.stand, ONE, 0, { uWarm: [mid[1][0], mid[1][1] + 60, 0, warm * 0.6] });
      if (cubeOn > 0)
        draw(
          cube,
          mul(
            mul(dishes[0], move(cubeAt[0], -HANG - 11 + cubeOn / 2 + cubeAt[1], cubeAt[2])),
            mul(
              spinY(cubeTurn),
              new Float32Array([
                cubeOn / 100,
                0,
                0,
                0,
                0,
                cubeOn / 100,
                0,
                0,
                0,
                0,
                cubeOn / 100,
                0,
                0,
                0,
                0,
                1,
              ]),
            ),
          ),
          2,
        );
      if (men) {
        gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE);
        use("men", {
          ...cam,
          uM: ONE,
          uTime: men.t,
          uSpan: men.span,
          uFall: 0.34,
          uPan: mid[1],
          uHeap: [men.r ?? 128, men.h ?? 86, men.n],
          uSize: men.size ?? 8,
          uGain: men.gain ?? 1,
        });
        gl.bindVertexArray(empty);
        gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, men.n);
      }
      calm();
      gl.bindVertexArray(null);
      const c = Math.cos(yaw),
        s = Math.sin(yaw),
        cp = Math.cos(pitch),
        sp = Math.sin(pitch),
        seen = ([a, b, z]) => {
          const u = a * c + z * s,
            v = -a * s + z * c,
            Y = b * cp - v * sp,
            Z = b * sp + v * cp,
            w = 1 - Z * 0.00016;
          return [x + (u * scale) / w, y - (Y * scale) / w, scale / w];
        };
      return mid.map(seen);
    },
    /** 铁塔：x 塔心，y 地面，tall 多高（像素），rise [往上挪几米, 拉长几倍]，flip 倒影。 */
    tower({
      x,
      y,
      tall,
      yaw = 0,
      rise = [0, 1],
      gain = 1,
      flip = false,
      pitch = 0.02,
      heat = [0, 0, 0],
    }) {
      solid();
      gl.clear(gl.DEPTH_BUFFER_BIT);
      if (flip) {
        gl.enable(gl.SCISSOR_TEST);
        gl.scissor(0, 0, W, Math.max(0, Math.floor(H - y)));
      }
      use("beams", {
        uCam: [yaw, flip ? -pitch : pitch, 0.0007, 0],
        uAt: [x, y, tall / TALL, 0],
        uM: ONE,
        uRise: [rise[0], rise[1], 0],
        uGain: gain,
        uTall: TALL,
        uFlip: flip ? -1 : 1,
        uHeat: heat,
      });
      gl.bindVertexArray(iron.v);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, 36, iron.n);
      calm();
      gl.bindVertexArray(null);
    },
    /** 地面：先 "black" 盖住地下的星星，画完倒影再 "line"。x 是砸在哪里，t 是砸下来多久了。 */
    ground(mode, { y, x = 960, t = 0, hit = 0, gain = 1 }) {
      full(
        "ground",
        { uY: y, uX: [x, 0], uT: t, uHit: hit, uMode: mode === "black" ? 0 : 1, uGain: gain },
        { box: mode === "black" ? [0, y - 1, W, H] : [0, y - 90, W, H] },
      );
    },
  };
}
/** 一颗小球自己的颜色，0 到 1 的红绿蓝，放在“红几成”那一格。 */
export const paint = (...rgb) =>
  -1 - rgb.reduce((sum, v, i) => sum + Math.round(Math.min(Math.max(v, 0), 1) * 63) * 64 ** i, 0);
/** 一小团球，挤成一颗核：给回 [x, y, z, 是不是质子]，半径 1 的一团里每颗多大是 r。 */
export function cluster(n = 46, seed = 5) {
  const rnd = random(seed),
    p = [];
  for (let i = 0; i < n; i++) {
    const k = (i + 0.5) / n,
      z = 1 - 2 * k,
      a = i * 2.39996,
      r = Math.cbrt((((i * 7) % n) + 0.6) / n);
    p.push([Math.sqrt(1 - z * z) * Math.cos(a) * r, z * r, Math.sqrt(1 - z * z) * Math.sin(a) * r]);
  }
  const s = 1.62 / Math.cbrt(n);
  for (let k = 0; k < 160; k++) {
    for (const a of p) for (let c = 0; c < 3; c++) a[c] *= 0.985;
    for (let i = 0; i < n; i++)
      for (let j = 0; j < i; j++) {
        const a = p[i],
          b = p[j],
          d = [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
          l = Math.hypot(...d) || 1e-6;
        if (l < s) {
          const m = ((s - l) / l) * 0.5;
          for (let c = 0; c < 3; c++) {
            a[c] += d[c] * m;
            b[c] -= d[c] * m;
          }
        }
      }
  }
  const far = Math.max(...p.map((a) => Math.hypot(...a))) + s / 2;
  const order = p.map((_, i) => i).toSorted(() => rnd() - 0.5);
  return {
    r: s / 2 / far,
    at: p.map((a, i) => [a[0] / far, a[1] / far, a[2] / far, order[i] % 2]),
  };
}
