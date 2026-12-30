// The 3D half of the journey: the two product tubes, the dive, and the film stacks inside.
// Colours are authored in sRGB and written straight to the screen, so the tube artwork
// matches the product photo exactly.
import {
  WebGLRenderer, Scene, PerspectiveCamera, Group, Mesh, InstancedMesh,
  CylinderGeometry, CircleGeometry, TorusGeometry, PlaneGeometry,
  InstancedBufferAttribute, ShaderMaterial, TextureLoader, ImageBitmapLoader, Texture, Matrix4, Color, Vector2,
  BackSide, DoubleSide, NoColorSpace, LinearFilter, LinearMipmapLinearFilter,
} from 'three';
import { BEAT, wipeAt, clamp, range, lerp, smooth, easeOut, easeIn } from './timeline.js';

const TUBE_H = 15.2; // tube height, with the tube radius as 1
const TUNNEL = 90;
const SPACING = 10; // distance between two stations inside the tube
const HERO_FOV = 24;
const INSIDE_FOV = 62;
const rad = Math.PI / 180;

const SILVER = '#d5dde6', SILVER2 = '#aebbc9', GOLD = '#e6b040', TIN = '#7d7040', PET = '#eaf3f8';
const S = SILVER, s = SILVER2, G = GOLD;
// Bottom to top. A `dense` stack is hairline edges with air between them,
// fanned open around the lit sheet; the fanned sheets and the top one carry a name.
export const STACKS = [
  { layers: [S, s, S, s, S, s, S], spread: 0.96, tilt: 66, light: '#c9dcf2' },
  { layers: [S, G, s, S, G, s, S, G, s, G, S], spread: 1, tilt: 70, light: '#ffcf70' },
  { layers: [S, s, TIN], spread: 0.66, tilt: 62, light: '#c9b46a' },
  { layers: Array(150).fill(PET), dense: true, spread: 0.66, tilt: 76, light: '#e8f6ff' },
];
// Sheets and names follow the layer lab on sunkool.in/signature/qr: a 200px square, 3px
// corners, names in 9px bold capitals spaced .11em, 13px from the side and 11px from the front.
const SIDE = 0.8, PX = SIDE / 200;
const LABELS = ['Silver', 'Gold', 'Titanium nitride', '150+ nano PET'];
const LABEL_ROW = { [SILVER]: 0, [SILVER2]: 0, [GOLD]: 1, [TIN]: 2, [PET]: 3 };
const LABEL_CELL = [1280, 192], LABEL_FONT = 64; // texture pixels per name; 64 of them make 9px
const GLOW = 30 * PX; // room around the sheet for the orange glow
// The sheets lie back by `tilt` and are turned by TURN, so each one floats as a slim diamond
// and shows the sheet below through it.
const TURN = 22;

/* ---------- Shaders ---------- */

const tubeShader = {
  vertexShader: `
    varying vec2 vUv; varying float vY;
    void main(){ vUv=uv; vec4 w=modelMatrix*vec4(position,1.); vY=w.y; gl_Position=projectionMatrix*viewMatrix*w; }`,
  fragmentShader: `
    uniform sampler2D map; uniform float uReveal, uFlip; varying vec2 vUv; varying float vY;
    void main(){
      vec3 c=texture2D(map, vec2(mix(vUv.x,1.-vUv.x,uFlip), vUv.y)).rgb;
      // On load a light climbs the tubes and leaves them lit.
      float edge=uReveal*20.-2.;
      float h=abs(vY);
      float lit=smoothstep(edge+1.6,edge-1.6,h);
      float glow=exp(-pow((h-edge)*.7,2.))*(1.-smoothstep(.85,1.,uReveal));
      c=c*lit+c*glow*1.4;
      if(vY<0.) c*=.34*exp(vY*.42);
      gl_FragColor=vec4(c,1.);
    }`,
};

const rimShader = {
  vertexShader: `
    varying vec3 vN; varying float vY;
    void main(){ vN=normalize(normalMatrix*normal); vec4 w=modelMatrix*vec4(position,1.); vY=w.y; gl_Position=projectionMatrix*viewMatrix*w; }`,
  fragmentShader: `
    uniform float uReveal; varying vec3 vN; varying float vY;
    void main(){
      vec3 n=normalize(vN);
      float band=.5+.5*sin(n.x*7.+n.y*5.);
      vec3 c=mix(vec3(.26,.27,.29),vec3(.93,.94,.95),band*band);
      c=mix(c,vec3(.98,.5,.16),smoothstep(.25,.95,-n.x)*.8);
      c=mix(c,vec3(.55,.66,.85),smoothstep(.4,1.,n.x)*.5);
      c*=smoothstep(.5,.85,uReveal);
      if(vY<-.05) c*=.25*exp(vY*.42);
      gl_FragColor=vec4(c,1.);
    }`,
};

// Black metal lid: the logo on top, a silver grip band around the side.
const lidShader = {
  vertexShader: `
    varying vec3 vN, vP; varying vec2 vUv;
    void main(){ vUv=uv; vP=position; vN=normalize(normalMatrix*normal); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
  fragmentShader: `
    uniform sampler2D logo; uniform float uReveal, uTopFace; varying vec3 vN, vP; varying vec2 vUv;
    void main(){
      vec3 n=normalize(vN)*(gl_FrontFacing?1.:-1.); vec3 c;
      if(uTopFace>.5){
        vec2 p=vP.xy; float r=length(p), a=atan(p.y,p.x);
        float sheen=pow(abs(cos(a-.9)),10.)+.55*pow(abs(cos(a+.75)),16.);
        c=vec3(.045,.05,.054)+sheen*vec3(.13,.145,.165)*smoothstep(.0,.7,r);
        c+=.012*sin(r*260.);
        float aa=fwidth(r)*1.2;
        float ring=1.-smoothstep(.007,.007+aa,abs(r-.86));
        c=mix(c,vec3(.957,.459,.129),ring);
        c=mix(c,vec3(.8,.82,.85),smoothstep(.955-aa,.955+aa,r));
        vec2 q=p/vec2(1.36,.323)+.5;
        if(q.x>0.&&q.x<1.&&q.y>0.&&q.y<1.){ vec4 t=texture2D(logo,q); c=mix(c,t.rgb,t.a); }
        if(!gl_FrontFacing) c=vec3(.07,.075,.08)+sheen*.08;
      } else {
        float band=.5+.5*sin(n.x*7.+1.2);
        c=mix(vec3(.05,.055,.06),vec3(.36,.38,.41),band*band);
        float grip=.72+.28*sin(vUv.x*6.2832*90.);
        float metal=smoothstep(.70,.74,vUv.y)+1.-smoothstep(.10,.14,vUv.y);
        c=mix(c*grip,mix(vec3(.3),vec3(.93,.94,.95),band*band),clamp(metal,0.,1.));
        c=mix(c,vec3(.98,.45,.12),smoothstep(.35,1.,-n.x)*.75);
        c=mix(c,vec3(.5,.62,.82),smoothstep(.45,1.,n.x)*.45);
        if(!gl_FrontFacing) c=vec3(.05);
      }
      gl_FragColor=vec4(c*smoothstep(.55,.9,uReveal),1.);
    }`,
};

// The film roll. One grid is bent into four parts: the core wall, the outside, the wound
// edge on top, and the free end peeling away (uPeel). uInner grows as the roll loosens, uCone telescopes the turns.
const rollShader = {
  vertexShader: `
    uniform float uPart, uInner, uOuter, uTop, uBottom, uCone, uPeel; varying vec2 vUv; varying float vDist, vR;
    void main(){
      vUv=uv; float a=uv.x*6.2831853, r, z;
      if(uPart<.5){ r=uInner; z=mix(uTop+uCone,uBottom,uv.y); }
      else if(uPart<1.5){ r=uOuter; z=mix(uTop,uBottom,uv.y); }
      else if(uPart<2.5){ r=mix(uInner,uOuter,uv.y); z=uTop+uCone*(1.-uv.y); }
      else {
        a=-.75-uv.x*(.5+1.75*uPeel);
        r=uOuter+.012+.62*uPeel*pow(uv.x,1.7);
        z=mix(uTop,min(uTop,.1),uv.y);
      }
      vR=r; vec4 mv=modelViewMatrix*vec4(cos(a)*r,sin(a)*r,z,1.); vDist=-mv.z; gl_Position=projectionMatrix*mv;
    }`,
  fragmentShader: `
    uniform float uPart, uInner, uOuter, uSpin, uLit, uPeel; varying vec2 vUv; varying float vDist, vR;
    float hash(float n){ return fract(sin(n*91.7)*4375.85); }
    float gloss(float a){
      return pow(abs(cos(a-.95)),14.)+.7*pow(abs(cos(a+.55)),22.)+.35*pow(abs(cos(a-2.1)),30.);
    }
    void main(){
      float a=vUv.x*6.2831853, alpha=1.; vec3 c;
      vec3 silver=vec3(.80,.87,.95), smoke=vec3(.05,.085,.115), amber=vec3(.96,.5,.16);
      if(uPart>2.5){
        // Free end: a see-through tinted sheet with soft reflections.
        float s=vUv.x*3.+vUv.y*.55;
        float g=smoothstep(.55,1.,.5+.5*sin(s*2.3+.4))*.8+smoothstep(.9,1.,.5+.5*sin(s*5.1))*.35;
        c=vec3(.10,.19,.27)+silver*g*.62;
        vec2 e=vec2(1.-vUv.x,min(vUv.y,1.-vUv.y)), w=fwidth(vUv)*1.6;
        float rim=max(1.-smoothstep(0.,w.x,e.x),1.-smoothstep(0.,w.y,e.y));
        c=mix(c,silver,rim*.85);
        alpha=mix(.5+.35*g,1.,rim)*smoothstep(0.,.08,uPeel);
      } else if(uPart>1.5){
        // Wound edge: every line is one turn of film.
        const float TURNS=42.;
        float s=vUv.y*TURNS-vUv.x-uSpin, f=fract(s), id=floor(s), w=fwidth(s);
        float line=1.-smoothstep(.16,.16+max(w,.08),abs(f-.5));
        line=mix(line,.36,smoothstep(.35,.9,w));
        float g=gloss(a+.10*(hash(id)-.5));
        c=smoke*(.7+1.1*hash(id+3.))+line*(.09+.62*g)*silver;
        c=mix(c,c*amber*1.9,smoothstep(.1,1.,-cos(a))*.42);
        c+=silver*.7*(1.-smoothstep(.0,.03,vUv.y));
      } else {
        float g=gloss(a);
        float ripple=.5+.5*sin(a*3.+vUv.y*5.);
        c=smoke*(1.+.7*ripple)+silver*g*.62;
        c=mix(c,c*amber*1.9,smoothstep(.1,1.,-cos(a))*.42);
        // The free end of the film, running down the roll.
        float d=abs(fract(vUv.x+uSpin+.5)-.5)*6.2831853*vR;
        c+=silver*.55*(1.-smoothstep(.003,.003+fwidth(d)*1.5,d));
        if(uPart<.5){ c*=exp(-max(vDist-1.,0.)*.16); c+=silver*.5*(1.-smoothstep(0.,.012,vUv.y)); }
      }
      gl_FragColor=vec4(c*uLit,alpha);
    }`,
};

// The wall of the tunnel: the triangle print from the label, turned inside out.
const wallShader = {
  vertexShader: `
    varying vec2 vUv; varying float vDepth, vDist;
    void main(){
      vUv=uv; vDepth=(1.-uv.y)*${TUNNEL.toFixed(1)};
      vec4 mv=modelViewMatrix*vec4(position,1.); vDist=-mv.z; gl_Position=projectionMatrix*mv;
    }`,
  fragmentShader: `
    uniform float uTime, uHeat, uLimit, uDim; uniform vec3 uLight; varying vec2 vUv; varying float vDepth, vDist;
    float hash(vec2 p){ p=fract(p*vec2(123.34,345.45)); p+=dot(p,p+34.345); return fract(p.x*p.y); }
    void main(){
      if(vDepth>uLimit) discard;
      const float N=24.;
      vec2 p=vec2(vUv.x*N, vDepth/.227);
      p.x-=p.y*.5;
      vec2 cell=floor(p), f=fract(p);
      cell.x=mod(cell.x,N);
      float up=step(1.,f.x+f.y);
      vec2 q=mix(f,1.-f,up);
      float d=min(min(q.x,q.y),1.-q.x-q.y);
      float aa=fwidth(vDepth)*2.2+.02;
      float tri=smoothstep(.05,.05+aa,d);
      float r=hash(cell+up*.37);
      float flick=.65+.35*sin(uTime*(.4+r)+r*40.);
      float on=smoothstep(.42,.95,r);
      vec3 cool=vec3(.42,.52,.62), warm=vec3(.96,.46,.13);
      vec3 tint=mix(cool,warm,uHeat);
      vec3 c=vec3(.018,.021,.023)+tri*on*flick*mix(vec3(.24,.26,.28),tint,.42)*.55;
      c+=uLight*.10*exp(-abs(vDist-2.6)*.9);
      float fog=exp(-vDist*.17);
      float mouth=smoothstep(0.,2.2,vDepth);
      c=c*fog+(1.-mouth)*tint*.12;
      gl_FragColor=vec4(c*uDim,1.);
    }`,
};

const sheetShader = {
  vertexShader: `
    attribute vec3 aColor; attribute float aRow, aLit, aBody; uniform float uCentre;
    varying vec2 vP; varying vec3 vC; varying float vRow, vDist, vLit, vBody;
    void main(){
      vBody=aBody; vP=position.xy+${(SIDE / 2).toFixed(4)}; vC=aColor; vRow=aRow; vLit=aLit;
      vec4 mv=modelViewMatrix*instanceMatrix*vec4(position,1.); vDist=-mv.z;
      // Drawn without perspective, so every sheet has the same shape.
      float even=mv.z/uCentre;
      mv.xy*=even;
      // The same w at every corner, or the GPU bends the outline and the name.
      gl_Position=projectionMatrix*mv/even;
    }`,
  fragmentShader: `
    uniform sampler2D uNames; uniform float uOpacity, uOpen, uTall, uPitch;
    varying vec2 vP; varying vec3 vC; varying float vRow, vDist, vLit, vBody;
    void main(){
      const float SIDE=${SIDE.toFixed(4)}, PX=${PX.toFixed(6)}, R=3.*PX;
      const vec3 ORANGE=vec3(.961,.541,.235);
      // Everything is measured on the sheet itself, so it leans and turns with it.
      vec2 u=vP/SIDE, p=vP;
      vec2 q=abs(p-SIDE*.5)-SIDE*.5+R;
      float sd=length(max(q,0.))+min(max(q.x,q.y),0.)-R, aa=fwidth(sd);
      float shape=1.-smoothstep(-aa*.5,aa*.5,sd);

      // Metallic sweep at 150 degrees: light, the layer's own colour, its shadow, light again.
      float g=.5+((u.x-.5)*.5+(.5-u.y)*.866)/1.366;
      vec3 c=mix(mix(vC,vec3(1.),.62),vC,smoothstep(0.,.45,g));
      c=mix(c,vC*mix(.5,.7,vLit),smoothstep(.45,.70,g));
      c=mix(c,mix(vC,vec3(1.),.3),smoothstep(.70,1.,g));

      // Film has no thickness to see, only a hairline where light catches the two near edges.
      // Packed closer than the screen can draw, the lines thin out instead of filling in, so a
      // dense stack stays airy.
      float ay=fwidth(p.y), ax=fwidth(p.x);
      float front=max(1.-smoothstep(.4*ay,1.6*ay,p.y),.55*(1.-smoothstep(.4*ax,1.6*ax,SIDE-p.x)))*shape;
      front*=mix(clamp(uPitch/(2.2*ay),.12,1.),1.,vBody);
      c=mix(c,mix(vC,vec3(1.),.5),front*mix(1.,.6,vBody));

      vec2 l=vec2(p.x-13.*PX,(p.y-9.*PX)/uTall)/(PX*9./${LABEL_FONT.toFixed(1)})/vec2(${LABEL_CELL.map((v) => v.toFixed(1)).join(',')});
      float ink=texture2D(uNames,vec2(l.x,(3.-vRow+l.y)/4.)).a*vBody;
      ink*=step(0.,l.x)*step(l.x,1.)*step(0.,l.y)*step(l.y,1.);
      float pale=step(.55,dot(vC,vec3(.3,.59,.11)));
      vec3 inkColor=mix(vec3(1.),vec3(.10,.11,.125),pale*smoothstep(.4,.6,max(vLit,1.-uOpen)));
      c=mix(c,inkColor,ink);

      float border=smoothstep(-.5*PX-aa,-.5*PX,sd);
      c=mix(c,mix(mix(c,vec3(1.),.3),ORANGE,vLit),border);
      float al=mix(1.,.7,uOpen*(1.-vLit));
      al=max(al,ink*mix(.92,1.,vLit))*mix(.004,1.,vBody);
      al=max(al,front*mix(.85,.8,vBody));
      al=max(al,border*mix(.03,.16,vBody));

      float glow=vLit*pow(clamp(1.-sd/${GLOW.toFixed(4)},0.,1.),2.2)*.85;
      float a=mix(glow,al,shape);
      if(a<.004) discard;
      gl_FragColor=vec4(mix(mix(c,ORANGE,vLit),c,shape),a*uOpacity*smoothstep(.12,.95,vDist));
    }`,
};

// The end of the tunnel: a round opening onto the cabin, then film sliding over the glass.
const cabinShader = {
  vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }`,
  fragmentShader: `
    uniform sampler2D before, after; uniform vec2 uSize; uniform float uRadius, uWipe, uZoom, uPxr; varying vec2 vUv;
    void main(){
      vec2 px=(vUv-.5)*uSize;
      float r=length(px);
      float mask=1.-smoothstep(uRadius-1.5/uPxr,uRadius,r);
      if(mask<=0.) discard;
      // Same as object-fit: cover with object-position 40% 32%: tall photos, so a wide screen
      // is framed on the windshield, the sun and the mirror.
      float va=uSize.x/uSize.y, ia=941./1672.;
      vec2 s=va>ia?vec2(1.,ia/va):vec2(va/ia,1.);
      vec2 uv=.5+(vUv-.5)*s/uZoom+vec2((s.x-1.)*.1,(1.-s.y)*.18);
      float x=vUv.x-uWipe;
      vec3 c=x<0.?texture2D(after,uv).rgb:texture2D(before,uv).rgb;
      float on=smoothstep(0.,.02,uWipe)*(1.-smoothstep(.97,1.,uWipe));
      c=mix(c,vec3(1.),on*(x<0.?.42*smoothstep(-90./uSize.x,0.,x):0.));
      c=mix(c,vec3(1.),on*(1.-smoothstep(.5,1.5,abs(x*uSize.x))));
      // Shade behind the header, so the logo reads against the sky.
      c*=1.-.78*(1.-smoothstep(30.,190.,(1.-vUv.y)*uSize.y));
      gl_FragColor=vec4(c,mask);
    }`,
};

// Darkens the picture behind the copy. CSS gradients did this at first, but Chrome stalls for
// up to 250 ms the first time it draws one mid-scroll.
const shadeShader = {
  vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }`,
  fragmentShader: `
    uniform float uTop, uFeather, uBottom, uCenter; varying vec2 vUv;
    void main(){
      float a=uBottom*.92*(1.-smoothstep(uTop,uTop+uFeather,vUv.y));
      a=max(a,uCenter*.72*(1.-smoothstep(.05,.62,length((vUv-.5)*vec2(1.1,1.3)))));
      a+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5)/255.;
      gl_FragColor=vec4(.02,.0235,.0235,a);
    }`,
};

/* ---------- Scene ---------- */

function loadTexture(url, renderer) {
  return new TextureLoader().loadAsync(url).then((t) => {
    t.colorSpace = NoColorSpace;
    t.minFilter = LinearMipmapLinearFilter;
    t.magFilter = LinearFilter;
    t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    return t;
  });
}

export async function createScene(canvas) {
  const renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setClearColor('#050606');
  // The names are painted with the page font, so give it a moment to arrive.
  const fontReady = Promise.race([
    document.fonts.load('700 88px Inter').catch(() => {}),
    new Promise((done) => { setTimeout(done, 2500); }),
  ]);
  const [mapA, mapB, logo] = await Promise.all([
    loadTexture('./img/tube-a.webp', renderer),
    loadTexture('./img/tube-b.webp', renderer),
    loadTexture('./img/ultra-edge-logo.webp', renderer),
  ]);
  await fontReady;

  const scene = new Scene();
  const camera = new PerspectiveCamera(HERO_FOV, 1, 0.05, 200);
  camera.rotation.order = 'YXZ';

  /* Tubes, with a mirrored copy below the floor as their reflection */
  const reveal = { value: 0 };
  const outside = new Group();
  const front = new CylinderGeometry(1, 1, TUBE_H, 64, 1, true, -Math.PI / 2, Math.PI);
  const back = new CylinderGeometry(1, 1, TUBE_H, 64, 1, true, Math.PI / 2, Math.PI);
  const lip = new TorusGeometry(0.985, 0.032, 12, 96);
  const rimMaterial = new ShaderMaterial({ ...rimShader, uniforms: { uReveal: reveal } });

  const baseRings = [];
  function makeTube(map) {
    const tube = new Group();
    [[front, 0], [back, 1]].forEach(([geometry, flip]) => {
      const mesh = new Mesh(geometry, new ShaderMaterial({
        ...tubeShader, side: DoubleSide, uniforms: { map: { value: map }, uReveal: reveal, uFlip: { value: flip } },
      }));
      mesh.position.y = TUBE_H / 2;
      tube.add(mesh);
    });
    [0.03, TUBE_H].forEach((y) => {
      const ring = new Mesh(lip, rimMaterial);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = y;
      tube.add(ring);
      if (y < 1) baseRings.push(ring);
    });
    return tube;
  }

  const LID_R = 1.045, LID_H = 0.62, LID_LIP = 0.07; // LIP: how far it stands above the tube
  function makeLid() {
    const lid = new Group();
    const part = (geometry, top) => new Mesh(geometry, new ShaderMaterial({
      ...lidShader, side: DoubleSide, uniforms: { logo: { value: logo }, uReveal: reveal, uTopFace: { value: top } },
    }));
    const side = part(new CylinderGeometry(LID_R, LID_R, LID_H, 96, 1, true), 0);
    side.position.y = LID_LIP - LID_H / 2;
    const top = part(new CircleGeometry(LID_R, 96), 1);
    top.rotation.x = -Math.PI / 2;
    top.position.y = LID_LIP;
    lid.add(side, top);
    lid.position.y = TUBE_H;
    return lid;
  }
  let lid;

  for (const flip of [1, -1]) {
    const pair = new Group();
    const upright = makeTube(mapA);
    const leaning = makeTube(mapB);
    leaning.scale.setScalar(0.95);
    leaning.position.set(7.5, 0.36, 0);
    leaning.rotation.z = 22.4 * rad;
    if (flip === 1) {
      lid = makeLid();
      upright.add(lid);
      leaning.add(makeLid());
    }
    pair.add(upright, leaning);
    pair.scale.y = flip;
    outside.add(pair);
  }
  scene.add(outside);

  /* Inside. Local -z runs down the tube, starting at its mouth. */
  const inside = new Group();
  inside.position.y = TUBE_H;
  inside.rotation.x = -Math.PI / 2;
  scene.add(inside);

  const wall = new ShaderMaterial({
    ...wallShader, side: BackSide,
    uniforms: { uTime: { value: 0 }, uHeat: { value: 1 }, uLimit: { value: TUBE_H }, uDim: { value: 1 }, uLight: { value: new Color(0, 0, 0) } },
  });
  const tunnel = new Mesh(new CylinderGeometry(0.965, 0.965, TUNNEL, 96, 60, true), wall);
  tunnel.position.y = TUBE_H - TUNNEL / 2;
  scene.add(tunnel);

  // The roll is over before the first station starts, so it never touches the layer animation.
  const ROLL_OUTER = 0.9, ROLL_LENGTH = 5.4;
  const rollUniforms = {
    uInner: { value: 0.3 }, uOuter: { value: ROLL_OUTER }, uTop: { value: 0 }, uBottom: { value: 0 },
    uCone: { value: 0 }, uSpin: { value: 0 }, uLit: { value: 0 }, uPeel: { value: 0 },
  };
  const roll = new Group();
  const rollGrid = new PlaneGeometry(1, 1, 128, 12);
  [0, 1, 2, 3].forEach((part) => {
    const mesh = new Mesh(rollGrid, new ShaderMaterial({ ...rollShader, side: DoubleSide, transparent: part === 3, depthWrite: part !== 3, uniforms: { ...rollUniforms, uPart: { value: part } } }));
    mesh.frustumCulled = false;
    roll.add(mesh);
  });
  inside.add(roll);

  const labels = document.createElement('canvas');
  [labels.width, labels.height] = [LABEL_CELL[0], LABEL_CELL[1] * LABELS.length];
  const pen = labels.getContext('2d');
  pen.font = `700 ${LABEL_FONT}px ${getComputedStyle(document.documentElement).fontFamily}`;
  pen.fillStyle = '#fff';
  const TRACK = 0.11 * LABEL_FONT, LINE = 1.35 * LABEL_FONT, ROOM = (174 / 9) * LABEL_FONT;
  // Letters are placed one by one, because Safari has no letter-spacing for canvas text.
  // Measuring from the start of the line keeps the font's own kerning.
  const measure = (text) => pen.measureText(text).width;
  const place = (text, y) => {
    const letters = [...text];
    if (y !== null) letters.forEach((ch, i) => pen.fillText(ch, measure(letters.slice(0, i + 1).join('')) - measure(ch) + i * TRACK, y));
    return measure(text) + letters.length * TRACK;
  };
  LABELS.forEach((label, i) => {
    const lines = [''];
    `ULTRA EDGE · ${label}`.toUpperCase().split(/(?<=[ -])/).forEach((word) => {
      const longer = lines[lines.length - 1] + word;
      if (place(longer.trimEnd(), null) > ROOM) lines.push(word);
      else lines[lines.length - 1] = longer;
    });
    lines.reverse().forEach((line, k) => place(line.trimEnd(), LABEL_CELL[1] * (i + 1) - LINE * k - 0.32 * LABEL_FONT));
  });
  const names = new Texture(labels);
  names.colorSpace = NoColorSpace;
  names.minFilter = LinearMipmapLinearFilter;
  names.magFilter = LinearFilter;
  names.anisotropy = Math.min(16, renderer.capabilities.getMaxAnisotropy());
  names.needsUpdate = true;
  renderer.initTexture(names);

  const sheet = new PlaneGeometry(1, 1);
  const matrix = new Matrix4();
  const stacks = STACKS.map((def, i) => {
    const n = def.layers.length;
    const tilt = def.tilt * rad;
    const geometry = sheet.clone().scale(SIDE + 2 * GLOW, SIDE + 2 * GLOW, 1);
    const colors = new Float32Array(n * 3);
    const row = new Float32Array(n);
    def.layers.forEach((hex, k) => {
      const v = parseInt(hex.slice(1), 16);
      colors.set([(v >> 16) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255], k * 3);
      row[k] = LABEL_ROW[hex];
    });
    geometry.setAttribute('aColor', new InstancedBufferAttribute(colors, 3));
    geometry.setAttribute('aRow', new InstancedBufferAttribute(row, 1));
    const lit = new InstancedBufferAttribute(new Float32Array(n), 1);
    geometry.setAttribute('aLit', lit);
    // 1: a full sheet with its name. 0: only its hairline edge, inside a dense stack.
    const body = new InstancedBufferAttribute(new Float32Array(n).fill(1), 1);
    geometry.setAttribute('aBody', body);
    const material = new ShaderMaterial({
      ...sheetShader, transparent: true, depthWrite: false, side: DoubleSide,
      uniforms: { uNames: { value: names }, uOpacity: { value: 0 }, uOpen: { value: 0 }, uTall: { value: Math.max(1, 0.45 / Math.cos(tilt)) }, uPitch: { value: 1 }, uCentre: { value: -1 } },
    });
    const mesh = new InstancedMesh(geometry, material, n);
    mesh.frustumCulled = false;
    const holder = new Group();
    holder.position.z = -SPACING * (i + 1);
    holder.rotation.set(-tilt, 0, -TURN * rad); // never changes, so the sheets always line up
    holder.add(mesh);
    inside.add(holder);
    return { mesh, holder, material, n, def, lit, body, tilt, light: hexToVec(def.light) };
  });

  const cabin = new Mesh(new PlaneGeometry(2, 2), new ShaderMaterial({
    ...cabinShader, transparent: true, depthTest: false, depthWrite: false,
    uniforms: {
      before: { value: null }, after: { value: null }, uSize: { value: new Vector2(1, 1) },
      uRadius: { value: 0 }, uWipe: { value: 0 }, uZoom: { value: 1 }, uPxr: { value: 1 },
    },
  }));
  cabin.frustumCulled = false;
  cabin.renderOrder = 10;
  cabin.visible = false;
  scene.add(cabin);

  const shade = new Mesh(new PlaneGeometry(2, 2), new ShaderMaterial({
    ...shadeShader, transparent: true, depthTest: false, depthWrite: false,
    uniforms: { uTop: { value: 0 }, uFeather: { value: 0.12 }, uBottom: { value: 0 }, uCenter: { value: 0 } },
  }));
  shade.frustumCulled = false;
  shade.renderOrder = 20;
  scene.add(shade);

  // Decoded off the main thread and uploaded ahead of time.
  let cabinReady = false, cabinAsked = false;
  function loadCabin() {
    if (cabinAsked) return;
    cabinAsked = true;
    const loader = new ImageBitmapLoader().setOptions({ imageOrientation: 'flipY', premultiplyAlpha: 'none' });
    Promise.all(['before', 'after'].map(async (name) => {
      const t = new Texture(await loader.loadAsync(`./img/cabin-${name}.webp`));
      t.colorSpace = NoColorSpace;
      t.flipY = false;
      t.generateMipmaps = false;
      t.minFilter = LinearFilter;
      t.needsUpdate = true;
      renderer.initTexture(t);
      cabin.material.uniforms[name].value = t;
    })).then(() => { cabinReady = true; }).catch((error) => { cabinAsked = false; console.error(error); });
  }

  function hexToVec(hex) {
    const v = parseInt(hex.slice(1), 16);
    return new Color().setRGB((v >> 16) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255, NoColorSpace);
  }

  /* ---------- Layout ---------- */

  // On phones the product has to fit between the header and the copy, so main.js passes in
  // where the copy starts (in px) for the hero and for the technology panels.
  const HEADER = 70;
  let width = 1, height = 1, wide = false;
  let heroLine = 0, techLine = 0; // where the copy starts, measured from the bottom, 0 to 1
  let heroHalf = 10, heroOy = 0, techOy = 0, techZoom = 1;
  function resize(w, h, heroTop, techTop) {
    width = w;
    height = h;
    wide = w / h > 0.9;
    const phone = Math.min(screen.width, screen.height) <= 600;
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, phone ? 1.75 : 2));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    heroLine = 1 - heroTop / h;
    techLine = 1 - techTop / h;
    if (wide) {
      heroHalf = Math.max(20, 12.4 / camera.aspect) / 2;
      heroOy = techOy = 0;
      techZoom = 1;
    } else {
      const heroRoom = heroTop - HEADER, techRoom = techTop - HEADER;
      const unitsPerPx = Math.max(16.6 / heroRoom, 12.2 / w);
      heroHalf = unitsPerPx * h / 2;
      heroOy = 0.5 - (HEADER + heroRoom / 2) / h - 0.55 / unitsPerPx / h;
      techOy = 0.5 - (HEADER + techRoom / 2) / h;
      techZoom = Math.min(1, techRoom / (h * 0.5));
    }
    cabin.material.uniforms.uSize.value.set(w, h);
    cabin.material.uniforms.uPxr.value = renderer.getPixelRatio();
  }

  // Distance travelled down the tube. 0 is the mouth, positive is above it.
  function travel(b) {
    if (b < BEAT.stations) return lerp(5, -4, easeIn(range(b, BEAT.dive, BEAT.stations)));
    if (b < BEAT.results) {
      const x = (b - BEAT.stations) / BEAT.station;
      const i = Math.floor(x), t = x - i;
      const local = t < 0.26 ? lerp(6, 2.65, easeOut(t / 0.26))
        : t < 0.74 ? lerp(2.65, 2.35, (t - 0.26) / 0.48)
          : lerp(2.35, -4, easeIn((t - 0.74) / 0.26));
      return -SPACING * (i + 1) + local;
    }
    return -44 - 9 * (b - BEAT.results);
  }

  /** Draws the scene at a point of the timeline. Returns how many layers each stack shows. */
  function render(b, time, revealed) {
    reveal.value = revealed;
    wall.uniforms.uTime.value = time;

    // Camera: climb to a view over the lid, tip over to face down, then drop in.
    const climb = smooth(range(b, BEAT.rise, BEAT.lid + 0.15));
    const turn = smooth(range(b, BEAT.turn, BEAT.dive - 0.1));
    const rise = 0.56 * climb + 0.44 * turn;
    const pitch = rise * Math.PI / 2;
    const fov = lerp(HERO_FOV, INSIDE_FOV, rise);
    const z = travel(b);
    const LID_VIEW = wide ? 3.6 : 4.3; // half the height seen while the lid opens
    const reach = Math.exp(lerp(
      lerp(Math.log(heroHalf), Math.log(LID_VIEW), climb),
      Math.log(5 * Math.tan(INSIDE_FOV / 2 * rad)), turn));
    const distance = b < BEAT.dive ? reach / Math.tan(fov / 2 * rad) : z;
    camera.fov = fov;
    camera.position.set(
      lerp(3.55, 0, climb),
      lerp(7.1, TUBE_H, climb) + distance * Math.sin(pitch),
      distance * Math.cos(pitch),
    );
    camera.rotation.set(-pitch, 0, 0);

    // Leave room for the copy: beside it on wide screens, below it on phones.
    const heroShift = 1 - climb;
    const techShift = smooth(range(b, BEAT.stations - 0.3, BEAT.stations + 0.5)) * (1 - smooth(range(b, BEAT.results - 0.5, BEAT.results)));
    const ox = wide ? -0.2 * heroShift - 0.2 * techShift : 0;
    const oy = heroOy * heroShift + techOy * techShift;
    camera.zoom = lerp(1, techZoom, techShift);
    camera.setViewOffset(width, height, ox * width, oy * height, width, height);

    const isInside = z < 0.1 && b > BEAT.dive;
    outside.visible = !isInside;
    baseRings.forEach((ring) => { ring.visible = rise < 0.7; }); // else seen through the open mouth
    tunnel.visible = b > BEAT.rise;
    wall.uniforms.uLimit.value = isInside ? 1e3 : TUBE_H - 0.1;

    // Lid: unscrew and lift, then swing out of frame.
    const unscrew = smooth(range(b, BEAT.lid, BEAT.lid + 0.65));
    const away = range(b, BEAT.lid + 0.5, BEAT.turn + 0.45);
    const swing = away * away * (2 - away);
    lid.visible = away < 1;
    lid.position.set(-swing * (LID_VIEW * camera.aspect + 2.6), TUBE_H + 0.95 * unscrew + 1.1 * swing, 0);
    lid.rotation.set(0, 0, 0);
    lid.rotateZ(swing * 1.5);
    lid.rotateY(unscrew * 3.6);

    // Roll: slides up as the lid clears, then loosens around the camera on the way in.
    roll.visible = b > BEAT.lid && b < BEAT.stations;
    if (roll.visible) {
      const out = smooth(range(b, BEAT.roll, BEAT.dive - 0.25));
      const loosen = smooth(range(b, BEAT.dive + 0.1, BEAT.stations - 0.05));
      const top = lerp(-0.35, 1.45, out);
      rollUniforms.uTop.value = top;
      rollUniforms.uBottom.value = top - ROLL_LENGTH;
      rollUniforms.uCone.value = 0.5 * out * (1 - 0.6 * loosen);
      rollUniforms.uInner.value = lerp(0.3, 0.84, loosen);
      rollUniforms.uPeel.value = smooth(range(b, BEAT.roll + 0.45, BEAT.dive));
      rollUniforms.uSpin.value = 0.9 * out + 2.2 * loosen;
      rollUniforms.uLit.value = lerp(0.25, 1, smooth(range(b, BEAT.lid + 0.1, BEAT.roll + 0.5)));
    }

    // The light goes from orange to cool as each film does its work.
    wall.uniforms.uHeat.value = 1 - smooth(range(b, BEAT.stations, BEAT.results));
    const light = wall.uniforms.uLight.value.setRGB(0, 0, 0, NoColorSpace);

    const counts = stacks.map((st, i) => {
      const t = (b - BEAT.stations) / BEAT.station - i;
      st.holder.visible = t > -0.12 && t < 0.97;
      if (!st.holder.visible) return t > 0.5 ? st.n : 0;

      const { dense } = st.def;
      const open = smooth(range(t, 0.22, 0.46));
      st.material.uniforms.uOpacity.value = range(t, -0.12, 0.08) * (1 - range(t, 0.76, 0.88));

      // Layers lift off one after another, keeping the stack centred.
      // Closed, only the cut edges show, one above the other.
      const gap = st.def.spread / (st.n - 1), closed = dense ? gap * 0.3 : 3 * PX;
      const step = lerp(closed, gap, open); // the same everywhere, so the stack is always even
      const count = 1 + Math.round(open * (st.n - 1));
      // One sheet at a time lights up, from the bottom of the stack to the top.
      const u = st.material.uniforms;
      const lighting = smooth(range(t, 0.38, 0.46));
      u.uOpen.value = smooth(range(open, 0.35, 0.85));
      u.uPitch.value = step * Math.tan(st.tilt);
      u.uCentre.value = st.holder.position.z - z;
      const run = lerp(16, 132, range(t, 0.4, 0.78)); // rests on whole sheets, so one is always fully lit
      const at = dense ? Math.floor(run) + smooth(range(run % 1, 0.35, 0.65)) : range(t, 0.42, 0.68) * (st.n - 1);
      const fan = dense ? 0.5 * smooth(range(t, 0.34, 0.46)) : 0; // room made around the lit sheet
      for (let k = 0; k < st.n; k++) {
        st.lit.array[k] = lighting * (1 - smooth(range(Math.abs(at - k), 0.35, 0.65)));
        if (dense) st.body.array[k] = k === st.n - 1 ? 1 : lighting * (1 - smooth(range(Math.abs(at - k), 1.6, 3)));
        const lift = fan * (smooth(clamp((k - at) / 6 + 0.5)) - 0.5);
        st.mesh.setMatrixAt(k, matrix.makeTranslation(0, 0, (k - (st.n - 1) / 2) * step + lift));
      }
      st.lit.needsUpdate = true;
      st.body.needsUpdate = dense;
      st.mesh.instanceMatrix.needsUpdate = true;

      const strength = smooth(range(t, 0.05, 0.3)) * (1 - range(t, 0.8, 0.97));
      light.r += st.light.r * strength;
      light.g += st.light.g * strength;
      light.b += st.light.b * strength;
      return t < 0.2 ? 0 : count;
    });

    const open = range(b, BEAT.exit, BEAT.wipe - 0.1);
    cabin.visible = open > 0 && cabinReady;
    if (cabin.visible) {
      const u = cabin.material.uniforms;
      u.uRadius.value = open ** 2.2 * Math.hypot(width, height) * 0.52;
      u.uZoom.value = 1.25 - 0.25 * smooth(open);
      u.uWipe.value = wipeAt(b);
      if (open >= 1) tunnel.visible = false;
    }

    const su = shade.material.uniforms;
    const cabinCopy = smooth(range(b, BEAT.exit + 0.7, BEAT.wipe));
    const heroCopy = wide ? 0 : 1 - range(b, 0.1, 0.8);
    const x = clamp(b - BEAT.stations, 0, BEAT.station * 4 - 0.001) % BEAT.station / BEAT.station;
    const techCopy = wide || b < BEAT.stations || b > BEAT.results ? 0 : smooth(range(x, 0.12, 0.28)) * (1 - smooth(range(x, 0.7, 0.82)));
    su.uBottom.value = Math.max(cabinCopy, heroCopy, techCopy);
    su.uTop.value = cabinCopy ? 0.12 : heroCopy ? heroLine - 0.09 : techLine - 0.05;
    su.uFeather.value = cabinCopy ? 0.3 : 0.12;
    su.uCenter.value = smooth(range(b, BEAT.results - 0.1, BEAT.results + 0.15)) * (1 - smooth(range(b, BEAT.exit - 0.15, BEAT.exit + 0.1)));
    shade.visible = su.uBottom.value + su.uCenter.value > 0;

    renderer.render(scene, camera);
    return counts;
  }

  // Compile every shader up front, so nothing stalls on the first scroll.
  function warm() {
    [BEAT.lid + 0.6, BEAT.dive, BEAT.stations + 1, BEAT.results - 1.2].forEach((b) => render(b, 0, 1));
    renderer.compile(cabin, camera, scene);
  }

  return { resize, render, warm, loadCabin };
}
