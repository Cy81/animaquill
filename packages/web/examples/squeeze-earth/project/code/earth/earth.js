// 地球：从正常大小一直捏到黑洞。同样的参数画出同样的画面，自己没有时钟。
import { WORLD } from "../world.js";
import { seen, tables, hole, N, EDGE } from "./world.js";
import { build, digits } from "./caliper.js";

const COMMON = /* glsl */ `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
const float PI = 3.14159265;
uint hash(uvec3 v){ v = v*1664525u+1013904223u; v.x+=v.y*v.z; v.y+=v.z*v.x; v.z+=v.x*v.y; v^=v>>16u; v.x+=v.y*v.z; v.y+=v.z*v.x; v.z+=v.x*v.y; return v.x^v.y^v.z; }
vec3 hash3(uvec3 v){ v = v*1664525u+1013904223u; v.x+=v.y*v.z; v.y+=v.z*v.x; v.z+=v.x*v.y; v^=v>>16u; v.x+=v.y*v.z; v.y+=v.z*v.x; v.z+=v.x*v.y; return vec3(v>>8u)/16777216.; }
float rnd(ivec3 p){ return float(hash(uvec3(p+4096))>>8u)/16777216.; }
float noise(vec3 p){ vec3 i=floor(p), f=p-i; f=f*f*(3.-2.*f); ivec3 q=ivec3(i);
  return mix(mix(mix(rnd(q),rnd(q+ivec3(1,0,0)),f.x),mix(rnd(q+ivec3(0,1,0)),rnd(q+ivec3(1,1,0)),f.x),f.y),mix(mix(rnd(q+ivec3(0,0,1)),rnd(q+ivec3(1,0,1)),f.x),mix(rnd(q+ivec3(0,1,1)),rnd(q+ivec3(1,1,1)),f.x),f.y),f.z); }
vec3 tone(vec3 x){ x*=.82; x = mat3(.842,.042,.042,.078,.878,.078,.079,.079,.879)*x; x = (x*(2.51*x+.03))/(x*(2.43*x+.59)+.14); x = mat3(1.13,-.05,-.05,-.075,1.12,-.075,-.055,-.07,1.125)*x; x=clamp(x,0.,1.); return mix(x*12.92, 1.055*pow(x,vec3(1./2.4))-.055, step(.0031308,x)); }
`;
const QUAD = `#version 300 es
void main(){ gl_Position = vec4(vec2((gl_VertexID<<1)&2, gl_VertexID&2)*2.-1., 0., 1.); }`;

const SKY =
  /* glsl */ COMMON +
  `
uniform sampler2D uLand, uWater, uCloud, uLights, uGalaxy, uTab;
uniform vec2 uSize, uC; uniform float uR, uU, uEdge, uF, uFade, uExp, uGlow, uAir, uThin, uClouds, uShift, uCity, uStars, uMilky, uAlpha, uSunVis, uSunSize, uNear, uDay, uRim;
uniform mat3 uBody, uGal; uniform vec3 uSun; uniform vec2 uSunAt;
out vec4 o;
float tab(int row, float x){ x=clamp(x,0.,1.)*${N - 1}.; int i=min(int(x),${N - 2}); return mix(texelFetch(uTab,ivec2(i,row),0).r, texelFetch(uTab,ivec2(i+1,row),0).r, x-float(i)); }

// ── 星空 ──
vec3 stars(vec3 d, vec3 er, vec3 et, float kr, float kt, float milk){
  vec3 a=abs(d), sum=vec3(0); float m=max(a.x,max(a.y,a.z)); int face; vec2 q; vec3 fx, fy, fz;
  if(m==a.x){ face=d.x>0.?0:1; fz=vec3(sign(d.x),0,0); fx=vec3(0,1,0); fy=vec3(0,0,1);} else if(m==a.y){ face=d.y>0.?2:3; fz=vec3(0,sign(d.y),0); fx=vec3(0,0,1); fy=vec3(1,0,0);} else { face=d.z>0.?4:5; fz=vec3(0,0,sign(d.z)); fx=vec3(1,0,0); fy=vec3(0,1,0);}
  q=vec2(dot(d,fx),dot(d,fy))/m; float k0=1./uF, sp=.62, ss=.42*k0;
  for(int L=0;L<5;L++){
    float n = L==0?13.:L==1?34.:L==2?80.:L==3?170.:330.; vec2 g=(q*.5+.5)*n; ivec2 c=ivec2(floor(g)); vec3 h=hash3(uvec3(c, face*8+L)), h2=hash3(uvec3(c.yx+977, face*8+L+64));
    float want = L==0?.42:L==1?.40:L==2?.30+.9*milk:L==3?.12+1.6*milk:.04+2.*milk; if(h.z>want) continue;
    vec2 s=(vec2(c)+.2+.6*h.xy)/n*2.-1.; vec3 w=normalize(fz+fx*s.x+fy*s.y), e=d-w; float x=dot(e,er), y=dot(e,et);
    float vr=kr*kr*sp*sp+ss*ss, vt=kt*kt*sp*sp+ss*ss, cell=1.1/n;
    float f = (L==0?1.9:L==1?.62:L==2?.30:L==3?.17:.10)*(.25+1.6*pow(h2.x,5.));
    float p = f*k0*k0*(sp*sp+.18)/sqrt(vr*vt)*exp(-.5*(x*x/vr+y*y/vt));
    p *= smoothstep(.5,.2,sqrt(max(vr,vt))/cell*1.4);
    vec3 tint=mix(vec3(1.,.72,.48),vec3(.62,.78,1.15),smoothstep(.1,.9,h2.y)); sum+=min(p,6.)*mix(vec3(1),tint,.75);
  }
  return sum;
}
vec3 sky(vec3 d, vec3 er, vec3 et, float kr, float kt){
  vec3 g=uGal*d; float lat=asin(clamp(g.z,-1.,1.)), lon=atan(g.y,g.x), c=max(.2,sqrt(1.-g.z*g.z)); vec3 east=vec3(-g.y,g.x,0)/c, north=cross(g,east), a=uGal*er*kr, b=uGal*et*kt;
  vec2 k=vec2(1./(2.*PI*c), -2./PI), ga=vec2(dot(a,east),dot(a,north))*k, gb=vec2(dot(b,east),dot(b,north))*k;
  float far=smoothstep(.12,.5,max(kr,kt)); if(far>=1.) return vec3(.030,.025,.020)*uMilky; // 一个像素里挤进了整片天：只剩平均的亮
  vec3 m=textureGrad(uGalaxy, vec2(lon/(2.*PI)+.5, .5-lat*2./PI), ga, gb).rgb; m*=smoothstep(.785,.6,abs(lat));
  float fine = smoothstep(.012,.002,max(kr,kt)); // 贴图放大以后不够细，补一层云絮
  if(fine>.01 && m.b+m.r>.01){ float n=noise(g*55.)*.5+noise(g*121.+7.)*.3+noise(g*330.+3.)*.2; m*=mix(1., .52+.96*smoothstep(.25,.75,n), fine); }
  float milk=dot(m,vec3(.33)); m=pow(m*1.5,vec3(1.35))*1.6;
  return mix(m*uMilky*.20, vec3(.030,.025,.020)*uMilky, far) + (1.-far)*stars(g, uGal*er, uGal*et, kr, kt, clamp(milk*2.2,0.,1.))*uStars;
}

// ── 空气 ──
const vec3 BR = vec3(.050,.125,.300); const float BM = .012;
float ch(float X, float mu){ float c=sqrt(PI*X*.5); if(mu>=0.) return c/((c-1.)*mu+1.); float sz=sqrt(max(0.,1.-mu*mu)); return min(1e4, 2.*c*exp(min(20.,X*(1.-sz)))*sqrt(sz) - c/((c-1.)*(-mu)+1.)); }
vec3 sunAt(float h, float mu){ float t=exp(-h/uAir)*ch((1.+h)/uAir,mu); return uDay*exp(-(BR+BM*1.1)*t); }
float sunMu(vec3 n){ return tab(1, acos(clamp(dot(n,uSun),-1.,1.))/PI); }
vec3 sunDir(vec3 n, float mu){ vec3 t=uSun-n*dot(n,uSun); return n*mu+normalize(t+vec3(1e-5,0,0))*sqrt(max(0.,1.-mu*mu)); }
// 从 p 沿 v 走 L，路上散射进来的光，和剩下多少光
vec3 air(vec3 p, vec3 v, float s0, float s1, vec3 s, out vec3 T){
  vec3 sum=vec3(0); float tau=0.; const int K=10; float mu0=dot(-s,v);
  float ray=.75*(1.+mu0*mu0), g=.80, mie=1.5*(1.-g*g)/(2.+g*g)*(1.+mu0*mu0)/pow(1.+g*g-2.*g*mu0,1.5);
  float ds=(s1-s0)/float(K);
  for(int i=0;i<K;i++){ float t=s1-(float(i)+.5)*ds; vec3 q=p+v*t; float r=length(q), h=max(0.,r-1.), d=exp(-h/uAir)*ds/uAir; tau+=d*.5; vec3 S=sunAt(h, dot(q/r,s));
    sum += d*exp(-(BR+BM*1.1)*tau)*S*(BR*ray+BM*mie); tau+=d*.5; }
  T=exp(-(BR+BM*1.1)*tau); return sum;
}

vec2 geo(vec3 b){ return vec2(atan(b.y,b.x)/(2.*PI)+.5, .5-asin(clamp(b.z,-1.,1.))/PI); }
float cloudTex(vec2 uv, vec2 a, vec2 b){ return textureGrad(uCloud, uv, a, b).r; }

vec3 surface(vec3 n, vec3 v, float cosA, vec3 ga, vec3 gb){
  float mu=sunMu(n); vec3 s=sunDir(n,mu), b=uBody*n; float cl=max(.06,sqrt(1.-b.z*b.z));
  vec3 east=vec3(-b.y,b.x,0)/cl, north=cross(b,east); vec2 k=vec2(1./(2.*PI*cl),-1./PI), uv=geo(b);
  #define UV(w) (vec2(dot(w,east),dot(w,north))*k)
  vec3 A=uBody*ga, B=uBody*gb; vec2 da=UV(A), db=UV(B);
  vec3 vt=uBody*(v-n*cosA)/max(.13,cosA), st=uBody*(s-n*mu)/max(.10,mu+.05); vec2 vUV=UV(vt), sUV=UV(st);
  vec3 land=textureGrad(uLand,uv,da,db).rgb; float w=textureGrad(uWater,uv,da,db).r;
  float px=max(length(ga),length(gb)), detail=smoothstep(.0022,.0006,px)*uNear;
  float gr = detail>.01 ? noise(b*900.)*.6+noise(b*2100.)*.4 : .5; land*=1.+(gr-.5)*.55*detail*(1.-w);
  land = mix(land, land*vec3(.94,.97,1.02), .5)*mix(1.12,1.,w);
  // 两层云：下层有厚度，沿视线一层层切；上层是薄薄的卷云
  float H=.0085, op=0., lit=0.; vec2 cv=uv+vec2(uShift,0);
  for(int i=0;i<5;i++){ float h=1.-(float(i)+.5)/5.; vec2 q=cv+vUV*H*h; float c=cloudTex(q,da,db); if(detail>.01) c=clamp(c+(gr-.5)*.8*detail*c*(1.3-c),0.,1.);
    float a=smoothstep(h-.28,h+.30,c*1.22)*.62*smoothstep(.015,.16,c); if(a<.004) continue; float up=cloudTex(q+sUV*H*.34,da,db)*.6+cloudTex(q+sUV*H*.9,da*1.6,db*1.6)*.4; float sh=exp(-2.3*max(0.,up*1.15-h*.82)); lit+=(1.-op)*a*sh*(.72+.42*h); op+=(1.-op)*a; }
  float body=cloudTex(cv+vUV*H*.5,da,db), thin=mix(.45,1.,smoothstep(.12,.75,body)); op*=uClouds*thin; lit*=uClouds*thin*mix(.80,1.05,body);
  vec2 hv=vec2(uv.x*1. + .37 + uShift*1.6, uv.y*.86+.09)+vUV*H*2.2; float hi=cloudTex(hv,da*3.+.0004,db*3.)*.16*uClouds*smoothstep(.0,.12,uv.y)*smoothstep(1.,.88,uv.y);
  float sh=cloudTex(cv+sUV*H*.55,da*1.5,db*1.5)*.8+cloudTex(vec2(hv.x,hv.y)+sUV*H*2.,da*4.,db*4.)*.18; sh=exp(-1.9*sh*uClouds);
  // 光
  vec3 S=sunAt(0.,mu)*smoothstep(-.02,.05,mu), Sc=sunAt(H*.8,mu+.012)*smoothstep(-.045,.05,mu); float day=max(0.,mu), sun=2.7;
  vec3 skyl=uDay*vec3(.055,.115,.22)*smoothstep(-.12,.35,mu);
  vec3 c=land*(S*day*sun*sh + skyl*1.5);
  // 海：太阳的反光，被浪揉开；斜看时映着天
  if(w>.01){ float wind=.5+.5*noise(b*9.+3.); vec3 nn=n; vec3 hh=normalize(s+v); float nh=max(0.,dot(nn,hh)), al=mix(.20,.36,wind*wind); al*=al; float dn=nh*nh*(al*al-1.)+1., D=al*al/(PI*dn*dn), al2=.085, d2=nh*nh*(al2-1.)+1., D2=al2/(PI*d2*d2);
    float vh=max(0.,dot(v,hh)), F=.02+.98*pow(1.-vh,5.), Fv=.02+.98*pow(1.-max(.0,cosA),5.); vec3 glint=S*sun*F*(D*.55+D2*.42)*smoothstep(0.,.12,mu)/max(.35,4.*max(mu,.1)*max(cosA,.18)+.1)*max(mu,0.)*3.2;
    c+=w*sh*min(glint*vec3(1.,.93,.80),vec3(5.)); c+=w*Fv*.55*skyl; }
  c=mix(c, vec3(.96,.98,1.)*(Sc*sun*hi*0.+Sc*max(0.,mu+.03)*sun*.92+skyl*.9), hi);
  vec3 cloud=vec3(1.,.99,.97)*lit/max(op,.001)*Sc*max(0.,mu*.93+.06)*sun*1.04+skyl*1.25;
  c=mix(c,cloud,min(op,.985));
  // 夜里的灯
  float night=max(smoothstep(.02,-.16,mu),1.-uDay); if(night>0.&&uCity>0.){ float l=textureGrad(uLights,uv,da,db).r, lw=textureLod(uLights,uv,3.).r; c+=night*uCity*(1.-op*.88)*(vec3(1.,.62,.27)*pow(l,1.5)*2.6+vec3(1.,.86,.62)*pow(l,4.)*4.+vec3(1.,.46,.14)*lw*.22); c+=night*land*vec3(.010,.014,.024)*1.6+night*op*vec3(.004,.006,.011); }
  return c;
}

void main(){
  vec2 p=vec2(gl_FragCoord.x, uSize.y-gl_FragCoord.y), e=p-uC; e.y=-e.y; float rho=length(e); vec2 dir=rho>1e-4?e/rho:vec2(0,1); vec3 er=vec3(dir,0), et=vec3(-dir.y,dir.x,0), z=vec3(0,0,1);
  float cover=clamp(uR-rho+.5,0.,1.); vec3 col=vec3(0), T=vec3(1); float alpha=0.;
  float limbSun=0.;
  if(cover<1.){ // 球外面
    float q=min(uEdge/max(rho,uR),.999999), S=tab(2,q), a=(q<1e-7)?0.:S-log(1.-q);
    vec3 bg=vec3(0);
    if(uAlpha<.5){
      vec3 d0=normalize(vec3(p.x-uSize.x*.5, uSize.y*.5-p.y, -uF)), c0=normalize(vec3(uC.x-uSize.x*.5, uSize.y*.5-uC.y, -uF));
      vec3 t=d0-c0*dot(d0,c0); float sp=length(t); t=sp>1e-6?t/sp:er; float psi=atan(sp,dot(d0,c0)), w=psi-a; vec3 d=c0*cos(w)+t*sin(w), dr=-c0*sin(w)+t*cos(w), dt=cross(dr,d);
      float k0=1./uF, sl=q>.999?0.:(tab(2,q+.0005)-tab(2,q-.0005))*1000., kr=k0+(1./(1.-q)+sl)*q/max(rho,1.)*step(1e-7,q), kt=max(abs(sin(w))/max(sin(psi),1e-4)*k0, k0*.02);
      bg=sky(d,dr,dt,kr,kt)*(1.+1.5*smoothstep(.95,.995,q)*step(.999,uU));
      float sd=1.-dot(d,uSun); bg+=vec3(1.,.96,.88)*60.*smoothstep(uSunSize*1.25,uSunSize*.8,sqrt(2.*max(sd,0.)))*uSunVis;
    }
    float stretch=(1.-uU)/max(.02,1.-1.5*uU), h=max(0.,rho/uR-1.)*stretch;
    if(h<uAir*9. && uFade>.001 && uU<.6667){ float f=(PI+a)*.5; vec3 n=cos(f)*z+sin(f)*er, v=sin(f)*z-cos(f)*er; float mu=sunMu(n); vec3 s=sunDir(n,mu); float L=sqrt(max(0.,(1.+uAir*9.)*(1.+uAir*9.)-(1.+h)*(1.+h)));
      vec3 I=air(n*(1.+h),v,-L,L,s,T); if(uSun.z<0.){ float az=acos(clamp(dot(dir,normalize((uSunAt-uC)*vec2(1,-1)+vec2(0,1e-3))),-1.,1.)); I*=mix(1., .05+.62*exp(-az*az/.022)+.26*exp(-az*az/.16), smoothstep(0.,-.5,uSun.z)); } bg=bg*mix(vec3(1),T,uFade)+I*.62*uFade; }
    // 边上一圈柔光：亮面才有
    { float f=(PI+a)*.5; vec3 n=cos(f)*z+sin(f)*er; limbSun=smoothstep(-.25,.75,sunMu(n)); float x=max(0.,rho/uR-1.); bg+=uDay*uGlow*uFade*uFade*uFade*uFade*limbSun*(vec3(.11,.40,1.)*.34*exp(-x/.020)+vec3(.05,.20,.85)*.10*exp(-x/.085)+vec3(.03,.12,.6)*.028*exp(-x/.30)); }
    col=bg; alpha=max(bg.r,max(bg.g,bg.b));
  }
  if(cover>0.){ vec3 c=vec3(0);
    if(uFade>.0005){
      float rr=min(rho,uR-.35), be=rr/uR, ct=sqrt((uR-rr)*(uR+rr))/uR, th=atan(be,ct), hp=PI*.5, k=1.-sqrt(max(0.,1.-th/hp)), ph=th+tab(0,k), k2=min(1.,k+.0015), k1=max(0.,k2-.003), dth=hp*((1.-k1)*(1.-k1)-(1.-k2)*(1.-k2)), dph=(1.+(tab(0,k2)-tab(0,k1))/dth)/(uR*max(ct,.04));
      vec3 n=cos(ph)*z+sin(ph)*er, tau=-sin(ph)*z+cos(ph)*er; float sA=be*(uU<.66667?1.:${EDGE}*uU*sqrt(max(0.,1.-uU))), cA=sqrt(max(0.,1.-sA*sA)); vec3 v=cA*n-sA*tau;
      c=surface(n,v,cA,tau*dph,et*max(abs(sin(ph))/max(rr,.5), step(rr,.5)/uR));
      float mu=sunMu(n); vec3 s=sunDir(n,mu), Tv; float h=uAir*8., L=-cA+sqrt(cA*cA+2.*h+h*h); vec3 I=air(n,v,0.,L,s,Tv); c=c*mix(vec3(1),Tv,uThin)+I*vec3(.10,.16,.20)*uThin;
      c+=uDay*uGlow*vec3(.07,.33,.95)*pow(1.-cA,3.)*.55*uThin*smoothstep(-.1,.7,mu);
      float g=1.-uFade; c*=uFade*mix(1.,smoothstep(1.,.35,be+g*.6),smoothstep(0.,.3,g)*uRim); c=mix(c, vec3(dot(c,vec3(.25,.6,.15)))*vec3(1.,.42,.2), g*.55);
    }
    col=mix(col,c,cover); alpha=mix(alpha,1.,cover);
  }
  // 太阳的眩光
  if(uSunVis>0.){ vec2 q=(p-uSunAt)/uSize.y; float r=length(q)+1e-4; vec3 warm=mix(vec3(1.,.50,.18),vec3(1.,.9,.75),smoothstep(.35,1.,uSunVis)); col+=uSunVis*(warm*(.0011/(r*r+.00022)+.014/(r+.04)*exp(-r*2.6))+warm*.40*exp(-abs(q.y)*340.)*exp(-abs(q.x)*3.4)); }
  col*=uExp; vec3 c=tone(col); c+=(float(hash(uvec3(gl_FragCoord.xy,7))>>8u)/16777216.-.5)/255.;
  o = uAlpha<.5 ? vec4(c,1.) : vec4(min(c,vec3(clamp(alpha*uExp*1.2+0.,0.,1.))), clamp(max(alpha*uExp*1.2, max(c.r,max(c.g,c.b))),0.,1.));
}`;

const JAW_V = `#version 300 es
layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec3 aB; layout(location=3) in vec2 aK;
uniform vec2 uSize; uniform vec3 uJ; uniform float uD, uOpen; uniform mat3 uTurn; out vec3 vP, vN, vB, vO; flat out vec2 vK;
void main(){ vec3 p=aP; float s=aK.x<1.5?-1.:1.; p.x+=s*uOpen; vO=aP; vK=aK; p=uTurn*p; vP=p; vN=uTurn*aN; vB=uTurn*aB; float w=(uD-p.z)/uD; vec2 q=vec2(uJ.x+p.x*uJ.z/w, uJ.y-p.y*uJ.z/w);
  gl_Position=vec4((q/uSize*2.-1.)*vec2(1,-1)*w, -p.z*.1*w, w); }`;
const JAW_F =
  /* glsl */ COMMON +
  `
in vec3 vP, vN, vB, vO; flat in vec2 vK; uniform vec2 uSize, uC; uniform vec3 uBall; uniform float uR, uD, uExp, uFade, uBlue, uOpen, uSlide, uMm, uFill, uKey, uAlphaJ; uniform vec3 uSun; uniform mat3 uTurn; uniform sampler2D uDigits; out vec4 o;
float win(float x, float c, float w, float s){ return smoothstep(w+s,w-s,abs(x-c)); }
// 摄影棚：左上一块大柔光箱，右边一根细灯管，下面几乎全黑
vec3 room(vec3 r, float soft){ float up=r.y, side=r.x; vec3 c=vec3(.010,.013,.019)+vec3(.030,.036,.048)*smoothstep(-.5,1.,up)+uFill*vec3(.92,.96,1.)*(.07+.26*win(side,-.30,.05,.55+soft)*win(up,-.05,.25,.55)+.30*win(side,.34,.03,.26+soft)*win(up,-.10,.2,.6));
  c+=uKey*vec3(1.,.965,.91)*1.55*win(side,-.46,.15,.15+soft)*win(up,.34,.15,.20+soft);
  c+=uKey*vec3(.86,.93,1.)*1.9*win(side,1.10,.18,.05+soft)*win(up,0.,.8,.3)+uKey*vec3(1.,.97,.93)*2.4*win(side,-1.10,.20,.04+soft)*win(up,.0,.8,.4);
  c+=uKey*vec3(1.,.95,.88)*.20*win(side,.10,.05,.08+soft)*win(up,.35,.4,.3); return c; }
// 映在钢里的地球
vec3 ball(vec3 p, vec3 r, float soft){ p=(p-vec3(uBall.xy,0))/uBall.z; float b=dot(p,r), d2=dot(p,p)-b*b; if(b>0.) return vec3(0); float d=sqrt(max(d2,0.)), k=smoothstep(1.06+soft,.90-soft,d); if(k<=0.) return vec3(0);
  vec3 h=normalize(p-r*(b+sqrt(max(0.,1.-min(d2,1.))))); float l=max(0.,dot(h,uSun)*.85+.15), rim=smoothstep(.55,1.,d); return k*uFade*uBlue*(vec3(.035,.16,.50)*l*1.5+vec3(.10,.42,1.)*rim*l*1.7); }
void main(){
  vec3 N=normalize(vN), B=normalize(vB), V=normalize(vec3(0,0,uD)-vP), Tn=normalize(cross(N,B)); float face=vK.y; vec2 px=vec2(length(dFdx(vO)),length(dFdy(vO))); float fw=max(px.x,px.y);
  // 拉丝：沿磨纹方向很长、横着很细的明暗，远了就平掉
  vec3 O=vO; float along=face<.5&&vK.x>.5&&!(vK.x>1.5&&O.y>1.24&&O.x>1.0)?O.y:O.x, cross_=along==O.y?O.x:O.y; if(face>.5){ along=O.z; cross_=dot(O.xy,vec2(abs(N.y),abs(N.x))); }
  float s1=noise(vec3(cross_*240.,along*2.6,face*7.+vK.x)), s2=noise(vec3(cross_*620.,along*7.,3.+face)), s3=noise(vec3(cross_*90.,along*.9,9.)); float f1=smoothstep(.006,.0016,fw), f2=smoothstep(.0026,.0007,fw);
  float streak=(s1-.5)*f1+(s2-.5)*.8*f2+(s3-.5)*.5; float polish=face>1.5&&face<2.5?1.:0.;
  float spread=mix(.17,.035,polish), soft=mix(.10,.03,polish); vec3 c=vec3(0), R0=reflect(-V,N), blue=vec3(0);
  for(int i=0;i<7;i++){ float k=(float(i)-3.)/3.; vec3 n=normalize(N+Tn*(k*spread+streak*mix(.05,.012,polish))); vec3 r=reflect(-V,n); float w=(1.-.75*k*k)/4.67; c+=w*room(r+vP*vec3(.16,.20,0.),soft); blue+=w*ball(vP,r,.05); }
  // 钢把地球的光漫开一点：离得越近、越朝着它，越蓝
  vec3 bp=(vP-vec3(uBall.xy,0))/uBall.z; float dist=length(bp); vec3 to=-bp/dist; float near=max(0.,dot(N,to)*.75+.25)/(dist*dist); vec3 lam=vec3(.045,.19,.62)*near*.30*uFade*uBlue*(.32+.68*smoothstep(-1.2,1.2,dot(normalize(bp),uSun)*1.4+.4));
  float F=pow(1.-max(0.,dot(N,V)),5.); vec3 steel=mix(vec3(.60,.615,.635),vec3(1),F);
  c=(c+blue)*steel*(1.+streak*.30)+lam*steel*(1.+streak*.5);
  float ao=1.;
  if(vK.x<.5) ao*=.35+.65*smoothstep(0.,.10,min(O.x+1.+uOpen*0., 9.)); // 尺身贴着固定端
  // 刻线
  if(face<.5 && O.z>0.){ float ink=0., edge=0.; 
    if(vK.x<.5){ float x=O.x+.55-uSlide, u=2./uMm; float t=x/u, id=floor(t+.5), dx=(t-id)*u; float m=mod(id,10.), hgt=m<.5?.25:abs(m-5.)<.5?.20:.14; float top=1.46+hgt; float a=smoothstep(.0052+fw,.0052-fw*.2,abs(dx))*smoothstep(top+fw,top-fw,O.y)*step(-.001,x); ink=a; edge=smoothstep(.0052+fw,.0052,abs(dx-.0075))*smoothstep(top+fw,top-fw,O.y)*(1.-a)*step(-.001,x);
      float big=floor(t/10.+.5), v=mod(big+400.,100.); vec2 q=vec2((x-big*10.*u)/.088,(O.y-1.80)/.115); // 两位数
      if(abs(q.x)<1.3&&abs(q.y)<.5){ float two=step(9.5,v), dg=two>.5?(q.x<0.?floor(v/10.):mod(v,10.)):v; float lx=two>.5?fract(q.x+1.)*1.:q.x+.5; if(lx>0.&&lx<1.&&(two>.5?abs(q.x)<1.:true)){ vec2 g=vec2(dFdx(O.x)/.088*.1,dFdy(O.y)/.115); float t0=textureGrad(uDigits,vec2((dg+lx)*.1,.5-q.y),vec2(g.x,0),vec2(0,g.y)).r; ink=max(ink,smoothstep(.25,.75,t0)); } } }
    else if(vK.x>1.5&&O.y>1.24&&O.y<1.47&&O.x>1.3&&O.x<3.76){ float x=O.x-1.45, u=2./uMm*.98, t=x/u, id=floor(t+.5), dx=(t-id)*u, m=mod(id,5.); if(id>=0.&&id<=40.){ float bot=m<.5?1.325:1.375; float a=smoothstep(.0046+fw,.0046-fw*.2,abs(dx))*smoothstep(bot-fw,bot+fw,O.y); ink=a; edge=smoothstep(.0046+fw,.0046,abs(dx-.0068))*smoothstep(bot-fw,bot+fw,O.y)*(1.-a); } }
    c*=1.-.90*ink; c+=edge*c*.9; }
  // 几道用旧了的细划痕
  if(face<.5){ float q=0.; for(int i=0;i<5;i++){ float a=.5+float(i)*1.9, f=float(i)*.37; vec2 d=vec2(cos(a),sin(a)); float x=dot(O.xy-vec2(sin(f*9.)*1.6,.2+cos(f*7.)*.9),vec2(-d.y,d.x)), l=dot(O.xy-vec2(sin(f*9.)*1.6,.2+cos(f*7.)*.9),d); q+=smoothstep(.0022+fw,.0,abs(x+.02*sin(l*3.)))*smoothstep(.34,.1,abs(l)); } c*=1.+q*.35; }
  vec2 p=vec2(gl_FragCoord.x,uSize.y-gl_FragCoord.y); float rho=length(p-uC); float a=clamp(rho-uR+.5,0.,1.);
  float x=max(0.,rho/uR-1.); vec3 hn=vec3((p-uC)*vec2(1,-1)/max(rho,1.),0); c+=uFade*uFade*uFade*uFade*uBlue*smoothstep(-.25,.75,dot(hn,uSun))*(vec3(.11,.40,1.)*.22*exp(-x/.016)+vec3(.05,.20,.85)*.05*exp(-x/.08));
  // 尺子越往后越暗，像被景深和黑场吃掉
  c*=ao; a*=uAlphaJ; o=vec4(tone(c*uExp)*a,a);
}`;

const D2R = Math.PI / 180,
  mul = (a, b) => {
    const o = new Float32Array(9);
    for (let i = 0; i < 3; i++)
      for (let j = 0; j < 3; j++)
        o[j * 3 + i] = a[i] * b[j * 3] + a[3 + i] * b[j * 3 + 1] + a[6 + i] * b[j * 3 + 2];
    return o;
  };
const rot = (axis, deg) => {
  const c = Math.cos(deg * D2R),
    s = Math.sin(deg * D2R);
  return new Float32Array(
    axis === 0
      ? [1, 0, 0, 0, c, s, 0, -s, c]
      : axis === 1
        ? [c, 0, -s, 0, 1, 0, s, 0, c]
        : [c, s, 0, -s, c, 0, 0, 0, 1],
  );
};
const unit = (v) => {
  const l = Math.hypot(...v) || 1;
  return v.map((x) => x / l);
};
const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** 每一项都可以不写。长度是画面像素（canvas.width × height，乘 scale 之前）。 */
const DEFAULTS = {
  d: 12742e6,
  mass: WORLD.mass,
  x: null,
  y: null,
  r: null, // 直径毫米；球心；看上去的半径
  lon: 105,
  lat: 22,
  roll: 0, // 正对镜头的经纬度，和绕视线转
  sun: [-0.62, 0.48, 0.62], // 指向太阳：x 右、y 上、z 朝观众
  galaxy: { turn: 0, tilt: 0, roll: -32 }, // 银河：沿着它走、离开它、斜多少度
  exposure: 1,
  glow: 1,
  clouds: 1,
  cloudTurn: 0,
  lights: 1,
  stars: 1,
  milky: 1,
  air: 0.0052, // 大气的标高 ÷ 地球半径。真的是 0.0013，默认画厚了四倍，不然看不见
  dim: null, // 表面还剩多少光，null 按直径自动：捏过 19.96 毫米以后熄掉
  focus: 1.6, // 镜头长短（画面高的倍数）：越大，星空放得越大、爱因斯坦环越大
  day: 1, // 太阳还亮几成：0 是太阳灭了，只剩城市的灯
  rim: 1, // dim 小于 1 时，边缘比中间先灭多少：1 灭透，0 整个一起暗
  alpha: false, // 真：不画星空，背景透明；再加 over: true 就叠在已经画好的东西上
  scale: 1, // 画面像素 → canvas 像素
  jaws: null, // { open: 0, angle: 0, yaw: 0, pitch: 0, slide: 0, key: 1, opacity: 1 }
};
const JAWS = {
  open: 0,
  angle: 0,
  yaw: 0,
  pitch: 0,
  slide: 0,
  mm: 35,
  key: 1,
  fill: 0,
  opacity: 1,
  blue: 1,
  distance: 6,
  size: null,
  dx: 0,
  dy: 0,
};

/** canvas 上建一个地球，贴图读完才返回。maps 可以换成别的地址，比如 aq.asset() 给的。 */
export async function load(canvas, { maps = {}, context = {} } = {}) {
  const gl = canvas.getContext("webgl2", {
    alpha: true,
    premultipliedAlpha: true,
    antialias: true,
    depth: true,
    preserveDrawingBuffer: true,
    powerPreference: "high-performance",
    ...context,
  });
  if (!gl) throw new Error("这个浏览器没有 WebGL2");
  const urls = Object.fromEntries(
    ["land", "water", "clouds", "lights", "galaxy"].map((n) => [
      n,
      maps[n] ?? new URL(`./${n}.webp`, import.meta.url).href,
    ]),
  );
  const pictures = Promise.all(
    Object.values(urls).map(async (src) => {
      if (typeof src !== "string") return src;
      const i = new Image();
      i.crossOrigin = "anonymous";
      i.src = src;
      await i.decode();
      return i;
    }),
  );
  const compile = (vs, fs) => {
    const p = gl.createProgram();
    for (const [t, s] of [
      [gl.VERTEX_SHADER, vs],
      [gl.FRAGMENT_SHADER, fs],
    ]) {
      const h = gl.createShader(t);
      gl.shaderSource(h, s);
      gl.compileShader(h);
      gl.attachShader(p, h);
      p[t] = h;
    }
    gl.linkProgram(p);
    return p;
  };
  const finish = (p) => {
    if (!gl.getProgramParameter(p, gl.LINK_STATUS))
      throw new Error(
        "着色器没编译过：" +
          (gl.getProgramInfoLog(p) || "") +
          (gl.getShaderInfoLog(p[gl.FRAGMENT_SHADER]) || "") +
          (gl.getShaderInfoLog(p[gl.VERTEX_SHADER]) || ""),
      );
    const at = {};
    for (let i = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) - 1; i >= 0; i--) {
      const n = gl.getActiveUniform(p, i).name;
      at[n] = gl.getUniformLocation(p, n);
    }
    return { p, at };
  };
  const raw = [compile(QUAD, SKY), compile(JAW_V, JAW_F)],
    [L, W, CL, LI, GA] = await pictures;
  const main = finish(raw[0]),
    jaw = finish(raw[1]),
    aniso = gl.getExtension("EXT_texture_filter_anisotropic");
  const texture = (unitNo, image, inner, format, wrap) => {
    const t = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0 + unitNo);
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
    gl.texImage2D(gl.TEXTURE_2D, 0, inner, format, gl.UNSIGNED_BYTE, image);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 8);
    return t;
  };
  texture(0, L, gl.SRGB8_ALPHA8, gl.RGBA, gl.REPEAT);
  texture(1, W, gl.R8, gl.RED, gl.REPEAT);
  texture(2, CL, gl.R8, gl.RED, gl.REPEAT);
  texture(3, LI, gl.R8, gl.RED, gl.REPEAT);
  texture(4, GA, gl.SRGB8_ALPHA8, gl.RGBA, gl.REPEAT);
  texture(6, digits(), gl.R8, gl.RED, gl.CLAMP_TO_EDGE);
  const tab = gl.createTexture();
  gl.activeTexture(gl.TEXTURE5);
  gl.bindTexture(gl.TEXTURE_2D, tab);
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.R32F, N, 3);
  for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER])
    gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST);
  const empty = gl.createVertexArray(),
    vao = gl.createVertexArray(),
    mesh = build(),
    buffer = gl.createBuffer();
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, mesh, gl.STATIC_DRAW);
  [
    [0, 3, 0],
    [1, 3, 12],
    [2, 3, 24],
    [3, 2, 36],
  ].forEach(([i, n, o]) => {
    gl.enableVertexAttribArray(i);
    gl.vertexAttribPointer(i, n, gl.FLOAT, false, 44, o);
  });
  gl.bindVertexArray(null);
  let known = -1;
  /** 参数补全，并算出画面要用的量。外面排版也可以用：全是画面像素。 */
  function plan(params = {}) {
    const q = { ...DEFAULTS, ...params },
      w = canvas.width / q.scale,
      h = canvas.height / q.scale;
    q.galaxy = { ...DEFAULTS.galaxy, ...params.galaxy };
    q.x ??= w / 2;
    q.y ??= h / 2;
    q.r ??= h * 0.31;
    q.u = Math.min(1, hole(q.mass) / q.d);
    if (q.u > 1 - 1e-6) q.u = 1;
    q.edge = (q.r * EDGE * q.u) / seen(q.u);
    q.w = w;
    q.h = h;
    q.real = q.r / seen(q.u); // real：真直径画成多大的半径
    q.dim ??= q.u >= 1 ? 0 : 1 - smooth(8 / 9, 0.995, q.u);
    q.sun = unit(q.sun);
    return q;
  }
  function draw(params) {
    const q = plan(params),
      k = q.scale,
      at = main.at,
      f = q.focus * q.h * k;
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.disable(gl.DEPTH_TEST);
    if (q.over) {
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    } else gl.disable(gl.BLEND);
    gl.disable(gl.CULL_FACE);
    if (q.u !== known) {
      gl.activeTexture(gl.TEXTURE5);
      gl.bindTexture(gl.TEXTURE_2D, tab);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, N, 3, gl.RED, gl.FLOAT, tables(q.u));
      known = q.u;
    }
    gl.useProgram(main.p);
    gl.bindVertexArray(empty);
    const la = q.lat * D2R,
      lo = q.lon * D2R,
      body = mul(
        new Float32Array([
          -Math.sin(lo),
          Math.cos(lo),
          0,
          -Math.sin(la) * Math.cos(lo),
          -Math.sin(la) * Math.sin(lo),
          Math.cos(la),
          Math.cos(la) * Math.cos(lo),
          Math.cos(la) * Math.sin(lo),
          Math.sin(la),
        ]),
        rot(2, -q.roll),
      );
    // 银河：画面正中看向 (turn, tilt)，再斜过 roll。背对观众的方向是 -z
    const gx = q.galaxy,
      gal = mul(
        mul(
          mul(rot(2, gx.turn), rot(1, -gx.tilt)),
          new Float32Array([0, -1, 0, 0, 0, 1, -1, 0, 0]),
        ),
        rot(2, -gx.roll),
      );
    const s = q.sun,
      px = [
        q.w / 2 + (q.focus * q.h * s[0]) / Math.max(1e-3, -s[2]),
        q.h / 2 - (q.focus * q.h * s[1]) / Math.max(1e-3, -s[2]),
      ],
      size = 0.0062,
      over = (Math.hypot(px[0] - q.x, px[1] - q.y) - q.r) / (size * q.focus * q.h);
    const vis = s[2] < -0.02 && !q.alpha ? smooth(-1, 1.6, over) * (q.sunGlare ?? 1) : 0;
    for (const [n, i] of [
      ["uLand", 0],
      ["uWater", 1],
      ["uCloud", 2],
      ["uLights", 3],
      ["uGalaxy", 4],
      ["uTab", 5],
    ])
      gl.uniform1i(at[n], i);
    const one = {
      uR: q.r * k,
      uU: q.u,
      uEdge: q.edge * k,
      uF: f,
      uFade: q.dim,
      uExp: q.exposure,
      uGlow: q.glow,
      uAir: q.air,
      uThin: 1 - 0.8 * smooth(0.35, 0.62, q.u),
      uClouds: q.clouds,
      uShift: q.cloudTurn / 360,
      uCity: q.lights,
      uStars: q.stars,
      uMilky: q.milky,
      uAlpha: q.alpha ? 1 : 0,
      uSunVis: vis,
      uSunSize: size,
      uNear: 1,
      uDay: q.day,
      uRim: q.rim,
    };
    for (const n in one) gl.uniform1f(at[n], one[n]);
    gl.uniform2f(at.uSize, canvas.width, canvas.height);
    gl.uniform2f(at.uC, q.x * k, q.y * k);
    gl.uniform2f(at.uSunAt, px[0] * k, px[1] * k);
    gl.uniform3fv(at.uSun, s);
    gl.uniformMatrix3fv(at.uBody, false, body);
    gl.uniformMatrix3fv(at.uGal, false, gal);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (q.jaws) {
      const j = { ...JAWS, ...q.jaws },
        a = jaw.at;
      gl.useProgram(jaw.p);
      gl.bindVertexArray(vao);
      gl.enable(gl.DEPTH_TEST);
      gl.depthMask(true);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.CULL_FACE);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      const m = mul(rot(2, j.angle), mul(rot(1, j.yaw), rot(0, j.pitch)));
      const J = j.size ?? q.r,
        open = (q.r / J) * (1 + j.open) - 1;
      const v = {
        uR: q.r * k,
        uD: j.distance,
        uExp: q.exposure,
        uFade: q.dim,
        uBlue: j.blue,
        uOpen: open,
        uSlide: j.slide,
        uMm: j.mm,
        uKey: j.key,
        uFill: j.fill,
        uAlphaJ: j.opacity,
      };
      for (const n in v) if (a[n]) gl.uniform1f(a[n], v[n]);
      gl.uniform2f(a.uSize, canvas.width, canvas.height);
      gl.uniform2f(a.uC, q.x * k, q.y * k);
      gl.uniform3f(a.uJ, (q.x + j.dx) * k, (q.y + j.dy) * k, J * k);
      gl.uniform3f(a.uBall, -j.dx / J, j.dy / J, q.r / J);
      gl.uniform3fv(a.uSun, s);
      gl.uniformMatrix3fv(a.uTurn, false, m);
      gl.uniform1i(a.uDigits, 6);
      gl.drawArrays(gl.TRIANGLES, 0, mesh.length / 11);
      gl.bindVertexArray(null);
    }
    return q;
  }
  return {
    gl,
    draw,
  };
}
