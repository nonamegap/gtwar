// GTWAR, Copyright 2026 nonamegap. Weiterentwicklung nur mit ausdruecklicher Freigabe des Erstellers nonamegap, Anfragen an erezserhan@gmail.com. Siehe LICENSE.md.
// Alle Oberflaechen entstehen im Shader, es gibt keine Bilddateien.
import * as THREE from 'three';

const NOISE = `
float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
float box(vec2 p,vec2 a,vec2 b,vec2 w){vec2 s=smoothstep(a-w,a+w,p)*(1.-smoothstep(b-w,b+w,p));return s.x*s.y;}`;
export const clock = { value: 0 };
export const SUN = new THREE.Vector3(-0.56, 0.62, 0.55).normalize();
const sunU = { value: SUN };
/** Wetter und Tageszeit, gesetzt von env.js. */
export const ENV = { uNight: { value: 0 }, uDark: { value: 0 }, uDusk: { value: 0 }, uGrey: { value: 0 }, uStorm: { value: 0 }, uCover: { value: 0 }, uWet: { value: 0 }, uSnow: { value: 0 }, uHaze: { value: 0 }, uFlash: { value: 0 }, uFog: { value: new THREE.Color('#a9cbe0') }, uGlow: { value: new THREE.Vector3(-1, 0, .7) } };
/** Schnee legt sich auf alles, was nach oben zeigt. */
export function snowy(m) { m.onBeforeCompile = (s) => { s.uniforms.uSnow = ENV.uSnow; s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uSnow;').replace(/#include <lights_(physical|lambert)_fragment>/, (q) => 'if(uSnow>.01){float up=(vec4(normal,0.)*viewMatrix).y,hi=max(diffuseColor.r,max(diffuseColor.g,diffuseColor.b)),lo=min(diffuseColor.r,min(diffuseColor.g,diffuseColor.b));up*=mix(1.,.62,step(hi,.3)*step(hi-lo,.05));diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.86,.89,.93),smoothstep(.35,.8,up)*uSnow);}\n' + q); }; return m; }

// Reihenfolge wie CLASS in pipeline/osm.py
const GROUND = ['#7fb443', '#7d7a77', '#cdbfa6', '#c9a283', '#c4a878', '#1b8aa3', '#927a63', '#5fae48', '#4b7f35', '#78b83c', '#bdb5a3', '#a08c7a', '#8d8883'];

export function groundMaterial() {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.95, envMapIntensity: 1 });
  m.onBeforeCompile = (s) => {
    s.uniforms.uPal = { value: GROUND.map((c) => new THREE.Color(c)) }; s.uniforms.uT = clock; s.uniforms.uWet = ENV.uWet; s.uniforms.uSnow = ENV.uSnow;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aCls;varying float vCls;varying vec3 vW;varying float vUp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvCls=aCls;vW=position;vUp=normal.y;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying float vCls;varying vec3 vW;varying float vUp;uniform vec3 uPal[13];uniform float uT,uWet,uSnow;${NOISE}
      float hi(vec2 p){uvec2 u=uvec2(ivec2(floor(p)))*uvec2(1597334673u,3812015801u);uint n=(u.x^u.y)*1597334673u;n^=n>>15;n*=2246822519u;return float(n>>8)/16777215.;} // ganzzahlig: auch weit weg vom Nullpunkt ohne Muster
      float vi(vec2 p){vec2 i=floor(p),f=p-i;f=f*f*(3.-2.*f);return mix(mix(hi(i),hi(i+vec2(1,0)),f.x),mix(hi(i+vec2(0,1)),hi(i+vec2(1,1)),f.x),f.y);}`)
      .replace('#include <color_fragment>', `
      int c=int(vCls+.5);vec2 p=vW.xz;if((c==10||c==6)&&vUp<.957+.02*vi(p*.5))c=9; // Boeschungen im Gewerbegebiet sind bewachsen
      float big=vi(p*.045),mid=vi(p*.6),fine=vi(p*7.);float near=1.-smoothstep(15.,70.,length(vViewPosition));vec3 g=uPal[c];
      if(c==0||c==7||c==8||c==9){ // Wiese: Farbflecken, Halmbueschel, in der Naehe einzelne Halme und Bluemchen
        float patch0=vi(p*.12+7.),dry=smoothstep(.5,.85,vi(p*.028+3.)*.7+patch0*.35);g=mix(g,g*vec3(1.3,1.08,.66),dry*.55);g=mix(g,g*vec3(.72,.9,.7),smoothstep(.52,.8,vi(p*.21-5.))*.5);g*=.9+.2*mid;
        if(c==7)g*=.95+.1*step(.5,fract(p.x/9.));
        if(near>.01){float cl=1.-smoothstep(9.,34.,length(vViewPosition));float tuft=vi(p*4.2),b1=vi(vec2(p.x*46.+p.y*11.,p.y*11.-p.x*3.)),b2=vi(vec2(p.y*49.-p.x*17.,p.x*12.+31.)),b3=vi(vec2((p.x+p.y)*39.,(p.x-p.y)*10.));float blade=max(b1,max(b2,b3)*.96);g*=1.+near*.34*(tuft-.5);g*=1.+cl*.62*(blade-.7);g=mix(g,g*vec3(1.28,1.2,.72),cl*smoothstep(.78,.95,blade)*.6);
          if(c!=7){vec2 f=floor(p*1.9),o=fract(p*1.9)-.5;float r=hi(f),q=hi(f+17.);vec2 at=vec2(fract(r*97.)-.5,fract(r*331.)-.5)*.7;float on=step(.93,r)*step(.52,vi(p*.09+20.));g=mix(g,q<.55?vec3(.93,.93,.9):q<.85?vec3(.95,.76,.12):vec3(.62,.42,.8),on*cl*(1.-smoothstep(.035,.06,length(o-at))));}}}
      else if(c==4||c==11){ // Kies- und Feldweg: einzelne Steine, festgefahrene Spuren, ausgewaschene Stellen, am Rand Gras
        float cl=1.-smoothstep(7.,30.,length(vViewPosition)),worn=vi(p*.33),lay=vi(p*.9+4.);g=c==11?mix(g*vec3(.98,.93,.84),g*vec3(1.16,1.08,.92),worn):mix(g*.93,g*vec3(1.12,1.1,1.05),worn);g*=.9+.2*lay;
        float e=max(fwidth(p.x),fwidth(p.y));for(int k=0;k<2;k++){float sc=k==0?(c==4?9.:7.):21.,vis=(1.-smoothstep(.12,.42,e*sc))*(c==11&&k==0?.55*smoothstep(.45,.7,vi(p*.7+11.)):1.);if(vis<.01)continue;vec2 q=p*sc,i=floor(q),f=fract(q);float d=9.,id=0.;vec2 to=vec2(0.);for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 n=vec2(float(x),float(y));float r=hi(i+n+float(k)*50.);vec2 o=n+.5+.36*vec2(sin(r*41.),cos(r*67.))-f;float l=length(o*vec2(1.,.8+.5*r));if(l<d){d=l;id=r;to=o;}}
          float st=1.-smoothstep(.34,.5,d);vec3 stone=g*mix(vec3(.8,.82,.86),vec3(1.24,1.2,1.12),fract(id*7.3));stone*=1.+.34*(to.x+to.y)*(1.-st*.3);g=mix(g,mix(g*(k==0?.72:.84),stone,st),vis*(k==0?.85:.5));}
        float tuftA=smoothstep(.66,.8,vi(p*.55+40.)+.16*(vi(p*6.)-.5));g=mix(g,vec3(.2,.33,.07)*(.75+.5*vi(p*13.)),tuftA*(c==11?.62:.3));if(c==11)g*=1.-.24*smoothstep(.62,.8,vi(p*.42+60.));}
      else if(c==1||c==12){g*=.92+.14*big+.12*(fine-.5)*near;}
      else if(c==2||c==3){vec2 q=p*(c==2?2.:3.3);q.x+=.5*mod(floor(q.y),2.);vec2 f=fract(q);float j=1.-smoothstep(.0,.07,min(min(f.x,1.-f.x),min(f.y,1.-f.y)));g*=.94+.14*hi(floor(q))*near+.08*big-.24*j*near;}
      else if(c==5)g=mix(g*vec3(.7,.85,.95),g*vec3(1.1,1.2,1.12),vi(p*.06+uT*.05));
      else if(c==6)g*=.78+.45*mix(.5,vi(p*9.),near)+.1*big;
      else if(c==10){vec2 f=fract(p/6.);g*=.9+.16*big+.06*mid-.14*near*(1.-smoothstep(0.,.012,min(f.x,f.y)));}
      if(uWet>.01&&c!=5){float pud=smoothstep(.55,.75,vi(p*.35)+.12*mid);g*=1.-uWet*(c==1||c==2||c==12?.34+.14*pud:.2);}
      if(uSnow>.01&&c!=5){float road=c==1||c==12?.45+.5*smoothstep(.45,.7,vi(p*.9)+.2*mid):1.;g=mix(g,vec3(.83,.87,.92)*(.93+.1*mid),uSnow*(c==1||c==12?road*.62:.93));}
      diffuseColor.rgb=g;`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nif(int(vCls+.5)==5)roughnessFactor=.12;else if(vCls>.5&&(vCls<3.5||vCls>9.5))roughnessFactor=mix(roughnessFactor,.3,uWet);')
      .replace('#include <normal_fragment_maps>', `if(int(vCls+.5)==5){vec2 q=vW.xz;float e=.15,t=uT*.7;vec2 o=vec2(t*.6,t);float a=vi(q*.9+o)+.5*vi(q*2.3-o),b=vi((q+vec2(e,0))*.9+o)+.5*vi((q+vec2(e,0))*2.3-o),d=vi((q+vec2(0,e))*.9+o)+.5*vi((q+vec2(0,e))*2.3-o);float k=1.-smoothstep(60.,400.,length(vViewPosition));normal=normalize((viewMatrix*vec4(normalize(vec3((a-b)*k*.6,1.,(a-d)*k*.6)),0.)).xyz);}`)
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nif(int(vCls+.5)==5)reflectedLight.indirectSpecular*=1.3;else{float l=dot(reflectedLight.indirectDiffuse,vec3(.3,.5,.2));reflectedLight.indirectDiffuse=mix(reflectedLight.indirectDiffuse,diffuseColor.rgb*l/max(dot(diffuseColor.rgb,vec3(.3,.5,.2)),.02),.75);reflectedLight.indirectSpecular*=mix(.12,.9,uWet);}');
  };
  return m;
}

// Fenster sind wirklich vertieft gerechnet: Der Blickstrahl laeuft durch die Oeffnung bis zur Scheibe und trifft dabei Laibung, Sturz oder Sims.
export function houseMaterial() {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.88, vertexColors: true, envMapIntensity: 0.55 });
  m.onBeforeCompile = (s) => {
    s.uniforms.uSun = sunU; s.uniforms.uNight = ENV.uNight; s.uniforms.uSnow = ENV.uSnow;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aWall;varying vec4 vWall;varying vec2 vM;varying vec3 vWp;varying vec3 vNo;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWall=aWall;vM=uv;vWp=position;vNo=normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec4 vWall;varying vec2 vM;varying vec3 vWp;varying vec3 vNo;uniform vec3 uSun;uniform float uNight,uSnow;float gGlass=0.,gLit=0.;${NOISE}
      float near1(float a){return 1.-smoothstep(.05,.2,a);}
      vec3 gay(float s){float i=floor(s*6.);return i<1.?vec3(.05,.3,.2):i<2.?vec3(.55,.06,.05):i<3.?vec3(.04,.2,.42):i<4.?vec3(.62,.3,.05):i<5.?vec3(.12,.36,.34):vec3(.36,.16,.07);}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      int k=int(vWall.w+.02);float gb=max(vWall.w-float(k),0.)*25.;float sd=vWall.z,len=vWall.x,H=vWall.y;vec2 p=vM;vec2 aa=max(fwidth(p),vec2(.001));vec3 c=diffuseColor.rgb;float far=smoothstep(.25,.9,max(aa.x,aa.y));
      if(k==0){vec2 q=p/vec2(.32,.36);float r=floor(q.y);float t=h21(vec2(floor(q.x+.5*mod(r,2.)),r));c*=mix(.84+.26*t+.24*(fract(q.y)-.5),.97,smoothstep(.1,.4,aa.y));c*=.92+.2*vn(p*.5+sd*50.);}
      else if(k==1)c*=.88+.18*vn(p*.4+sd*40.)+.1*(vn(p*5.)-.5)*(1.-far);
      else if(k!=6){
        vec3 N=normalize(vNo),U=normalize(vec3(N.z,0.,-N.x)+vec3(1e-5,0.,0.)),V=normalize(vWp-cameraPosition);float dn=max(-dot(V,N),.12);vec2 par=vec2(dot(V,U),V.y)/dn;float sn=dot(uSun,N);vec2 sh=vec2(dot(uSun,U),uSun.y)/max(sn,.12);
        c*=.96+.08*vn(p*vec2(.5,.35)+sd*90.);if(k<4&&p.y<.55&&p.y>-1.)c=mix(c*.7,vec3(.36,.33,.3),.4);
        vec2 lo=vec2(0.),hi=vec2(0.),q=vec2(9.);float dp=0.,kind=0.,rnd=0.; // kind 1 Fenster, 2 Laden, 3 Tuer, 4 Tor, 5 Lichtband
        vec3 trim=vec3(.93,.9,.84);
        if(k==4){c*=1.-.1*smoothstep(.35,.5,abs(fract(p.x*2.)-.5))*(1.-far);if(H>2.3&&len>1.6){float n=max(1.,floor(len/5.)),w=len/n,f=3.7,top=H>5.2?H-2.3:H,iy=max(0.,floor(p.y/f)),ix=floor(p.x/w);bool gate=H>3.&&mod(ix+floor(sd*7.),4.)<.5&&len>6.&&gb<1.;
            if(H>5.2&&p.y>H-2.3){q=vec2((fract(p.x/w)-.5)*w,p.y);lo=vec2(-w*.42,H-1.8);hi=vec2(w*.42,H-.7);dp=.18;kind=5.;}
            else{q=vec2((fract(p.x/w)-.5)*w,p.y-iy*f);rnd=h21(vec2(ix,iy)+sd*77.);float hr=min(f,top-iy*f);
              if(iy<.5&&gb>1.){lo=vec2(-w*.43,.15);hi=vec2(w*.43,min(2.9,hr-.25));dp=.4;kind=2.;if(p.y>3.05&&p.y<3.45&&H>4.)c=mix(c,.45+.4*cos(6.28*(sd*3.+vec3(0.,.33,.67))),.85);}
              else if(gate&&iy<.5){lo=vec2(-min(1.9,w*.42),-1.);hi=vec2(min(1.9,w*.42),min(3.4,hr-.25));dp=.3;kind=4.;}
              else{float ww=w*.5-min(.55,w*.16);lo=vec2(-ww,.95);hi=vec2(ww,min(2.35,hr-.3));dp=.2;kind=5.;trim=vec3(.3,.33,.36);if(hi.y-lo.y<.5)kind=0.;}}}}
        else if(k==5){if(len>2.2&&H>1.9){float n=max(1.,floor(len/3.)),z=len/n;q=vec2((fract(p.x/z)-.5)*z,p.y);lo=vec2(-1.15,-1.);hi=vec2(1.15,min(2.05,H-.15));dp=.16;kind=4.;}}
        else if(k==7){ // Einkaufszentrum: ockergelb, gestreifte Pfeiler, dunkelrote Fenster, bei den Tuermen oben ziegelrot
          bool tall=H>12.;if(tall&&sd<.2&&p.y>H-5.6)c=vec3(.62,.21,.1)*(.95+.1*vn(p*.6));float n=max(1.,floor(len/4.7)),w=len/n;q=vec2((fract(p.x/w)-.5)*w,p.y);float ix=floor(p.x/w);
          if(p.y<7.3){bool narrow=len<3.;if(narrow||abs(q.x)>w*.36){float st=step(.5,fract(p.y/1.1));c=mix(mix(vec3(.045),vec3(.88,.87,.83),st),vec3(.42),smoothstep(.25,.7,aa.y));}else c=vec3(.1,.13,.2);
            if(!narrow){trim=vec3(.08,.1,.16);dp=.5;kind=2.;if(p.y<3.7){lo=vec2(-w*.34,.12);hi=vec2(w*.34,3.2);}else{lo=vec2(-w*.34,4.1);hi=vec2(w*.34,6.9);dp=.3;}if(!tall&&mod(ix,3.)>.5&&p.y>3.7)kind=0.;}}
          else{float f=2.72,y0=7.3,nn=max(1.,floor(len/2.95));w=len/nn;vec2 id=vec2(floor(p.x/w),floor((p.y-y0)/f));q=vec2((fract(p.x/w)-.5)*w,p.y-y0-id.y*f);rnd=h21(id+sd*77.);float up=(id.y+1.)*f+y0;
            float room=up<H+.2?1.:step(abs((id.x+.5)*w-len*.5)+w*.4,len*.5*(1.-(up-H)/11.5));trim=vec3(.4,.07,.07);
            if(room>.5&&len>2.4){lo=vec2(-.62,.72);hi=vec2(.62,2.1);dp=.2;kind=1.;}
            if(tall&&abs(p.y-H)<.13&&p.y<H)c=vec3(.42,.06,.06);}
          if(abs(p.y-7.3)<.14)c=vec3(.42,.06,.06);}
        else if(k==8){ // Rundbau: heller Stein mit Fugen, blaue Glasstreifen, gelbe Ladenzone
          float n=max(1.,floor(len/3.1)),w=len/n,ix=floor(p.x/w);q=vec2((fract(p.x/w)-.5)*w,p.y);
          if(p.y<4.3){c=p.y>3.5?vec3(.86,.5,.05):vec3(.8,.45,.05);trim=vec3(.1,.1,.11);lo=vec2(-w*.42,.1);hi=vec2(w*.42,3.35);dp=.6;kind=len>2.5?2.:0.;}
          else{vec2 j=abs(fract(p/vec2(1.05,.74))-.5);c*=1.-.16*max(smoothstep(.485,.495,j.x),smoothstep(.48,.492,j.y))*(1.-far)*near1(aa.x);float f=3.02;float iy=floor((p.y-4.3)/f);q.y=p.y-4.3-iy*f;rnd=h21(vec2(ix,iy));bool room=(iy+1.)*f+4.3<H+.35;
            if(mod(ix+100.,5.)<.5&&p.y<H-.5){ // blaues Glasband ueber alle Geschosse
              float in1=step(abs(q.x),w*.36);float bar=max(smoothstep(.43,.46,abs(fract(q.x/.95+.5)-.5)),step(q.y,.12));c=mix(c,mix(mix(vec3(.03,.13,.4),vec3(.1,.3,.62),rnd)*(q.y<1.?.75:1.),vec3(.55,.62,.7),bar),in1);gGlass=in1*(1.-bar);gLit=gGlass*step(1.,q.y)*step(.55,rnd)*.6;}
            else if(room&&len>2.5){trim=vec3(.82,.83,.84);lo=vec2(-.72,.8);hi=vec2(.72,2.35);dp=.24;kind=1.;float pb=box(q,vec2(.86,.8),vec2(1.18,2.35),aa);c=mix(c,vec3(.05,.19,.5),pb*step(.45,rnd));}
            if(p.y>H-.32&&p.y<H)c=vec3(.5,.52,.54);}}
        else if(k==9){ // Sheddachhalle: weisses Lochblech in grossen Tafeln
          vec2 j=abs(fract(p/vec2(2.9,3.4)+.5)-.5);c*=1.-.3*max(smoothstep(.492,.497,j.x),smoothstep(.492,.497,j.y))*(1.-far);vec2 h0=fract(p*14.)-.5;c*=1.-.3*(1.-smoothstep(.2,.3,length(h0)))*(1.-smoothstep(.01,.035,aa.x));c*=.96+.06*vn(p*.3);}
        else if(k==10){ // Outlet-Halle: heller Putz, Pfeiler, hohe Sprossenfenster, dunkler Sockel
          float n=max(1.,floor(len/5.6)),w=len/n;q=vec2((fract(p.x/w)-.5)*w,p.y);rnd=h21(vec2(floor(p.x/w),3.));if(p.y<2.6)c=vec3(.055,.058,.065)*(.9+.2*vn(p*1.3));else if(abs(q.x)>w*.43)c*=1.07;if(p.y>H-.55)c=vec3(.13,.14,.15);trim=vec3(.1,.11,.12);
          if(p.y>2.8){lo=vec2(-w*.39,3.2);hi=vec2(w*.39,H-1.);dp=.35;kind=2.;}}
        else if(len>1.2){
          float fh=mix(2.75,3.1,fract(sd*7.)),n=max(1.,floor(len/mix(2.5,3.3,fract(sd*13.)))),fl=max(1.,floor((H+.35)/fh));fh=min(max(fh,(H+.1)/fl),3.6);
          if(n>=1.){float w=len/n;vec2 id=vec2(floor(p.x/w),floor(p.y/fh));q=vec2((fract(p.x/w)-.5)*w,p.y-id.y*fh);rnd=h21(id+sd*77.);
            float roomy=gb*(1.-(abs((id.x+.5)*w-len*.5)+.75)*2./len);bool attic=id.y>fl-.5&&id.y*fh+2.45<H+roomy;
            if(p.y>-.6&&(attic||id.y<fl-.5&&p.y<H-.05)){float wx=min(.55,w*.3);float shop=(k==3&&id.y<.5)?1.:0.;bool door=id.y<.5&&shop<.5&&len>7.&&abs(id.x-floor(n*fract(sd*5.)))<.5;float tall=step(.8,h21(vec2(id.x,sd*31.)))*step(.5,id.y);
              if(attic)tall=0.;lo=vec2(-wx,.95-.85*tall);hi=vec2(wx,attic?2.2:min(2.28,H-id.y*fh-.25));dp=.24;kind=1.;
              if(door){lo=vec2(-.55,-.9);hi=vec2(.55,2.12);dp=.34;kind=3.;}
              if(shop>.5){lo=vec2(-w*.44,.35);hi=vec2(w*.44,2.5);dp=.45;kind=2.;}
              if(hi.y-lo.y<.5)kind=0.;
              if(shop>.5){float a=box(p,vec2(.25,2.62),vec2(len-.25,3.1),aa);vec3 sg=.5+.5*cos(6.28*(sd*3.+vec3(0.,.33,.67)));c=mix(c,sg*sg*.9+.02,a);}
              if(kind==1.&&fract(sd*17.)<.5&&w>2.3){vec2 r=vec2(abs(q.x)-.92,q.y);float b=box(r,vec2(-.24,lo.y),vec2(.24,hi.y),aa);float slat=mix(.78+.4*fract(q.y*9.),.95,smoothstep(.03,.1,aa.y));c*=1.-.35*box(r-vec2(.03,-.05),vec2(-.24,lo.y),vec2(.24,hi.y),aa+.04);c=mix(c,gay(fract(sd*29.))*slat,b);}
            }}}
        if(kind>0.){
          if(kind<4.){float fr=box(q,lo-vec2(.13,.1),hi+.13,aa);c=mix(c,trim,fr);if(kind==1.){float si=box(q,vec2(lo.x-.2,lo.y-.17),vec2(hi.x+.2,lo.y-.05),aa);c=mix(c,vec3(.98,.96,.9),si);c*=1.-.3*box(q,vec2(lo.x-.2,lo.y-.3),vec2(hi.x+.2,lo.y-.17),aa+.03);}}
          float in0=box(q,lo,hi,aa);
          if(in0>.001){
            vec2 g=q+par*dp;float lit=box(g+sh*dp,lo,hi,vec2(.02)+aa)*step(.02,sn);vec3 z;
            if(g.y>hi.y||g.y<lo.y||g.x<lo.x||g.x>hi.x){vec2 t=max((lo-q)/par,(hi-q)/par);float side=t.x<t.y?1.:0.;vec2 e=q+par*min(t.x,t.y);vec3 rv=kind>3.5?c*.8:trim;z=side>.5?rv*(par.x>0.?.74:.6):(par.y>0.?rv*.42:rv*1.04);if(side<.5&&par.y<0.)z*=mix(.7,1.,lit);}
            else if(kind==4.){vec3 d=k==5?mix(vec3(.86,.84,.8),gay(fract(sd*11.)),step(.45,sd)):mix(vec3(.4,.52,.6),gay(fract(sd*11.)),.5);z=d*(1.-.2*step(.86,fract(g.y*(k==5?4.:2.))))*mix(.62,1.,lit);}
            else if(kind==3.){z=gay(fract(sd*19.))*1.5;float pn=box(g,lo+vec2(.14,1.),hi-vec2(.14,.9),aa)+box(g,vec2(-.4,1.4),vec2(.4,1.95),aa);z*=1.-.22*min(pn,1.);float w=box(g,vec2(-.32,1.45),vec2(.32,1.88),aa);z=mix(z,vec3(.1,.17,.22),w);gGlass=w*in0;z*=mix(.6,1.,lit);}
            else{float fw=kind==1.?.07:.05;float gl=box(g,lo+fw,hi-fw,aa);if(kind==1.)gl*=smoothstep(.025,.03+aa.x,abs(g.x));else gl*=smoothstep(.02,.03+aa.x,abs(fract(g.x/1.4+.5)-.5)*1.4);if(k==10)gl*=smoothstep(.02,.03+aa.y,abs(fract(g.y/1.1)-.5)*1.1);
              vec3 room=mix(vec3(.03,.05,.07),vec3(.16,.2,.24),smoothstep(lo.y,hi.y,g.y));vec2 cu=g+par*.35; // Vorhang liegt noch tiefer
              if(kind==1.&&rnd>.45){float cw=mix(.18,.34,fract(rnd*9.));float cr=step(hi.x-cw,abs(cu.x));room=mix(room,mix(vec3(.85,.8,.7),vec3(.8,.5,.35),step(.8,rnd))*(.6+.25*sin(cu.x*42.)),cr*.8);}
              if(kind==2.&&!(k==10||(k==7&&p.y>3.7))){vec2 it=cu*vec2(1.6,1.4);float o=step(.55,h21(floor(it)+sd*50.))*step(cu.y,1.7);vec3 wc=.5+.45*cos(6.28*(h21(floor(it)+sd)+vec3(0.,.33,.67)));room=mix(room,wc*.4,o*.7);}
              float bl=kind==1.?step(.8,h21(vec2(rnd,sd)))*step(mix(hi.y,lo.y,.25+.6*rnd),g.y):0.;z=mix(vec3(.97,.96,.93)*mix(.62,1.,lit),mix(room,vec3(.84,.8,.72)*mix(.6,.95,lit),bl),gl);gGlass=gl*in0*(1.-bl);gLit=gl*in0*(1.-.45*bl)*(kind==2.?.75:step(.52,h21(vec2(rnd*7.3,sd*3.1)))*(.55+.45*fract(rnd*5.7)))*(.75+.25*smoothstep(lo.y,hi.y,g.y));}
            c=mix(c,z,in0);
          }
        }
      }
      if(k==0&&uSnow>.01)c=mix(c,vec3(.88,.91,.95),uSnow*.94);
      diffuseColor.rgb=c;`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=mix(vec3(1.,.6,.26),vec3(1.,.84,.6),fract(vWall.z*23.))*gLit*uNight*.95;')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,.06,gGlass);')
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n{float l=dot(reflectedLight.indirectDiffuse,vec3(.3,.5,.2));reflectedLight.indirectDiffuse=mix(reflectedLight.indirectDiffuse,diffuseColor.rgb*l/max(dot(diffuseColor.rgb,vec3(.3,.5,.2)),.02),.6);}reflectedLight.indirectSpecular*=mix(.3,2.4,gGlass);');
  };
  return m;
}

export function makeSky() {
  const m = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { uSun: sunU, uT: clock, uDark: ENV.uDark, uDusk: ENV.uDusk, uGrey: ENV.uGrey, uStorm: ENV.uStorm, uCover: ENV.uCover, uHaze: ENV.uHaze, uFlash: ENV.uFlash, uFog: ENV.uFog, uGlow: ENV.uGlow },
    vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec3 d;uniform vec3 uSun,uFog,uGlow;uniform float uT,uDark,uDusk,uGrey,uStorm,uCover,uHaze,uFlash;${NOISE}
    float fbm(vec2 p){float a=.5,s=0.;mat2 r=mat2(.8,.6,-.6,.8);for(int i=0;i<6;i++){s+=a*vn(p);p=r*p*2.07+11.3;a*=.5;}return s;}
    void main(){vec3 v=normalize(d);float h=max(v.y,0.),s=max(dot(v,uSun),0.);vec2 flatv=normalize(v.xz+1e-5);float toSun=.5+.5*dot(flatv,normalize(uSun.xz));
      vec3 zen=vec3(.035,.17,.52),mid=vec3(.13,.42,.82),hor=mix(vec3(.55,.76,.92),vec3(1.,.8,.56),pow(toSun,3.)*(1.-uGrey));float west=pow(.5+.5*dot(flatv,normalize(uGlow.xz)),2.);
      zen=mix(zen,vec3(.05,.12,.34),uDusk*.7);mid=mix(mid,vec3(.42,.36,.56),uDusk*.75);hor=mix(hor,mix(vec3(.62,.48,.6),vec3(1.25,.5,.16),west),uDusk*.9);
      zen=mix(zen,vec3(.36,.4,.45),uGrey*.9);mid=mix(mid,vec3(.52,.56,.6),uGrey*.9);hor=mix(hor,vec3(.66,.7,.73),uGrey*.85);
      float dk=uDark*(1.-uDusk*.55);zen=mix(zen,vec3(.006,.012,.04),dk);mid=mix(mid,vec3(.014,.03,.085),dk);hor=mix(hor,vec3(.05,.075,.15),dk);float vis=(1.-uGrey)*(1.-uHaze);
      vec3 c=mix(mid,zen,smoothstep(.12,.85,h));c=mix(hor,c,1.-exp(-h*7.5));
      vec3 sc=mix(vec3(1.,.74,.42),vec3(.35,.45,.7),step(.75,uDark));c+=sc*(pow(s,5.)*.16+pow(s,40.)*.35)*vis*mix(1.,.35,step(.75,uDark));
      if(uDark>.4&&v.y>0.){vec3 a=abs(v);vec2 st=v.xz/(.35+v.y)*62.;vec2 ce=floor(st);float r=h21(ce);vec2 o=fract(st)-.5-(vec2(h21(ce+7.),h21(ce+13.))-.5)*.6;c+=vec3(.9,.95,1.)*step(.93,r)*smoothstep(.11,.0,length(o))*(.4+.6*fract(r*77.))*smoothstep(.4,1.,uDark)*vis*(.7+.3*sin(uT*3.+r*90.))*smoothstep(0.,.2,v.y);}
      if(v.y>.012){
        vec2 q=v.xz/(v.y+.10);float fade=smoothstep(.012,.16,v.y);
        float ci=fbm(q*vec2(.7,2.2)*.8+uT*.004+40.);c=mix(c,mix(vec3(1.,.97,.94),mix(vec3(1.2,.55,.35),vec3(.05,.07,.13),uDark*(1.-uDusk)),max(uDusk,uDark)),smoothstep(.52,.85,ci)*.42*fade*(1.-uGrey)); // Federwolken
        vec2 w=q*.62+vec2(uT*.006,uT*.002);float warp=fbm(w*.8+5.);float f=fbm(w+warp*.55),cover=smoothstep(.47,.62,f+uCover);
        float f2=fbm(w+warp*.55+normalize(uSun.xz)*.16);float light=clamp(.62+(f-f2)*3.2,0.,1.),thick=smoothstep(.55,.85,f);
        vec3 shade=mix(vec3(.50,.60,.78),vec3(1.05,1.01,.95),light);shade=mix(shade,shade*vec3(.80,.84,.94),thick*.55);shade=mix(shade,vec3(.55,.59,.63)*(.72+.5*f),uGrey*.9);shade=mix(shade,shade*mix(vec3(.9,.62,.6),vec3(1.5,.78,.45),west),uDusk*.8);shade=mix(shade,shade*vec3(.055,.075,.14)+vec3(.004,.007,.016),dk);shade+=vec3(.7,.75,1.)*uFlash*(.5+f);shade+=sc*pow(s,8.)*(1.-thick)*.6*vis*mix(1.,.3,uDark);shade=mix(shade,hor,1.-smoothstep(.02,.3,v.y));
        c=mix(c,shade,cover*fade*.96);
        c+=mix(vec3(1.,.9,.7)*pow(s,1800.)*14.,vec3(.9,.93,1.)*smoothstep(.99965,.9998,s)*1.1,step(.75,uDark))*(1.-cover*.9)*vis;
      }
      c*=1.-uStorm*.5;
      c=mix(c,uFog,clamp(uHaze*1.5*exp(-h*mix(9.,1.2,uHaze))+uHaze*uHaze*.75,0.,1.));
      gl_FragColor=vec4(c,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` });
  const s = new THREE.Mesh(new THREE.SphereGeometry(5950, 48, 28), m); s.frustumCulled = false; s.renderOrder = 5; return s;
}
