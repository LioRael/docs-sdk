// Keep the shader and its small browser runtime local to the page that requests Silk.
const fragment = `
precision highp float;
uniform vec2 sz,ms;
uniform float tm;
float sat(float a){return clamp(a,0.,1.);}
float g(float x){return exp(-x*x);}
float noise(vec2 p){return fract(52.982*fract(dot(p,vec2(.06711056,.00583715))))-.5;}
void main(){
vec2 uv=gl_FragCoord.xy/sz;
vec2 p=uv-.5;
float t=tm*.19+3.8;
float x=p.x+.04*sin(t*.71)+ms.x*.135;
float y=p.y+.033*cos(t*.76)+ms.y*.09;
float u=x*.866+y*.5;
float v=y*.866-x*.5;
float a=sin(t+.5)*.36;
v+=.118*sin(u*5.7+a+.4)-.064*cos(u*4.2+sin(t*.83)*.55);
v+=.061*sin(v*7.+u*2.5+.42*cos(t*.6));
vec3 deep=vec3(.014,.102,.119);
vec3 jade=vec3(.066,.407,.34);
vec3 aqua=vec3(.49,.824,.78);
vec3 pearl=vec3(.983,.969,.873);
vec3 gold=vec3(1.,.681,.405);
vec3 col=mix(pearl,vec3(.295,.597,.65),sat(.3+y*.8-x*.32));
col+=vec3(.17,.117,.075)*g((x+.05)*3.)*g((y-.26)*4.);
float q=v-.105-.115*sin(u*4.-1.4+.5*sin(t));
float z=v+.067-.134*sin(u*4.6+1.43+.4*sin(t*.72));
float w=v+.32+.174*sin(u*5.6+.41*cos(t*.85));
float sun=g(4.*(u-.18+.09*sin(t)));
vec3 silk=mix(jade,vec3(.32,.51,.61),.55+.45*sin(u*6.-t*.65));
silk=mix(silk,mix(pearl,gold,.68*sun),.9*exp(-abs(q)*10.));
col=mix(col,silk,1.-smoothstep(-.065,.03,q));
col+=vec3(.38,.297,.186)*exp(-abs(q)*44.)*sun;
float n=sin(4.*u+.47*sin(t));
float k=.002+.048*sat(n);
vec3 rim=mix(aqua,pearl,.55-.45*n);
rim=mix(rim,gold,.68*g((u+.045+.16*sin(t*.8))*6.));
vec3 body=mix(deep,jade,.51-.46*n);
body=mix(body,rim,.87*exp(-abs(z)*(10.+5.*n)));
col=mix(col,body,1.-smoothstep(-k,k,z));
col+=rim*.24*exp(-abs(z)*120.);
col+=rim*.114*exp(-abs(z)*32.);
float l=g(3.7*(u+.21+.125*cos(t)));
float b=.005+.13*(1.-l);
vec3 hem=mix(jade,vec3(.81,.94,.709),l);
vec3 tail=mix(vec3(.007,.088,.088),vec3(.019,.275,.28),sat(.4+u));
col=mix(col,mix(tail,hem,.9*exp(-abs(w)*12.)),1.-smoothstep(-b,b,w));
col+=hem*.22*exp(-abs(w)*52.);
float r=mix(q,z,.66+.45*sin(u*3.+.5*sin(t)));
float lines=log(abs(r)+.078)*69.+(u*5.);
float alpha=exp(-abs(r)*8.)*g((u+.14)*2.6);
col+=vec3(.78,1.,.91)*(.13*pow(.5+.5*sin(lines),5.)+.033)*alpha;
col+=.032*noise(gl_FragCoord.xy);
gl_FragColor=vec4(col,1.);
}
`

function mountSilk(root: HTMLElement, source: string) {
  const canvas = root.querySelector("canvas")
  const button = root.querySelector("button")
  const gl = canvas?.getContext("webgl", {
    alpha: false,
    antialias: false,
    powerPreference: "low-power",
  })
  const program = gl?.createProgram()
  if (!gl || !program || !button || !canvas) return
  for (const [type, code] of [
    [gl.VERTEX_SHADER, "attribute vec2 p; void main(){gl_Position=vec4(p,0.,1.);}"],
    [gl.FRAGMENT_SHADER, source],
  ] as const) {
    const shader = gl.createShader(type)
    if (!shader) return
    gl.shaderSource(shader, code)
    gl.compileShader(shader)
    gl.attachShader(program, shader)
    gl.deleteShader(shader)
  }
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return
  gl.useProgram(program)
  const attribute = gl.getAttribLocation(program, "p")
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
  gl.enableVertexAttribArray(attribute)
  gl.vertexAttribPointer(attribute, 2, gl.FLOAT, false, 0, 0)
  const size = gl.getUniformLocation(program, "sz")
  const time = gl.getUniformLocation(program, "tm")
  const mouse = gl.getUniformLocation(program, "ms")
  const reduce = matchMedia("(prefers-reduced-motion: reduce)")
  const speed = Number(root.dataset.speed)
  let playing = !reduce.matches
  let visible = false
  let frame = 0,
    previous = 0,
    elapsed = 0,
    x = 0,
    y = 0,
    targetX = 0,
    targetY = 0
  const draw = () => {
    gl.uniform1f(time, elapsed)
    gl.uniform2f(mouse, x, y)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    canvas.style.visibility = "visible"
  }
  const resize = new ResizeObserver(() => {
    const { clientWidth: w, clientHeight: h } = canvas
    if (!w || !h) return
    const scale = Math.min(devicePixelRatio, 1.65, Math.sqrt(1250000 / (w * h)))
    canvas.width = Math.round(w * scale)
    canvas.height = Math.round(h * scale)
    gl.viewport(0, 0, canvas.width, canvas.height)
    gl.uniform2f(size, canvas.width, canvas.height)
    draw()
  })
  const tick = (now: number) => {
    if (now - previous >= 32) {
      const dt = Math.min((now - previous) / 1000, 0.07)
      previous = now
      elapsed += dt * speed
      x += (targetX - x) * dt * 4
      y += (targetY - y) * dt * 4
      draw()
    }
    frame = requestAnimationFrame(tick)
  }
  const update = () => {
    cancelAnimationFrame(frame)
    if (speed && playing && visible && !document.hidden) frame = requestAnimationFrame(tick)
    button.setAttribute("aria-label", (playing ? button.dataset.pause : button.dataset.play) ?? "")
    button.innerHTML =
      '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="' +
      (playing ? "M6 5h4v14H6zm8 0h4v14h-4Z" : "M6 4 20 12 6 20Z") +
      '"/></svg>'
  }
  const observer = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting
    update()
  })
  const lifecycle = new AbortController()
  const { signal } = lifecycle
  if (root.dataset.interactive === "true") {
    canvas.onpointermove = (e) => {
      if (!playing) return
      targetX = e.offsetX / canvas.clientWidth - 0.5
      targetY = e.offsetY / canvas.clientHeight - 0.5
    }
    canvas.onpointerleave = () => {
      targetX = targetY = 0
    }
  }
  button.hidden = !speed
  button.onclick = () => {
    playing = !playing
    update()
  }
  reduce.addEventListener(
    "change",
    () => {
      playing = !reduce.matches
      update()
    },
    { signal },
  )
  document.addEventListener("visibilitychange", update, { signal })
  const stop = () => {
    lifecycle.abort()
    cancelAnimationFrame(frame)
    observer.disconnect()
    resize.disconnect()
    button.hidden = true
    canvas.style.visibility = "hidden"
  }
  canvas.addEventListener("webglcontextlost", stop, { signal })
  window.addEventListener(
    "pagehide",
    (event) => {
      if (!event.persisted) stop()
    },
    { signal },
  )
  resize.observe(canvas)
  observer.observe(root)
  update()
}

export const silkScript = `(${mountSilk.toString()})(document.currentScript.parentElement,${JSON.stringify(fragment)})`
