/* Adapted from s045pd/awesome-ai-art at 4cbb3629a5cf304f0509f03622d3b04ba07da445
MIT License

Copyright (c) 2026 s045pd

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

The MIT License

Copyright © 2010-2023 three.js authors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE.
*/
const sources={"_common":"#version 300 es\nprecision highp float;\n// Shared by every style. The teapot is rasterised once into two small buffers\n// (normals + mask, wire + shadow + height + depth); a style only decides how\n// those numbers turn into ink.\n\nuniform sampler2D uA;      // rg: view normal xy, b: part (0 body, .5 handle/spout, 1 lid), a: coverage\nuniform sampler2D uB;      // r: patch wireframe, g: ground shadow, b: height 0..1, a: depth (1 near)\nuniform sampler2D uGlyph;  // six glyphs in a row, only used by the type style\nuniform vec2  uRes;        // drawing buffer size\nuniform float uUnit;       // buffer pixels per design unit; 1 unit = 1/600 of the picture height\nuniform float uTime;\nuniform vec3  uPointer;    // xy in design units, z = strength 0..1\nuniform mat4  uInvVP;\nuniform vec3  uEye;\nout vec4 outColor;\n\nstruct Surf { vec3 n; float mask, part, wire, shadow, height, depth; };\n\nSurf surf(vec2 p) {                       // p in design units\n  vec2 uv = p * uUnit / uRes;\n  vec4 a = texture(uA, uv), b = texture(uB, uv);\n  Surf s;\n  float m = max(a.a, 1e-3);\n  s.mask = a.a;\n  vec2 xy = a.a > .02 ? a.rg / m * 2. - 1. : vec2(0);\n  s.n = normalize(vec3(xy, sqrt(max(1. - dot(xy, xy), 0.02))));\n  s.part = a.b / m; s.wire = b.r / m; s.shadow = b.g; s.height = b.b / m; s.depth = b.a / m;\n  return s;\n}\n// blurred ground shadow / blurred silhouette, straight from the mip chain\n// (nine taps, so the bilinear grid of a small mip never shows)\nvec4 soft(sampler2D t, vec2 p, float lod) {\n  lod = max(lod + log2(uUnit), 0.);\n  vec2 uv = p * uUnit / uRes, d = exp2(lod) * .62 / uRes;\n  vec4 c = vec4(0);\n  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++)\n    c += textureLod(t, uv + vec2(x, y) * d, lod) * float((2 - abs(x)) * (2 - abs(y)));\n  return c / 16.;\n}\nfloat softShadow(vec2 p, float lod) { return soft(uB, p, lod).g; }\nfloat softMask(vec2 p, float lod)   { return soft(uA, p, lod).a; }\n\nfloat hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }\nfloat noise(vec2 p) {\n  vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);\n  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1)), f.x), f.y);\n}\nmat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }\nfloat aa(float edge, float x) { float w = max(fwidth(x), 1e-4); return smoothstep(edge - w, edge + w, x); }\n\nconst vec3 KEY = vec3(-.48, .66, .58);\nfloat tone(Surf s) {                      // 0 dark .. 1 light\n  float d = max(dot(s.n, normalize(KEY)), 0.);\n  return clamp(.10 + .78 * d + .25 * pow(d, 18.), 0., 1.);\n}\n// where this pixel meets the table (y = 0); z < 0 means it is above the horizon\nvec3 table(vec2 p) {\n  vec2 c = p * uUnit / uRes * 2. - 1.;\n  vec4 f = uInvVP * vec4(c, 1, 1);\n  vec3 dir = normalize(f.xyz / f.w - uEye);\n  if (dir.y > -.004) return vec3(0, 0, -1);\n  float t = -uEye.y / dir.y;\n  return vec3((uEye + dir * t).xz, t);\n}\n","ui-micro-interactions":"// A field of toggles. Every dot springs to the size the light asks for, and\n// ripples pass through it: one on a timer, one from your pointer.\nfloat box(vec2 p, float b, float r) { vec2 q = abs(p) - b + r; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r; }\nfloat ripple(float d, float age) { float x = d - age * 420.; return exp(-x * x / 1800.) * exp(-age * 1.1); }\nvec3 style(vec2 p) {\n  const float C = 12.;\n  vec2 cell = floor(p / C), m = (cell + .5) * C, f = p - m;\n  Surf s = surf(m);\n  vec2 c = uRes / uUnit * .5;\n  float r = ripple(length(m - c), mod(uTime, 3.2));\n  float near = uPointer.z * smoothstep(110., 0., length(m - uPointer.xy));\n  float on = step(.5, s.mask);\n  float size = mix(1.3 + 2.4 * softShadow(m, 2.), mix(5.7, 2.2, tone(s)), on);\n  size = clamp(size + r * 2.4 + near * 3.2, .8, 5.7);\n  float d = box(f, size, mix(size, 2.2, on));\n  vec3 bg = vec3(.80, .97, .28), ink = vec3(.07, .10, .06);\n  vec3 col = mix(bg, mix(ink, vec3(.36, .20, .95), clamp(near + r * .9, 0., 1.)), 1. - smoothstep(-.6, .6, d));\n  return col;\n}\n","editorial-typography":"// The picture is only type: a grid of letters whose size follows the light,\n// two colours, no lines and no gradients.\nvec3 style(vec2 p) {\n  const float W = 13.;\n  vec2 g = vec2(W, W * 1.12), cell = floor(p / g), f = (p - (cell + .5) * g) / g;\n  Surf s = surf((cell + .5) * g);\n  float t = s.mask > .5 ? .30 + .95 * tone(s) : 0.;\n  if (s.mask <= .5) t = .12;                                    // quiet full stops in the field\n  float i = mod(cell.x + cell.y * 2., 6.);\n  vec2 q = f / max(t, .01) * .92 + .5;\n  float ink = all(greaterThan(q, vec2(0.02))) && all(lessThan(q, vec2(.98)))\n    ? textureLod(uGlyph, vec2((i + q.x) / 6., q.y), t > .6 ? 0. : 1.).r : 0.;\n  if (s.mask <= .5) ink = 1. - smoothstep(.05, .09, length(f));\n  float sh = s.mask > .5 ? 0. : aa(.5, softShadow(p, 1.));\n  vec3 red = mix(vec3(.90, .10, .13), vec3(.70, .04, .09), sh);\n  return mix(red, vec3(1., .98, .95), smoothstep(.35, .65, ink) * (s.mask <= .5 ? .55 : 1.));\n}\n","retro-os-pixel":"// 1-bit desktop: sample the scene once per fat pixel, then threshold it\n// against an 8x8 Bayer matrix, exactly as a 1984 paint program would.\nfloat bayer(ivec2 q) {\n  int v = 0;\n  for (int i = 0; i < 3; i++) {\n    int x = (q.x >> i) & 1, y = (q.y >> i) & 1;\n    v |= ((x ^ y) << (2 * (2 - i) + 1)) | (y << (2 * (2 - i)));\n  }\n  return (float(v) + .5) / 64.;\n}\nvec3 style(vec2 p) {\n  const float PX = 4.;\n  vec2 cell = floor(p / PX), q = (cell + .5) * PX;\n  Surf s = surf(q);\n  float g = .5;                                         // desktop grey = checkerboard\n  if (table(q).z > 0.) g = .93;\n  g = mix(g, .16, s.shadow);\n  float edge = 0.;\n  for (int i = 0; i < 4; i++) {\n    vec2 d = i == 0 ? vec2(1, 0) : i == 1 ? vec2(-1, 0) : i == 2 ? vec2(0, 1) : vec2(0, -1);\n    Surf o = surf(q + d * PX);\n    edge = max(edge, step(.5, s.mask) * max(step(o.mask, .5), step(.28, abs(o.part - s.part))));\n  }\n  if (s.mask > .5) g = pow(tone(s), .85) * 1.04;\n  float bit = step(bayer(ivec2(cell) & 7), g) * (1. - edge);\n  return mix(vec3(.05, .05, .07), vec3(.98), bit);\n}\n","landing-portfolio-showcase":"// Copperplate footer: cream lines on cobalt. Line width carries the tone,\n// lines bend with the surface normal, and the hand wobble redraws at 8 fps.\nfloat hatch(float v, float w) { return 1. - smoothstep(w - .16, w + .16, abs(fract(v) - .5) * 2.); }\nvec3 style(vec2 p) {\n  float k = floor(uTime * 8.);\n  vec2 sz = uRes / uUnit;\n  vec2 q = p + (vec2(noise(p * .05 + k * 3.7), noise(p * .05 - k * 2.3)) - .5) * 2.;\n  Surf s = surf(q);\n  float t = tone(s);\n  float sky = noise(vec2(p.x * .006 + uTime * .05, p.y * .018)) * .7 + noise(vec2(p.x * .02, p.y * .05)) * .3;\n  float bgw = p.y / sz.y > .3 ? .05 + .62 * smoothstep(.42, .78, sky) : .22 + .3 * noise(p * vec2(.02, .3));\n  float l = hatch(q.y / 5.4, bgw * (1. - softShadow(q, 1.5)));\n  float along = (q.y - s.n.y * 34. + s.n.x * s.n.x * 10.) / 4.6;\n  float a = hatch(along, .06 + .86 * smoothstep(.12, .95, t));\n  float b = hatch((q.x + s.n.x * 26. + q.y * .5) / 5.2, .92 - .75 * smoothstep(.42, .12, t));\n  float ink = mix(l, a * mix(b, 1., smoothstep(.2, .45, t)), smoothstep(.4, .6, s.mask));\n  float rim = 0.;\n  for (int i = 0; i < 8; i++) { float r = float(i) * .7854; rim = max(rim, abs(surf(q + vec2(cos(r), sin(r)) * 1.8).mask - s.mask)); }\n  ink = max(ink, smoothstep(.3, .7, rim));\n  return mix(vec3(.075, .16, .62), vec3(.98, .945, .85), ink);\n}\n","motion-graphics-ads":"// Saturday-morning pop: rays, fat outlines, a halftone shadow, and time\n// quantised to 12 frames a second so everything moves \"on twos\".\nvec3 style(vec2 p) {\n  float tq = floor(uTime * 12.) / 12.;\n  vec2 c = uRes / uUnit * vec2(.5, .47), d = p - c;\n  float a = atan(d.y, d.x) + tq * .22;\n  vec3 col = mix(vec3(1., .80, .05), vec3(1., .60, .05), aa(0., sin(a * 14.)));\n  col = mix(col, vec3(1., .93, .55), 1. - aa(170. + 8. * sin(tq * 9.), length(d)));\n  vec2 w = vec2(noise(p * .03 + tq * 7.), noise(p * .03 - tq * 5.)) * 2.6 - 1.3;\n  vec2 q = p + w;\n  float sh = max(softShadow(q, 1.), 0.);\n  col = mix(col, vec3(.13, .08, .16), aa(.5, sh));\n  float fat = 0.;\n  for (int i = 0; i < 12; i++) { float k = float(i) * .5236; fat = max(fat, surf(q + vec2(cos(k), sin(k)) * 7.).mask); }\n  col = mix(col, vec3(.13, .08, .16), smoothstep(.3, .7, fat));\n  Surf s = surf(q);\n  float t = tone(s);\n  vec3 body = s.part < .25 ? vec3(.05, .73, .78) : s.part < .75 ? vec3(1., .33, .48) : vec3(1., .98, .92);\n  vec2 f = fract(rot(.785) * p / 9.) - .5;\n  float dotk = 1. - smoothstep(-.06, .06, length(f) - .75 * smoothstep(.62, .18, t));\n  vec3 shaded = mix(body, body * vec3(.42, .38, .62), dotk);\n  shaded = mix(shaded, vec3(1), aa(.955, dot(s.n, normalize(vec3(-.5, .6, .7)))));\n  float e = 0.;\n  for (int i = 0; i < 8; i++) {\n    float k = float(i) * .7854; Surf o = surf(q + vec2(cos(k), sin(k)) * 2.6);\n    e = max(e, smoothstep(.2, .4, abs(o.part - s.part)) * o.mask);\n    e = max(e, smoothstep(.04, .08, abs(o.depth - s.depth)) * o.mask);\n  }\n  shaded = mix(shaded, vec3(.13, .08, .16), e);\n  return mix(col, shaded, smoothstep(.4, .6, s.mask));\n}\n","webgl-shaders-3d":"// Chrome with a thin film: a procedural studio is reflected in the pot, and\n// the film thickness shifts red, green and blue by different amounts.\nfloat studio(vec3 r) {\n  float v = .10 + .42 * smoothstep(-.4, 1., r.y);\n  v += 1.5 * smoothstep(.62, .72, r.y) * smoothstep(.75, .55, abs(r.x + .1));\n  v += 1.1 * smoothstep(.09, .03, abs(r.x + .74)) * smoothstep(-.5, .1, r.y);\n  v += .7 * smoothstep(.06, .02, abs(r.x - .82));\n  v += .35 * smoothstep(.03, .0, abs(r.y + .08 + .03 * sin(r.x * 9.)));\n  return v;\n}\nvec3 film(float t) { return .5 + .5 * cos(6.2831 * (t + vec3(0., .33, .67))); }\nvec3 style(vec2 p) {\n  vec2 sz = uRes / uUnit; vec2 c = (p - sz * .5) / sz.y;\n  Surf s = surf(p);\n  vec3 bg = mix(vec3(.012, .012, .02), vec3(.05, .045, .09), smoothstep(.8, 0., length(c)));\n  vec3 t = table(p);\n  if (t.z > 0.) {\n    bg += film(length(t.xy) * .22 - uTime * .05) * .16 * smoothstep(5.5, 1.2, length(t.xy));\n    bg *= 1. - .85 * softShadow(p, 3.);\n  }\n  vec3 r = reflect(vec3(0, 0, -1), s.n);\n  float fres = pow(1. - s.n.z, 2.2);\n  float thick = s.n.y * .55 + s.n.x * .35 + fres * .8 + noise(p * .008 + uTime * .1) * .5 + uTime * .03;\n  vec3 col = vec3(studio(r + .02), studio(r), studio(r - .02));\n  col = col * mix(vec3(1.1), film(thick) * 1.7, .6) + film(thick + .15) * fres * 1.1;\n  return mix(bg, col / (1. + col * .28), s.mask);\n}\n","print-halftone-dither":"// Three-ink risograph. Each ink has its own dot screen angle and is printed a\n// few units out of register; overlaps multiply like real translucent ink.\nfloat dots(vec2 p, float angle, float cell, float ink) {\n  vec2 q = rot(angle) * p / cell, f = fract(q) - .5;\n  float r = sqrt(clamp(ink, 0., 1.)) * .74;\n  return 1. - smoothstep(r - .07, r + .07, length(f));\n}\nvec3 style(vec2 p) {\n  vec2 c = uRes / uUnit * .5;\n  vec3 col = vec3(.965, .945, .895);\n  float grain = .82 + .18 * noise(p * .9) + .1 * (hash(floor(p * 1.3)) - .5);\n  float sun = 1. - smoothstep(228., 230., length(p - vec2(c.x, c.y + 30.)));\n  col *= mix(vec3(1), vec3(1., .82, .12), sun * grain);\n\n  vec2 pp = p + vec2(4, -3), pb = p - vec2(3, -2);\n  Surf a = surf(pp), b = surf(pb);\n  float pinkInk = a.mask * smoothstep(1.02, .12, tone(a)) * 1.05;\n  float blueInk = b.mask * smoothstep(.58, .06, tone(b)) * 1.1 + (1. - b.mask) * softShadow(pb, 2.) * .75;\n  float knock = b.mask * (1. - sun * .55);\n  col = mix(col, vec3(.965, .945, .895), knock * .9);\n  col *= mix(vec3(1), vec3(1., .28, .56), dots(pp, .26, 8., pinkInk) * grain);\n  col *= mix(vec3(1), vec3(.06, .33, .72), dots(pb, 1.31, 8., blueInk) * grain);\n  return col;\n}\n","skeuomorphic-tactile":"// Hardware panel: drilled speaker grille behind, brushed aluminium with\n// stretched highlights in front, one warm painted part to press.\nvec3 style(vec2 p) {\n  vec2 sz = uRes / uUnit;\n  vec3 col = vec3(.80, .79, .765) * mix(.86, 1.08, p.y / sz.y);\n  col += (noise(vec2(p.x * .012, p.y * 1.1)) - .5) * .05;\n  vec2 q = p / 17.; q.x += mod(floor(q.y), 2.) * .5;\n  vec2 f = fract(q) - .5;\n  float hole = 1. - smoothstep(.20, .25, length(f));\n  float lip = smoothstep(.36, .25, length(f + vec2(0, .06))) * (1. - hole);\n  col = mix(col + lip * .13, vec3(.13, .125, .12) * (1. + .8 * smoothstep(.1, -.25, f.y)), hole);\n  col *= 1. - .62 * softShadow(p, 4.) - .25 * softShadow(p, 2.);\n  col *= 1. - .30 * softMask(p + vec2(-16, 20), 4.);\n\n  Surf s = surf(p);\n  float brush = (noise(vec2(s.n.x * 6., s.height * 260.)) - .5);\n  float ax = s.n.x + brush * .10;\n  float band = .30 + .55 * exp(-pow((ax + .42) * 3.6, 2.)) + .34 * exp(-pow((ax - .58) * 5.5, 2.)) + .16 * s.n.y;\n  band += .5 * smoothstep(.55, .95, s.n.y);\n  vec3 metal = vec3(.93, .935, .95) * band + brush * .07;\n  float d = max(dot(s.n, normalize(KEY)), 0.);\n  vec3 paint = vec3(.96, .33, .10) * (.30 + .85 * d) + pow(max(dot(s.n, normalize(vec3(-.35, .6, .75))), 0.), 60.) * .8;\n  metal = mix(metal, paint, smoothstep(.7, .8, s.part));\n  metal = mix(metal, vec3(.10) + .45 * pow(d, 6.), smoothstep(.2, .3, s.part) * (1. - smoothstep(.7, .8, s.part)));\n  return mix(col, metal, s.mask);\n}\n","icons-brand-creative-coding":"// Contour drawing. Blurring the silhouette gives a cheap distance field, its\n// iso-lines ripple outwards; inside, stripes follow a slowly turning normal.\nvec3 style(vec2 p) {\n  vec3 bg = vec3(1., .38, .17), dark = vec3(.17, .05, .10), pale = vec3(1., .90, .80);\n  float f = softMask(p, 7.) * .30 + softMask(p, 6.) * .30 + softMask(p, 5.) * .25 + softMask(p, 4.) * .15;\n  float v = f * 15. - uTime * .35;\n  float w = fwidth(v) + 1e-4;\n  float line = smoothstep(.30 + w, .30 - w, abs(fract(v) - .5));\n  vec3 col = mix(bg, mix(pale, bg, smoothstep(.45, .0, f) * .85), line);\n  Surf s = surf(p);\n  vec3 dir = normalize(vec3(cos(uTime * .25), .75, sin(uTime * .25) * .4 + .4));\n  float u = dot(s.n, dir) * 8. + s.part * 1.0;\n  float wu = clamp(fwidth(u), 1e-4, .5);\n  vec3 in_ = mix(dark, pale, smoothstep(.25 - wu, .25 + wu, abs(fract(u) - .5)));\n  return mix(col, in_, smoothstep(.4, .6, s.mask));\n}\n","app-saas-ui":"// Soft clay, the onboarding-screen look: wrapped light, a tinted bounce from\n// below, no black anywhere, and one very wide shadow.\nvec3 style(vec2 p) {\n  vec2 sz = uRes / uUnit;\n  vec3 col = mix(vec3(.72, .93, .85), vec3(.84, .97, .92), p.y / sz.y);\n  vec2 c = p - sz * vec2(.5, .52);\n  col = mix(col, vec3(.90, .99, .95), smoothstep(262., 258., length(c)));\n  col *= mix(vec3(1), vec3(.45, .74, .70), softShadow(p, 4.5) * .8 + softShadow(p, 2.5) * .25);\n  Surf s = surf(p);\n  vec3 base = s.part < .25 ? vec3(1., .985, .96) : s.part < .75 ? vec3(1., .77, .66) : vec3(1., .86, .47);\n  float wrap = clamp(dot(s.n, normalize(KEY)) * .55 + .50, 0., 1.);\n  vec3 lit = base * mix(vec3(.60, .70, .80), vec3(1.05), smoothstep(0., .95, wrap));\n  lit += vec3(.42, .82, .68) * max(-s.n.y, 0.) * .20;\n  lit += vec3(1) * pow(max(dot(s.n, normalize(vec3(-.4, .62, .68))), 0.), 26.) * .30;\n  lit += base * pow(1. - s.n.z, 3.) * .16;\n  return mix(col, lit, s.mask);\n}\n","game-ui-hud-art":"// Scanner HUD. The mesh lines are the patch edges of the original 1975 model;\n// a sweep, scan lines and a rim glow do the rest.\nvec3 style(vec2 p) {\n  vec2 sz = uRes / uUnit;\n  vec3 ink = vec3(.36, 1., .78), col = vec3(.012, .055, .06);\n  vec3 t = table(p);\n  if (t.z > 0.) {\n    vec2 g = abs(fract(t.xy / .5) - .5) / max(fwidth(t.xy / .5), 1e-4);\n    float fade = smoothstep(7., 1., length(t.xy));\n    col += ink * (1. - smoothstep(.4, 1.4, .5 / max(fwidth(t.x / .5), 1e-4) - max(g.x, g.y))) * .34 * fade;\n    float ring = abs(length(t.xy) - mod(uTime * .9, 6.));\n    col += ink * smoothstep(.10, .0, ring) * .35 * fade;\n  }\n  Surf s = surf(p);\n  col = mix(col, vec3(.01, .10, .10) + ink * pow(1. - s.n.z, 2.) * .75, s.mask);\n  col += ink * s.wire * s.mask * (.55 + .45 * s.n.z);\n  float sweep = fract(uTime * .16) * 1.5 - .25, d = s.height - sweep;\n  col += vec3(1., .55, .25) * s.mask * (smoothstep(.02, 0., abs(d)) + .35 * smoothstep(-.22, 0., d) * step(d, 0.));\n  col += ink * .16 * softMask(p, 4.) * (1. - s.mask);\n  return col * (.86 + .14 * step(.5, fract(p.y / 3.)));\n}\n","isometric-miniature-toon":"// Toy diorama: three flat tones per part, a dark ink contour found by\n// comparing neighbours, and a tiled floor from a ray/plane intersection.\nvec3 part3(float part, float t) {\n  vec3 base = part < .25 ? vec3(1., .42, .30) : part < .75 ? vec3(1., .80, .28) : vec3(.99, .95, .88);\n  float k = t > .72 ? 1. : t > .36 ? .84 : .62;\n  return mix(base * vec3(.62, .55, .85), base, (k - .5) * 2.);\n}\nvec3 style(vec2 p) {\n  vec2 sz = uRes / uUnit;\n  vec3 col = mix(vec3(.62, .84, .98), vec3(.42, .69, .95), smoothstep(.45, 1., p.y / sz.y));\n  vec3 t = table(p);\n  if (t.z > 0.) {\n    float r = max(abs(t.x), abs(t.y));\n    vec2 g = floor(t.xy / .62);\n    vec3 tile = mod(g.x + g.y, 2.) < .5 ? vec3(.80, .93, .62) : vec3(.70, .87, .52);\n    col = mix(tile, col, aa(3.7, r));\n    col = mix(col, col * vec3(.48, .60, .78), aa(.5, softShadow(p, 1.)) * step(r, 3.7));\n  }\n  Surf s = surf(p);\n  col = mix(col, part3(s.part, tone(s)), s.mask);\n  float hi = aa(.965, dot(s.n, normalize(vec3(-.5, .55, .75))));\n  col = mix(col, vec3(1), hi * s.mask);\n  float e = 0.;\n  for (int i = 0; i < 8; i++) {\n    float a = float(i) * .7854; Surf o = surf(p + vec2(cos(a), sin(a)) * 2.4);\n    e = max(e, abs(o.mask - s.mask));\n    e = max(e, min(o.mask, s.mask) * smoothstep(.2, .4, abs(o.part - s.part)));\n    e = max(e, min(o.mask, s.mask) * smoothstep(.035, .07, abs(o.depth - s.depth)));\n  }\n  return mix(col, vec3(.16, .13, .30), smoothstep(.3, .7, e));\n}\n"};
// Martin Newell's teapot (University of Utah, 1975): 32 bicubic Bezier patches.
// Data as published by Newell/Blinn, transcribed from three.js TeapotGeometry (MIT, (c) three.js authors).
const TEAPOT={p:[0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,3,16,17,18,7,19,20,21,11,22,23,24,15,25,26,27,18,28,29,30,21,31,32,33,24,34,35,36,27,37,38,39,30,40,41,0,33,42,43,4,36,44,45,8,39,46,47,12,12,13,14,15,48,49,50,51,52,53,54,55,56,57,58,59,15,25,26,27,51,60,61,62,55,63,64,65,59,66,67,68,27,37,38,39,62,69,70,71,65,72,73,74,68,75,76,77,39,46,47,12,71,78,79,48,74,80,81,52,77,82,83,56,56,57,58,59,84,85,86,87,88,89,90,91,92,93,94,95,59,66,67,68,87,96,97,98,91,99,100,101,95,102,103,104,68,75,76,77,98,105,106,107,101,108,109,110,104,111,112,113,77,82,83,56,107,114,115,84,110,116,117,88,113,118,119,92,120,121,122,123,124,125,126,127,128,129,130,131,132,133,134,135,123,136,137,120,127,138,139,124,131,140,141,128,135,142,143,132,132,133,134,135,144,145,146,147,148,149,150,151,68,152,153,154,135,142,143,132,147,155,156,144,151,157,158,148,154,159,160,68,161,162,163,164,165,166,167,168,169,170,171,172,173,174,175,176,164,177,178,161,168,179,180,165,172,181,182,169,176,183,184,173,173,174,175,176,185,186,187,188,189,190,191,192,193,194,195,196,176,183,184,173,188,197,198,185,192,199,200,189,196,201,202,193,203,203,203,203,204,205,206,207,208,208,208,208,209,210,211,212,203,203,203,203,207,213,214,215,208,208,208,208,212,216,217,218,203,203,203,203,215,219,220,221,208,208,208,208,218,222,223,224,203,203,203,203,221,225,226,204,208,208,208,208,224,227,228,209,209,210,211,212,229,230,231,232,233,234,235,236,237,238,239,240,212,216,217,218,232,241,242,243,236,244,245,246,240,247,248,249,218,222,223,224,243,250,251,252,246,253,254,255,249,256,257,258,224,227,228,209,252,259,260,229,255,261,262,233,258,263,264,237,265,265,265,265,266,267,268,269,270,271,272,273,92,119,118,113,265,265,265,265,269,274,275,276,273,277,278,279,113,112,111,104,265,265,265,265,276,280,281,282,279,283,284,285,104,103,102,95,265,265,265,265,282,286,287,266,285,288,289,270,95,94,93,92],v:[1.4,0,2.4,1.4,-.784,2.4,.784,-1.4,2.4,0,-1.4,2.4,1.3375,0,2.53125,1.3375,-.749,2.53125,.749,-1.3375,2.53125,0,-1.3375,2.53125,1.4375,0,2.53125,1.4375,-.805,2.53125,.805,-1.4375,2.53125,0,-1.4375,2.53125,1.5,0,2.4,1.5,-.84,2.4,.84,-1.5,2.4,0,-1.5,2.4,-.784,-1.4,2.4,-1.4,-.784,2.4,-1.4,0,2.4,-.749,-1.3375,2.53125,-1.3375,-.749,2.53125,-1.3375,0,2.53125,-.805,-1.4375,2.53125,-1.4375,-.805,2.53125,-1.4375,0,2.53125,-.84,-1.5,2.4,-1.5,-.84,2.4,-1.5,0,2.4,-1.4,.784,2.4,-.784,1.4,2.4,0,1.4,2.4,-1.3375,.749,2.53125,-.749,1.3375,2.53125,0,1.3375,2.53125,-1.4375,.805,2.53125,-.805,1.4375,2.53125,0,1.4375,2.53125,-1.5,.84,2.4,-.84,1.5,2.4,0,1.5,2.4,.784,1.4,2.4,1.4,.784,2.4,.749,1.3375,2.53125,1.3375,.749,2.53125,.805,1.4375,2.53125,1.4375,.805,2.53125,.84,1.5,2.4,1.5,.84,2.4,1.75,0,1.875,1.75,-.98,1.875,.98,-1.75,1.875,0,-1.75,1.875,2,0,1.35,2,-1.12,1.35,1.12,-2,1.35,0,-2,1.35,2,0,.9,2,-1.12,.9,1.12,-2,.9,0,-2,.9,-.98,-1.75,1.875,-1.75,-.98,1.875,-1.75,0,1.875,-1.12,-2,1.35,-2,-1.12,1.35,-2,0,1.35,-1.12,-2,.9,-2,-1.12,.9,-2,0,.9,-1.75,.98,1.875,-.98,1.75,1.875,0,1.75,1.875,-2,1.12,1.35,-1.12,2,1.35,0,2,1.35,-2,1.12,.9,-1.12,2,.9,0,2,.9,.98,1.75,1.875,1.75,.98,1.875,1.12,2,1.35,2,1.12,1.35,1.12,2,.9,2,1.12,.9,2,0,.45,2,-1.12,.45,1.12,-2,.45,0,-2,.45,1.5,0,.225,1.5,-.84,.225,.84,-1.5,.225,0,-1.5,.225,1.5,0,.15,1.5,-.84,.15,.84,-1.5,.15,0,-1.5,.15,-1.12,-2,.45,-2,-1.12,.45,-2,0,.45,-.84,-1.5,.225,-1.5,-.84,.225,-1.5,0,.225,-.84,-1.5,.15,-1.5,-.84,.15,-1.5,0,.15,-2,1.12,.45,-1.12,2,.45,0,2,.45,-1.5,.84,.225,-.84,1.5,.225,0,1.5,.225,-1.5,.84,.15,-.84,1.5,.15,0,1.5,.15,1.12,2,.45,2,1.12,.45,.84,1.5,.225,1.5,.84,.225,.84,1.5,.15,1.5,.84,.15,-1.6,0,2.025,-1.6,-.3,2.025,-1.5,-.3,2.25,-1.5,0,2.25,-2.3,0,2.025,-2.3,-.3,2.025,-2.5,-.3,2.25,-2.5,0,2.25,-2.7,0,2.025,-2.7,-.3,2.025,-3,-.3,2.25,-3,0,2.25,-2.7,0,1.8,-2.7,-.3,1.8,-3,-.3,1.8,-3,0,1.8,-1.5,.3,2.25,-1.6,.3,2.025,-2.5,.3,2.25,-2.3,.3,2.025,-3,.3,2.25,-2.7,.3,2.025,-3,.3,1.8,-2.7,.3,1.8,-2.7,0,1.575,-2.7,-.3,1.575,-3,-.3,1.35,-3,0,1.35,-2.5,0,1.125,-2.5,-.3,1.125,-2.65,-.3,.9375,-2.65,0,.9375,-2,-.3,.9,-1.9,-.3,.6,-1.9,0,.6,-3,.3,1.35,-2.7,.3,1.575,-2.65,.3,.9375,-2.5,.3,1.125,-1.9,.3,.6,-2,.3,.9,1.7,0,1.425,1.7,-.66,1.425,1.7,-.66,.6,1.7,0,.6,2.6,0,1.425,2.6,-.66,1.425,3.1,-.66,.825,3.1,0,.825,2.3,0,2.1,2.3,-.25,2.1,2.4,-.25,2.025,2.4,0,2.025,2.7,0,2.4,2.7,-.25,2.4,3.3,-.25,2.4,3.3,0,2.4,1.7,.66,.6,1.7,.66,1.425,3.1,.66,.825,2.6,.66,1.425,2.4,.25,2.025,2.3,.25,2.1,3.3,.25,2.4,2.7,.25,2.4,2.8,0,2.475,2.8,-.25,2.475,3.525,-.25,2.49375,3.525,0,2.49375,2.9,0,2.475,2.9,-.15,2.475,3.45,-.15,2.5125,3.45,0,2.5125,2.8,0,2.4,2.8,-.15,2.4,3.2,-.15,2.4,3.2,0,2.4,3.525,.25,2.49375,2.8,.25,2.475,3.45,.15,2.5125,2.9,.15,2.475,3.2,.15,2.4,2.8,.15,2.4,0,0,3.15,.8,0,3.15,.8,-.45,3.15,.45,-.8,3.15,0,-.8,3.15,0,0,2.85,.2,0,2.7,.2,-.112,2.7,.112,-.2,2.7,0,-.2,2.7,-.45,-.8,3.15,-.8,-.45,3.15,-.8,0,3.15,-.112,-.2,2.7,-.2,-.112,2.7,-.2,0,2.7,-.8,.45,3.15,-.45,.8,3.15,0,.8,3.15,-.2,.112,2.7,-.112,.2,2.7,0,.2,2.7,.45,.8,3.15,.8,.45,3.15,.112,.2,2.7,.2,.112,2.7,.4,0,2.55,.4,-.224,2.55,.224,-.4,2.55,0,-.4,2.55,1.3,0,2.55,1.3,-.728,2.55,.728,-1.3,2.55,0,-1.3,2.55,1.3,0,2.4,1.3,-.728,2.4,.728,-1.3,2.4,0,-1.3,2.4,-.224,-.4,2.55,-.4,-.224,2.55,-.4,0,2.55,-.728,-1.3,2.55,-1.3,-.728,2.55,-1.3,0,2.55,-.728,-1.3,2.4,-1.3,-.728,2.4,-1.3,0,2.4,-.4,.224,2.55,-.224,.4,2.55,0,.4,2.55,-1.3,.728,2.55,-.728,1.3,2.55,0,1.3,2.55,-1.3,.728,2.4,-.728,1.3,2.4,0,1.3,2.4,.224,.4,2.55,.4,.224,2.55,.728,1.3,2.55,1.3,.728,2.55,.728,1.3,2.4,1.3,.728,2.4,0,0,0,1.425,0,0,1.425,.798,0,.798,1.425,0,0,1.425,0,1.5,0,.075,1.5,.84,.075,.84,1.5,.075,0,1.5,.075,-.798,1.425,0,-1.425,.798,0,-1.425,0,0,-.84,1.5,.075,-1.5,.84,.075,-1.5,0,.075,-1.425,-.798,0,-.798,-1.425,0,0,-1.425,0,-1.5,-.84,.075,-.84,-1.5,.075,0,-1.5,.075,.798,-1.425,0,1.425,-.798,0,.84,-1.5,.075,1.5,-.84,.075]};

/* One teapot, twelve fragment shaders. Dependency-free WebGL2.
   Pass 1 rasterises the mesh into two small buffers (normals/mask, wire/shadow/height/depth).
   Pass 2 draws each style into its own vertical strip of the same picture. */

'use strict';
const VS_MESH = `#version 300 es
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNor; layout(location=2) in vec3 aUvp;
uniform mat4 uVP; uniform mat3 uView; uniform float uYaw; uniform vec3 uEye, uFwd; uniform bool uShadow;
out vec3 vN; out vec3 vUvp; out float vH; out float vD; out vec3 vV;
void main(){
  float c=cos(uYaw), s=sin(uYaw); mat3 m=mat3(c,0,-s, 0,1,0, s,0,c);
  vec3 p=m*aPos; vH=aPos.y/3.15;
  if(uShadow){ vec3 l=vec3(-.62,1.,.42); p-=l*p.y; }
  vN=uView*(m*aNor); vV=uView*(uEye-p); vUvp=aUvp; vD=dot(p-uEye,uFwd);
  gl_Position=uVP*vec4(p,1);
}`;
const FS_MESH = `#version 300 es
precision highp float;
in vec3 vN; in vec3 vUvp; in float vH; in float vD; in vec3 vV;
uniform bool uShadow; uniform float uDist;
layout(location=0) out vec4 A; layout(location=1) out vec4 B;
void main(){
  if(uShadow){ A=vec4(0); B=vec4(0,1,0,0); return; }
  vec3 n=normalize(vN); if(dot(n,vV)<0.) n=-n;
  vec2 g=vUvp.xy*3., w=fwidth(g); vec2 d=abs(fract(g-.5)-.5)/max(w,vec2(1e-4));
  float wire=1.-smoothstep(.5,1.6,min(d.x,d.y));
  A=vec4(n.xy*.5+.5, vUvp.z, 1.);
  B=vec4(wire, 0., vH, clamp(.5-(vD-uDist)/8.,0.,1.));
}`;
const VS_QUAD = `#version 300 es
void main(){ vec2 p=vec2((gl_VertexID<<1)&2, gl_VertexID&2); gl_Position=vec4(p*2.-1.,0,1); }`;

function mesh(N) {
  const { p: P, v: V } = TEAPOT, pos = [], nor = [], uvp = [], idx = [];
  const B = t => { const u = 1 - t; return [u * u * u, 3 * t * u * u, 3 * t * t * u, t * t * t]; };
  const D = t => { const u = 1 - t; return [-3 * u * u, 3 * u * u - 6 * t * u, 6 * t * u - 3 * t * t, 3 * t * t]; };
  for (let k = 0; k < 32; k++) {
    const lid = k >= 20 && k < 28, part = lid ? 1 : k >= 12 && k < 20 ? .5 : 0, base = pos.length / 3;
    for (let i = 0; i <= N; i++) for (let j = 0; j <= N; j++) {
      const s = i / N, t = j / N, bs = B(s), bt = B(t), ds = D(s), dt = D(t), q = [0, 0, 0], a = [0, 0, 0], b = [0, 0, 0];
      for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) for (let x = 0; x < 3; x++) {
        const v = V[P[k * 16 + r * 4 + c] * 3 + x] * (lid && x < 2 ? 1.077 : 1);
        q[x] += bs[r] * bt[c] * v; a[x] += ds[r] * bt[c] * v; b[x] += bs[r] * dt[c] * v;
      }
      let n = [b[1] * a[2] - b[2] * a[1], b[2] * a[0] - b[0] * a[2], b[0] * a[1] - b[1] * a[0]];
      let l = Math.hypot(...n);
      if (l < 1e-6 || Math.hypot(q[0], q[1]) < 1e-5) { n = [0, 0, q[2] > 1.5 ? 1 : -1]; l = 1; }
      pos.push(q[0], q[2], -q[1]); nor.push(n[0] / l, n[2] / l, -n[1] / l); uvp.push(s, t, part);
    }
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
      const v = base + i * (N + 1) + j; idx.push(v, v + 1, v + N + 2, v, v + N + 2, v + N + 1);
    }
  }
  return { pos: new Float32Array(pos), nor: new Float32Array(nor), uvp: new Float32Array(uvp), idx: new Uint16Array(idx) };
}
const sub = (a, b) => a.map((v, i) => v - b[i]), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = a => { const l = Math.hypot(...a); return a.map(v => v / l); };
const mul = (a, b) => { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k]; return o; };

export function createTeapot(canvas, order) {
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'low-power', preserveDrawingBuffer: true });
  if (!gl) return null;
  const make = (vs, fs) => { const p = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); gl.attachShader(p, h); p[t] = h; } gl.linkProgram(p); return p; };
  const finish = (p, name) => {
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(name + ': ' + (gl.getShaderInfoLog(p[gl.FRAGMENT_SHADER]) || gl.getProgramInfoLog(p)));
    p.u = new Proxy({}, { get: (o, k) => k in o ? o[k] : (o[k] = gl.getUniformLocation(p, k)) }); return p;
  };
  const MAIN = '\nvoid main(){ outColor=vec4(style(gl_FragCoord.xy/uUnit),1); }';
  const meshP = make(VS_MESH, FS_MESH), progs = order.map(id => make(VS_QUAD, sources._common + '\n' + sources[id] + MAIN));
  finish(meshP, 'mesh'); progs.forEach((p, i) => finish(p, order[i]));

  const m = mesh(12), vao = gl.createVertexArray(), empty = gl.createVertexArray();
  gl.bindVertexArray(vao);
  [m.pos, m.nor, m.uvp].forEach((a, i) => { gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, a, gl.STATIC_DRAW); gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 3, gl.FLOAT, false, 0, 0); });
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, m.idx, gl.STATIC_DRAW);

  const glyph = gl.createTexture();
  function drawGlyphs() {
    const c = document.createElement('canvas'); c.width = 768; c.height = 128; const x = c.getContext('2d');
    x.fillStyle = '#000'; x.fillRect(0, 0, 768, 128); x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'alphabetic'; x.font = '900 142px Archivo, "Helvetica Neue", Arial, sans-serif';
    [...'TEAPOT'].forEach((ch, i) => { x.save(); x.beginPath(); x.rect(i * 128, 0, 128, 128); x.clip(); x.fillText(ch, i * 128 + 64, 115); x.restore(); });
    gl.bindTexture(gl.TEXTURE_2D, glyph); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c); gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  }
  drawGlyphs(); document.fonts?.load('900 40px Archivo').then(drawGlyphs, () => {});

  let W = 0, H = 0, buf = null;
  function resize(w, h) {
    if (w === W && h === H) return; W = canvas.width = w; H = canvas.height = h;
    if (buf) { buf.t.forEach(t => gl.deleteTexture(t)); buf.r.forEach(r => gl.deleteRenderbuffer(r)); gl.deleteFramebuffer(buf.ms); buf.fb.forEach(f => gl.deleteFramebuffer(f)); }
    const samples = Math.min(4, gl.getParameter(gl.MAX_SAMPLES));
    const ms = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, ms);
    const r = [gl.RGBA8, gl.RGBA8, gl.DEPTH_COMPONENT24].map((f, i) => { const b = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, b); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, f, W, H); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, i < 2 ? gl.COLOR_ATTACHMENT0 + i : gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, b); return b; });
    const levels = Math.floor(Math.log2(Math.max(W, H))) + 1;
    const t = [], fb = [0, 1].map(i => {
      const x = gl.createTexture(); t.push(x); gl.bindTexture(gl.TEXTURE_2D, x); gl.texStorage2D(gl.TEXTURE_2D, levels, gl.RGBA8, W, H);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, i ? gl.COLOR_ATTACHMENT1 : gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, x, 0); return f;
    });
    buf = { ms, r, t, fb };
  }

  /* s: { yaw, pitch, time, unit (buffer px per design unit), edges: [x0..xn] in 0..1, pointer:[x,y,strength] in buffer px } */
  function render(s) {
    const asp = W / H, half = Math.tan(.2), up = [0, 1, 0];
    const fit = Math.max(1.93 / half, 3.55 / (half * asp * .95));
    const target = [.2 * Math.cos(s.yaw), 1.40, -.2 * Math.sin(s.yaw)];
    const eye = [target[0], target[1] + Math.sin(s.pitch) * fit, target[2] + Math.cos(s.pitch) * fit];
    const f = norm(sub(target, eye)), r = norm(cross(f, up)), u = cross(r, f), n = 1, fr = fit + 40;
    const view = new Float32Array([r[0], u[0], -f[0], 0, r[1], u[1], -f[1], 0, r[2], u[2], -f[2], 0, -dot(r, eye), -dot(u, eye), dot(f, eye), 1]);
    const P0 = 1 / (half * asp), P1 = 1 / half, A = -(fr + n) / (fr - n), B = -2 * fr * n / (fr - n);
    const vp = mul(new Float32Array([P0, 0, 0, 0, 0, P1, 0, 0, 0, 0, A, -1, 0, 0, B, 0]), view);
    const invV = new Float32Array([r[0], r[1], r[2], 0, u[0], u[1], u[2], 0, -f[0], -f[1], -f[2], 0, eye[0], eye[1], eye[2], 1]);
    const inv = mul(invV, new Float32Array([1 / P0, 0, 0, 0, 0, 1 / P1, 0, 0, 0, 0, 0, 1 / B, 0, 0, -1, A / B]));

    gl.bindFramebuffer(gl.FRAMEBUFFER, buf.ms); gl.viewport(0, 0, W, H); gl.disable(gl.SCISSOR_TEST);
    gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.useProgram(meshP); const q = meshP.u; gl.bindVertexArray(vao);
    gl.uniformMatrix4fv(q.uVP, false, vp); gl.uniformMatrix3fv(q.uView, false, [r[0], u[0], -f[0], r[1], u[1], -f[1], r[2], u[2], -f[2]]);
    gl.uniform1f(q.uYaw, s.yaw); gl.uniform3fv(q.uEye, eye); gl.uniform3fv(q.uFwd, f); gl.uniform1f(q.uDist, fit);
    gl.disable(gl.DEPTH_TEST); gl.uniform1i(q.uShadow, 1); gl.drawElements(gl.TRIANGLES, m.idx.length, gl.UNSIGNED_SHORT, 0);
    gl.enable(gl.DEPTH_TEST); gl.uniform1i(q.uShadow, 0); gl.drawElements(gl.TRIANGLES, m.idx.length, gl.UNSIGNED_SHORT, 0);
    gl.disable(gl.DEPTH_TEST);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, buf.ms);
    [0, 1].forEach(i => {
      gl.readBuffer(gl.COLOR_ATTACHMENT0 + i); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, buf.fb[i]); gl.drawBuffers(i ? [gl.NONE, gl.COLOR_ATTACHMENT1] : [gl.COLOR_ATTACHMENT0]);
      gl.blitFramebuffer(0, 0, W, H, 0, 0, W, H, gl.COLOR_BUFFER_BIT, gl.NEAREST);
      gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, buf.t[i]); gl.generateMipmap(gl.TEXTURE_2D);
    });
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, glyph); gl.activeTexture(gl.TEXTURE0);

    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.bindVertexArray(empty); gl.enable(gl.SCISSOR_TEST);
    progs.forEach((p, i) => {
      const x0 = Math.round(s.edges[i] * W), x1 = Math.round(s.edges[i + 1] * W); if (x1 <= x0) return;
      gl.scissor(x0, 0, x1 - x0, H); gl.useProgram(p); const v = p.u, ptr = s.pointer || [0, 0, 0];
      gl.uniform1i(v.uA, 0); gl.uniform1i(v.uB, 1); gl.uniform1i(v.uGlyph, 2);
      gl.uniform2f(v.uRes, W, H); gl.uniform1f(v.uUnit, s.unit); gl.uniform1f(v.uTime, s.time);
      gl.uniform3f(v.uPointer, ptr[0] / s.unit, ptr[1] / s.unit, ptr[2]); gl.uniformMatrix4fv(v.uInvVP, false, inv); gl.uniform3fv(v.uEye, eye);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    });
  }
  return { resize, render, gl };
};
