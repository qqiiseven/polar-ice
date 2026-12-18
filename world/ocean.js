import * as T from "three";
const V = T.Vector3;
const noise = `
float rand(vec2 a){vec3 p=fract(vec3(a.xyx)*vec3(.1031,.1030,.0973));p+=dot(p,p.yzx+31.32);return fract((p.x+p.y)*p.z);}
float noise(vec2 uv){
 vec2 v=floor(uv), f=fract(uv);f=f*f*(3.-2.*f);
 return mix(mix(rand(v),rand(v+vec2(1,0)),f.x),mix(rand(v+vec2(0,1)),rand(v+1.),f.x),f.y);
}
`;
// Low, wind-swept facets with a separate planar pass for the reflections.
export function ocean(scene, renderer) {
  const sun = new V(-0.62, 0.54, -0.57).normalize();
  const sky = new T.Mesh(
    new T.SphereGeometry(112, 40, 20),
    new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      uniforms: { sun: { value: sun } },
      vertexShader: `varying vec3 vDir;void main(){vDir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader:
        noise +
        `
 varying vec3 vDir; uniform vec3 sun;
 void main(){
 vec3 d=normalize(vDir);
 float h=clamp(d.y,0.,1.),s=pow(max(0.,dot(d,sun)),12.);
 vec3 sky=mix(vec3(.875,.957,1.),vec3(.125,.59,.94),pow(h,.55));
 vec2 uv=d.xz/(h+.085)*1.4;
 float n=noise(uv)*.61+noise(uv*2.65)*.26+noise(uv*6.)*.13;
 sky=mix(sky,vec3(.988,.992,1.),smoothstep(.52,.73,n)*.44*smoothstep(.04,.24,h));
 if(cameraPosition.y<0.){
 float beams=pow(noise(d.xz*vec2(35.,10.)),3.);
 sky=mix(vec3(.039,.37,.55),vec3(.1,.76,.87),smoothstep(-.06,.74,d.y))+.09*beams;
 s=0.;
 }
 gl_FragColor=vec4(sky+vec3(.17,.11,.06)*s,1.);
 }`,
    }),
  );
  sky.renderOrder = -100;
  const mirror = new T.PerspectiveCamera(),
    rt = new T.WebGLRenderTarget(640, 360, { depthBuffer: true });
  const clip = [new T.Plane(new V(0, 1, 0), -0.025)];
  const mat = new T.ShaderMaterial({
    transparent: true,
    side: T.DoubleSide,
    depthWrite: false,
    forceSinglePass: true,
    uniforms: {
      clock: { value: 0 },
      mirror: { value: rt.texture },
      res: { value: new T.Vector2() },
      ice: { value: 0.7 },
    },
    vertexShader: `uniform float clock;varying vec3 world;void main(){
 vec3 v=position;
 v.y+=.022*sin(v.x*1.74+v.z*.9+clock*1.27)+.016*sin(v.z*2.7-v.x*1.02+clock*.75)+.009*cos(v.x*4.5+v.z*3.-clock*1.5);
 world=v;
 gl_Position=projectionMatrix*viewMatrix*vec4(v,1.);
 }`,
    fragmentShader:
      noise +
      `
 varying vec3 world;uniform sampler2D mirror;uniform vec2 res;uniform float clock;uniform float ice;
 void main(){
 vec3 ray=normalize(cameraPosition-world);
 vec2 uv=world.xz;
 float t=clock*.26;
 vec2 f=uv*vec2(2.25,3.4)+vec2(t*.2,t*.28);
 f.x+=f.y*.43;
 vec2 cell=floor(f);
 float facet=rand(cell+step(1.,fract(f.x)+fract(f.y))*13.7);
 float a=noise(uv*vec2(.88,2.42)+vec2(t,t*.8));
 float b=noise(uv*vec2(1.8,6.55)-vec2(t*.7,t*1.2));
 float c=noise(uv*vec2(.18,.3)+t*.23);
 float shade=clamp(c*.4+a*.29+b*.16+facet*.14,.0,1.);
 float gleam=pow(max(0.,dot(ray,vec3(.55,.4,.725))),7.);
 float shine=smoothstep(.74,.93,a*.3+b*.45+facet*.25)*(.5+gleam);
 vec3 water=mix(vec3(.018,.28,.61),vec3(.02,.85,.90),smoothstep(.06,.94,shade));
 water+=vec3(.03,.054,.028)*ice;
 vec2 p=gl_FragCoord.xy/res;
 vec2 refl=vec2(1.-p.x,p.y)+vec2(a-.5,b-.5)*vec2(.012,.067)+(facet-.5)*vec2(.003,.01);
 vec3 reflected=texture2D(mirror,clamp(refl,.001,.999)).rgb;
 float edge=pow(1.-abs(ray.y),3.);
 water=mix(water,sqrt(max(vec3(.001),reflected)),.1+edge*.44);
 water+=vec3(.68,.77,.72)*shine;
 float dist=length(cameraPosition-world);
 float alpha=.56+edge*.26+.15*shine;
 if(cameraPosition.y<0.){
 water=mix(mix(vec3(.06,.55,.75),vec3(.58,.96,1.),shade),vec3(.039,.37,.55),smoothstep(4.,38.,dist));
 alpha=.87;
 }else water=mix(water,vec3(.635,.86,.973),smoothstep(16.,76.,dist));
 gl_FragColor=vec4(water,alpha);
 }`,
  });
  const surface = new T.Mesh(
    new T.PlaneGeometry(170, 170, 186, 186).rotateX(-Math.PI / 2),
    mat,
  );
  surface.renderOrder = 2;
  const seabed = new T.Mesh(
    new T.PlaneGeometry(200, 200).rotateX(-Math.PI / 2),
    new T.ShaderMaterial({
      uniforms: { clock: mat.uniforms.clock },
      vertexShader: `varying vec3 w;void main(){w=position;gl_Position=projectionMatrix*viewMatrix*vec4(position-vec3(0.,5.6,0.),1.);}`,
      fragmentShader:
        noise +
        `varying vec3 w;uniform float clock;void main(){
 float t=clock*.28;
 float f=noise(w.xz*.31+t*.1)+noise(w.xz*.56-t)*.24;
 float far=length(cameraPosition.xz-w.xz);
 vec3 col=mix(vec3(.009,.26,.49),vec3(.025,.67,.80),f);
 if(cameraPosition.y<0.){
 float shafts=noise(w.xz*vec2(.51,.79)+t*.43)+noise(w.xz*.58-t*.41);
 float line=pow(clamp(1.-abs(shafts-1.08)*4.,0.,1.),5.);
 col=mix(col+vec3(.04,.11,.1)*line,vec3(.039,.37,.55),smoothstep(2.,21.,far));
 }
 gl_FragColor=vec4(col,1.);
 }`,
    }),
  );
  const lightVeil = new T.Mesh(
    new T.PlaneGeometry(2, 2),
    new T.ShaderMaterial({
      uniforms: { clock: mat.uniforms.clock },
      transparent: true,
      depthTest: false,
      depthWrite: false,
      vertexShader: `varying vec2 st;void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}`,
      fragmentShader:
        noise +
        `
 varying vec2 st;uniform float clock;
 void main(){
 float t=.09*clock;
 vec2 p=st;
 float u=(p.x-.25)/max(.5,1.74-p.y);
 float j=noise(vec2(u*25.,t))*.53+noise(vec2(u*10.,t*1.2))*.47;
 float w=(pow(j,3.)+.25*pow(noise(vec2(u*89.,-t)),5.))*pow(p.y,1.19);
 float fade=(1.-p.y)*(1.-p.y);
 vec3 water=mix(vec3(.001,.15,.37),vec3(.46,.97,1.),smoothstep(.19,.68,p.y));
 gl_FragColor=vec4(water,clamp(w*.81+.78*fade,0.,.82));}`,
    }),
  );
  lightVeil.renderOrder = 25;
  lightVeil.frustumCulled = false;
  scene.add(seabed, surface, sky, lightVeil);
  seabed.frustumCulled = false;
  let n = 0;
  function reflect(cam, time, ratio, force) {
    mat.uniforms.clock.value = time;
    mat.uniforms.ice.value = ratio;
    const size = renderer.getDrawingBufferSize(mat.uniforms.res.value);
    const w = Math.min(820, Math.round(size.x * 0.55)),
      h = Math.max(1, Math.round((w * size.y) / size.x));
    if (w !== rt.width || h !== rt.height) {
      rt.setSize(w, h);
      force = true;
    }
    lightVeil.visible = cam.position.y < 0;
    if (cam.position.y < 0 || (!force && ++n % 2 === 0)) return;
    mirror.position.copy(cam.position);
    mirror.position.y *= -1;
    const dir = cam.getWorldDirection(new V());
    dir.y *= -1;
    mirror.up.set(0, -1, 0);
    mirror.lookAt(mirror.position.clone().add(dir));
    mirror.projectionMatrix.copy(cam.projectionMatrix);
    mirror.projectionMatrixInverse.copy(cam.projectionMatrixInverse);
    surface.visible = seabed.visible = false;
    const saved = renderer.clippingPlanes;
    renderer.clippingPlanes = clip;
    renderer.shadowMap.autoUpdate = false;
    renderer.setRenderTarget(rt);
    renderer.render(scene, mirror);
    renderer.setRenderTarget(null);
    renderer.shadowMap.autoUpdate = true;
    renderer.clippingPlanes = saved;
    surface.visible = seabed.visible = true;
  }
  return { reflect, surface };
}
