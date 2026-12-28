// Builds public/glass/*.webp, the workout's glass ball (src/app/workout/workout-ring): one for
// each kind of step in each theme, and the window's reflection on its own, which glides as a
// step starts. Light is traced through a real sphere, once here rather than on every phone: the
// pictures never change as a workout runs, so nothing's drawn then but the ring.
// Run it again after changing the --ball-… tokens in src/styles/_tokens.scss, or the light below.
// Usage: node tools/build-glass.mjs
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';

const SIZE = 1024;
const styles = readFileSync(new URL('../src/styles/_tokens.scss', import.meta.url), 'utf8');
const rgb = (hex) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16) / 255);

/** The middle of each ball, from the tokens: the dark theme's are first, then the light's. */
function deep(phase, theme) {
    const found = [...styles.matchAll(new RegExp(`--ball-${phase}: (#[0-9a-f]{6})`, 'g'))];
    return rgb(found[theme === 'dark' ? 0 : 1][1]);
}

/** The ring's colours (_workout-colours.scss), which the ball has at its edge. */
const TINTS = { work: '#fd99a8', rest: '#38bdf8', reps: '#a78bfa' };

const SHADER = `
precision highp float;
uniform float size, pale, reflection;
uniform vec3 tint, deep;

float box(vec2 q, vec2 b, float r, float soft) {
    vec2 d = abs(q) - b + r;
    float k = length(max(d, 0.)) + min(max(d.x, d.y), 0.) - r;
    return 1. - smoothstep(-soft, soft, k);
}

// How much of a lamp, a rounded rectangle of size b facing from k, is seen looking along d
float lamp(vec3 d, vec3 k, vec2 b, float soft) {
    k = normalize(k);
    vec3 u = normalize(cross(vec3(0, 1, 0), k)), v = cross(k, u);
    float f = dot(d, k);
    return f < .05 ? 0. : box(vec2(dot(d, u), dot(d, v)) / f, b, .12, soft);
}

// The window, up to the left, with a bar across it
const vec3 WINDOW = vec3(-.6, .8, -.62);
vec3 window(vec3 d) {
    vec3 k = normalize(WINDOW), u = normalize(cross(vec3(0, 1, 0), k));
    float bar = smoothstep(.012, .03, abs(dot(d, u) / max(dot(d, k), .05)));
    return lamp(d, k, vec2(.5, .26), .035) * mix(.35, 1., bar) * vec3(11., 11.4, 12.);
}

// The rest of the room it's in: a tall strip of light to the right, and a lit floor
vec3 room(vec3 d) {
    vec3 c = mix(tint * .35, vec3(.62, .72, .85), smoothstep(-.5, .9, d.y)) * .55;
    c += lamp(d, vec3(.93, .1, -.66), vec2(.09, .7), .05) * vec3(3.6);
    return c + lamp(d, vec3(.25, -1., -.1), vec2(.6, .16), .12) * tint * 3.;
}

void main() {
    vec2 p = gl_FragCoord.xy / size * 2. - 1.;
    float r = length(p), px = 2.6 / size;
    float inside = 1. - smoothstep(1. - px, 1., r);
    vec2 q = p * min(1., .9995 / max(r, 1e-4));
    vec3 n = vec3(q, sqrt(max(1. - dot(q, q), 0.)));
    vec3 eye = vec3(0, 0, -1);
    float mirror = .04 + .96 * pow(1. - n.z, 5.);

    if (reflection > .5) {
        vec3 c = min(window(reflect(eye, n)) * mirror, vec3(1.));
        gl_FragColor = vec4(c, max(c.r, max(c.g, c.b))) * inside;
        return;
    }

    // Through the glass and out of the back, each colour bent a little differently
    vec3 through;
    for (int i = 0; i < 3; i++) {
        float bend = i == 0 ? 1.41 : i == 1 ? 1.45 : 1.5;
        vec3 d = refract(eye, n, 1. / bend);
        vec3 back = n - 2. * dot(n, d) * d;
        vec3 leaving = refract(d, -back, bend);
        if (dot(leaving, leaving) < .01) leaving = reflect(d, -back);
        leaving = normalize(leaving);
        vec3 seen = room(leaving) + window(leaving);
        if (i == 0) through.r = seen.r;
        else if (i == 1) through.g = seen.g;
        else through.b = seen.b;
    }
    // More glass to see through in the middle, so its colour's deeper there
    vec3 c = mix(tint, deep, smoothstep(.02, .72, n.z));
    // The light it gathers at its foot, away from the window: kept to the rim, as the brightest
    // of what's seen through it is, clear of the words
    float rim = smoothstep(.8, .95, r);
    float pool = pow(max(dot(n, normalize(vec3(.42, -.72, .2))), 0.), 6.);
    c += tint * pool * mix(.5, .1, pale) * mix(.3, 1., rim);
    c *= 1. - .34 * pow(max(dot(n, normalize(vec3(-.4, .75, .3))), 0.), 3.) * (1. - pale);
    c += through * pow(1. - n.z, 2.2) * .13 * mix(rim, 1., pale) + room(reflect(eye, n)) * mirror;
    // A dark line just inside the edge, and a bright one on it where the light catches
    c -= smoothstep(.93, 1., r) * (1. - smoothstep(.985, 1., r)) * mix(.16, .22, pale);
    float caught = smoothstep(-.2, 1., dot(p / max(r, 1e-4), normalize(vec2(-.6, .8))));
    c = mix(c, vec3(1.), smoothstep(.978, .995, r) * caught * .7);
    gl_FragColor = vec4(min(c, vec3(1.)), 1.) * inside;
}`;

/** In the page: draws the shader once with these uniforms, as a WebP data URL. */
function draw({ shader, size, uniforms }) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const gl = canvas.getContext('webgl', { preserveDrawingBuffer: true });
    const program = gl.createProgram();
    const add = (type, source) => {
        const part = gl.createShader(type);
        gl.shaderSource(part, source);
        gl.compileShader(part);
        if (!gl.getShaderParameter(part, gl.COMPILE_STATUS)) {
            throw new Error(gl.getShaderInfoLog(part));
        }
        gl.attachShader(program, part);
    };
    add(gl.VERTEX_SHADER, 'attribute vec2 at; void main() { gl_Position = vec4(at, 0, 1); }');
    add(gl.FRAGMENT_SHADER, shader);
    gl.linkProgram(program);
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.bindAttribLocation(program, 0, 'at');
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.viewport(0, 0, size, size);
    for (const [name, value] of Object.entries({ size, ...uniforms })) {
        const at = gl.getUniformLocation(program, name);
        if (Array.isArray(value)) gl.uniform3fv(at, value);
        else gl.uniform1f(at, value);
    }
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    return canvas.toDataURL('image/webp', 0.9);
}

const folder = new URL('../public/glass/', import.meta.url);
mkdirSync(folder, { recursive: true });
const browser = await chromium.launch();
const page = await browser.newPage();
async function save(name, uniforms) {
    const picture = await page.evaluate(draw, { shader: SHADER, size: SIZE, uniforms });
    const file = Buffer.from(picture.split(',')[1], 'base64');
    writeFileSync(new URL(`${name}.webp`, folder), file);
    console.log(`${name}.webp, ${Math.round(file.length / 1024)} kB`);
}
for (const theme of ['dark', 'light']) {
    for (const [phase, tint] of Object.entries(TINTS)) {
        await save(`${phase}-${theme}`, {
            tint: rgb(tint),
            deep: deep(phase, theme),
            pale: theme === 'light' ? 1 : 0,
            reflection: 0,
        });
    }
}
await save('reflection', { tint: [1, 1, 1], deep: [1, 1, 1], pale: 0, reflection: 1 });
await browser.close();
