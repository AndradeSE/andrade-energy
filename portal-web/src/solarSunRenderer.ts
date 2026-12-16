// Ray-traced sphere: animated 3D plasma and evolving limb prominences.
// No model downloads or rendering-library dependency.
const vertex = `attribute vec2 position; void main(){gl_Position=vec4(position,0.,1.);}`;
export const solarFragment = `
precision mediump float;
uniform vec2 resolution;
uniform vec2 pointer;
uniform float time;
uniform sampler2D solarPhoto;
uniform float photoReady;
float hash(vec3 p){p=fract(p*.3183099+vec3(.1,.2,.3));p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float noise(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fbm(vec3 p){float v=0.,a=.5;for(int i=0;i<4;i++){v+=a*noise(p);p=p*2.03+vec3(9.2,4.3,7.1);a*=.5;}return v;}
void main(){
 vec2 uv=(gl_FragCoord.xy/resolution-.5)*2.7;
 float r=length(uv),t=time;
 float angle=atan(uv.y,uv.x);
 vec3 color=vec3(0.);float alpha=0.;
 if(r<=1.){
  vec3 n=vec3(uv,sqrt(max(0.,1.-r*r)));
  float ry=t*.14+pointer.x*.15,rx=pointer.y*.12;
  n.xz=mat2(cos(ry),-sin(ry),sin(ry),cos(ry))*n.xz;
  n.yz=mat2(cos(rx),-sin(rx),sin(rx),cos(rx))*n.yz;
  vec3 p=n*10.;float drift=t*.16;
  float convection=fbm(p+vec3(drift,-drift*.7,0.));
  float grain=noise(p*9.+vec3(0.,t*.35,0.));
  float filaments=abs(sin(convection*19.+fbm(p*2.)*7.));
  float heat=clamp(convection*.95+grain*.25+filaments*.16,0.,1.);
  color=mix(vec3(.46,.045,.002),vec3(1.,.48,.025),smoothstep(.16,.7,heat));
  color=mix(color,vec3(1.,.87,.40),smoothstep(.70,.91,heat));
  float limb=pow(sqrt(max(0.,1.-r*r)),.3);
  color*=.66+.34*limb;
  float rim=pow(r,20.);color+=vec3(1.,.53,.07)*rim*.55;
  // Wrap the approved realistic sun onto the rotating 3D sphere.
  vec2 photoUV=.5+n.xy*.412;
  vec3 original=texture2D(solarPhoto,photoUV).rgb;
  original*=.93+.12*filaments;
  color=mix(color,original,photoReady);
  alpha=1.;
 }else{
  // The photo ends at the photosphere: every exterior filament is live plasma.
  // Advect noise outward and sideways rather than rotating baked-in eruptions.
  float altitude=r-1.;
  vec2 flow=vec2(cos(angle),sin(angle));
  float detail=fbm(vec3(flow*9.+vec2(t*.11,-t*.17),altitude*20.-t*.8));
  float turbulence=fbm(vec3(flow*17.,altitude*12.-t*.55));
  float halo=exp(-altitude*18.)*.72;
  float rays=pow(.5+.5*sin(angle*43.+t*.6+detail*9.),3.);
  float corona=halo*(.35+.4*detail+.25*rays);float eruptions=0.;
  for(int j=0;j<8;j++){
   float index=float(j),center=index*.7854+.21*sin(index*3.+t*.19)+t*.045;
   float phase=fract(t*(.105+index*.003)+index*.197);
   float life=pow(sin(phase*3.14159),1.4);
   float height=.025+(.16+.065*sin(index*2.3))*life;
   center+=altitude*.65*sin(t*.8+index);
   float d=atan(sin(angle-center),cos(angle-center));
   float spread=.055+.10*life;
   float bend=sqrt(max(0.,1.-d*d/(spread*spread)));
   float loopRadius=1.+height*bend+.012*sin(d*48.-t*2.+index)*bend;
   float arc=exp(-abs(r-loopRadius)*(100.+25.*turbulence))*(1.-smoothstep(spread*.75,spread,abs(d)));
   float strands=.55+.45*sin(d*80.+altitude*42.-t*3.+index);
   float plume=exp(-altitude*12.)*exp(-d*d/(spread*spread)*3.)*detail;
   eruptions+=(arc*(.6+.4*strands)+plume*.7)*life;
  }
  alpha=clamp(corona+eruptions,0.,.95);
  color=mix(vec3(1.,.22,.008),vec3(1.,.75,.20),clamp(eruptions,0.,1.));
 }
 gl_FragColor=vec4(color,alpha);
}`;

export function createSolarRenderer(canvas: HTMLCanvasElement) {
  const context = canvas.getContext("webgl", { alpha: true, premultipliedAlpha: false, antialias: false, depth: false, powerPreference: "low-power" });
  if (!context) return null;
  const gl = context;
  const resources: WebGLShader[] = [];
  const program = gl.createProgram();
  const buffer = gl.createBuffer();
  const texture = gl.createTexture();
  const image = new Image();
  let disposed = false;
  function dispose() { disposed=true;image.onload=null;resources.forEach(shader => gl.deleteShader(shader)); gl.deleteTexture(texture);gl.deleteBuffer(buffer); gl.deleteProgram(program); }
  function compile(type: number, source: string) {
    const shader = gl!.createShader(type);
    if (!shader) return null;
    resources.push(shader);gl!.shaderSource(shader, source);gl!.compileShader(shader);
    return gl!.getShaderParameter(shader, gl!.COMPILE_STATUS) ? shader : null;
  }
  const vs = compile(gl.VERTEX_SHADER, vertex), fs = compile(gl.FRAGMENT_SHADER, solarFragment);
  if (!program || !buffer || !texture || !vs || !fs) { dispose(); return null; }
  gl.attachShader(program, vs);gl.attachShader(program, fs);gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) { dispose(); return null; }
  gl.useProgram(program);gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1,1,-1,-1,1,-1,1,1,-1,1,1]), gl.STATIC_DRAW);
  const position = gl.getAttribLocation(program,"position");gl.enableVertexAttribArray(position);gl.vertexAttribPointer(position,2,gl.FLOAT,false,0,0);
  const resolution=gl.getUniformLocation(program,"resolution"),time=gl.getUniformLocation(program,"time"),pointer=gl.getUniformLocation(program,"pointer");
  const size = Math.round(92 * Math.min(window.devicePixelRatio || 1, 2));
  canvas.width=size;canvas.height=size;gl.viewport(0,0,size,size);
  gl.uniform2f(resolution,size,size);
  const ready = gl.getUniformLocation(program,"photoReady");
  gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,texture);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array([0,0,0,0]));
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  gl.uniform1i(gl.getUniformLocation(program,"solarPhoto"),0);
  image.onload=()=>{
    if(disposed || gl.isContextLost()) return;
    gl.bindTexture(gl.TEXTURE_2D,texture);gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,image);
    gl.uniform1f(ready,1);gl.drawArrays(gl.TRIANGLES,0,6);
  };
  image.src="/solar-real-20261009.png";
  return { draw(seconds:number,x=0,y=0){gl.uniform1f(time,seconds);gl.uniform2f(pointer,x,y);gl.drawArrays(gl.TRIANGLES,0,6);}, dispose };
}
