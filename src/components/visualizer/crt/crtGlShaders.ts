// src/components/visualizer/crt/crtGlShaders.ts
// WebGL2 CRT post-processing pipeline: barrel glass curvature, scanlines, RGB triad, and glitch bursts.

const VERTEX_SHADER = `#version 300 es
in vec2 aPos;
out vec2 vUv;
void main() {
    vUv = aPos * 0.5 + 0.5;
    gl_Position = vec4(aPos, 0.0, 1.0);
}`;

const FRAGMENT_SHADER = `#version 300 es
precision highp float;

uniform sampler2D uTex;
uniform vec2 uResolution;
uniform float uTime;
uniform float uCurvature;
uniform float uScanlines;
uniform float uAberration;
uniform float uGlitch;
uniform float uWarmup;
uniform float uStatic;
uniform float uSeeThrough;
uniform vec3 uBezelColor;

in vec2 vUv;
out vec4 outColor;

vec2 curveUv(vec2 uv, float bend) {
    vec2 c = uv * 2.0 - 1.0;
    vec2 offset = abs(c.yx) / mix(12.0, 3.4, clamp(bend * 0.5, 0.0, 1.0));
    c = c + c * offset * offset * bend;
    return c * 0.5 + 0.5;
}

float hash12(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
}

void main() {
    vec2 curved = uCurvature > 0.01 ? curveUv(vUv, uCurvature * 0.65) : vUv;

    // Mask out pixels beyond rounded CRT bezel glass
    if (curved.x < 0.0 || curved.x > 1.0 || curved.y < 0.0 || curved.y > 1.0) {
        outColor = uSeeThrough > 0.5 ? vec4(0.0) : vec4(uBezelColor * 0.35, 1.0);
        return;
    }

    // Horizontal glitch micro-tear bursts triggered by transient audio spikes
    float sliceY = floor(curved.y * 42.0);
    float tearNoise = hash12(vec2(sliceY, floor(uTime * 18.0)));
    float tearMask = step(0.84, tearNoise) * uGlitch * (1.0 - uStatic);
    float tearOffset = (tearNoise - 0.5) * 0.032 * tearMask;
    vec2 sampleUv = vec2(clamp(curved.x + tearOffset, 0.0, 1.0), curved.y);

    // Beam turn-on vertical aperture warmup
    float beamHalfH = mix(0.015, 0.5, clamp(uWarmup, 0.0, 1.0));
    if (abs(sampleUv.y - 0.5) > beamHalfH && uWarmup < 0.999) {
        outColor = uSeeThrough > 0.5 ? vec4(0.0) : vec4(uBezelColor * 0.4, 1.0);
        return;
    }

    // Radial + lateral chromatic aberration (RGB phosphor gun convergence offset)
    vec2 radial = sampleUv - 0.5;
    float spread = (0.0018 + 0.0042 * dot(radial, radial)) * uAberration + tearMask * 0.0045;
    vec2 rUv = vec2(clamp(sampleUv.x + spread, 0.0, 1.0), sampleUv.y);
    vec2 bUv = vec2(clamp(sampleUv.x - spread, 0.0, 1.0), sampleUv.y);

    vec4 rCol = texture(uTex, rUv);
    vec4 gCol = texture(uTex, sampleUv);
    vec4 bCol = texture(uTex, bUv);
    vec3 color = vec3(rCol.r, gCol.g, bCol.b);
    float fringeAlpha = max(rCol.a, bCol.a);
    float alpha = clamp(max(gCol.a, fringeAlpha), 0.0, 1.0);

    // Subtle phosphor horizontal aperture-grille scanlines
    float scanPhase = sampleUv.y * uResolution.y * 0.5 + (1.0 - uStatic) * uTime * 2.2;
    float scanWave = 0.5 + 0.5 * sin(scanPhase * 3.14159);
    float scanAtten = 1.0 - clamp(uScanlines, 0.0, 2.0) * 0.18 * scanWave;
    color *= scanAtten;

    // Fine vertical RGB triad shadow mask
    float triadX = mod(gl_FragCoord.x, 3.0);
    vec3 triad = triadX < 1.0 ? vec3(1.06, 0.94, 0.94)
        : triadX < 2.0 ? vec3(0.94, 1.06, 0.94)
        : vec3(0.94, 0.94, 1.06);
    color *= mix(vec3(1.0), triad, clamp(uAberration * 0.45, 0.0, 0.85));

    // Curved corner bezel & glass vignette reflection
    vec2 edge = curved * (1.0 - curved);
    float vig = clamp(pow(edge.x * edge.y * 16.0, 0.24), 0.0, 1.0);
    float vigAmount = mix(0.92, vig, clamp(uCurvature * 0.55 + 0.25, 0.0, 1.0));
    color *= vigAmount;

    if (uSeeThrough < 0.5) {
        // Subtle top-left glass specular sheen
        float sheen = smoothstep(0.55, 0.0, length(curved - vec2(0.18, 0.14))) * 0.038 * clamp(uCurvature, 0.0, 1.2);
        color += vec3(sheen);
        outColor = vec4(color, 1.0);
    } else {
        // Texture is premultiplied-alpha; keep RGB clamped within alpha to avoid dark fringes
        float finalAlpha = clamp(alpha * vigAmount, 0.0, 1.0);
        outColor = vec4(min(color, vec3(finalAlpha)), finalAlpha);
    }
}`;

export interface CrtGlUniforms {
    time: number;
    curvature: number;
    scanlines: number;
    aberration: number;
    glitch: number;
    warmup: number;
    staticMode: number;
    seeThrough: number;
    bezelColor: [number, number, number];
}

export class CrtGlPresenter {
    private readonly canvas: HTMLCanvasElement;
    private readonly gl: WebGL2RenderingContext;
    private readonly program: WebGLProgram;
    private readonly vao: WebGLVertexArrayObject;
    private readonly vbo: WebGLBuffer;
    private readonly texture: WebGLTexture;
    private readonly handleContextLost: (event: Event) => void;
    private readonly handleContextRestored: () => void;
    private textureWidth = 0;
    private textureHeight = 0;
    private contextLost = false;
    private readonly loc: {
        resolution: WebGLUniformLocation | null;
        time: WebGLUniformLocation | null;
        curvature: WebGLUniformLocation | null;
        scanlines: WebGLUniformLocation | null;
        aberration: WebGLUniformLocation | null;
        glitch: WebGLUniformLocation | null;
        warmup: WebGLUniformLocation | null;
        staticMode: WebGLUniformLocation | null;
        seeThrough: WebGLUniformLocation | null;
        bezelColor: WebGLUniformLocation | null;
    };

    private constructor(
        canvas: HTMLCanvasElement,
        gl: WebGL2RenderingContext,
        program: WebGLProgram,
        vao: WebGLVertexArrayObject,
        vbo: WebGLBuffer,
        texture: WebGLTexture,
        handleContextLost: (event: Event) => void,
        handleContextRestored: () => void,
    ) {
        this.canvas = canvas;
        this.gl = gl;
        this.program = program;
        this.vao = vao;
        this.vbo = vbo;
        this.texture = texture;
        this.handleContextLost = handleContextLost;
        this.handleContextRestored = handleContextRestored;
        canvas.addEventListener('webglcontextlost', handleContextLost);
        canvas.addEventListener('webglcontextrestored', handleContextRestored);
        this.loc = {
            resolution: gl.getUniformLocation(program, 'uResolution'),
            time: gl.getUniformLocation(program, 'uTime'),
            curvature: gl.getUniformLocation(program, 'uCurvature'),
            scanlines: gl.getUniformLocation(program, 'uScanlines'),
            aberration: gl.getUniformLocation(program, 'uAberration'),
            glitch: gl.getUniformLocation(program, 'uGlitch'),
            warmup: gl.getUniformLocation(program, 'uWarmup'),
            staticMode: gl.getUniformLocation(program, 'uStatic'),
            seeThrough: gl.getUniformLocation(program, 'uSeeThrough'),
            bezelColor: gl.getUniformLocation(program, 'uBezelColor'),
        };
    }

    static create(
        canvas: HTMLCanvasElement,
        onContextLost: () => void,
        onContextRestored: () => void,
    ): CrtGlPresenter | null {
        const gl = canvas.getContext('webgl2', {
            alpha: true,
            antialias: false,
            premultipliedAlpha: true,
            preserveDrawingBuffer: false,
            powerPreference: 'high-performance',
        });
        if (!gl) return null;
        const failGl = () => {
            gl.getExtension('WEBGL_lose_context')?.loseContext();
            return null;
        };

        const compile = (type: number, source: string) => {
            const shader = gl.createShader(type);
            if (!shader) return null;
            gl.shaderSource(shader, source);
            gl.compileShader(shader);
            if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
                gl.deleteShader(shader);
                return null;
            }
            return shader;
        };

        const vs = compile(gl.VERTEX_SHADER, VERTEX_SHADER);
        const fs = compile(gl.FRAGMENT_SHADER, FRAGMENT_SHADER);
        if (!vs || !fs) {
            if (vs) gl.deleteShader(vs);
            if (fs) gl.deleteShader(fs);
            return failGl();
        }

        const program = gl.createProgram();
        if (!program) {
            gl.deleteShader(vs);
            gl.deleteShader(fs);
            return failGl();
        }
        gl.attachShader(program, vs);
        gl.attachShader(program, fs);
        gl.linkProgram(program);
        gl.deleteShader(vs);
        gl.deleteShader(fs);
        if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
            gl.deleteProgram(program);
            return failGl();
        }

        const vao = gl.createVertexArray();
        const vbo = gl.createBuffer();
        const texture = gl.createTexture();
        if (!vao || !vbo || !texture) {
            if (texture) gl.deleteTexture(texture);
            if (vbo) gl.deleteBuffer(vbo);
            if (vao) gl.deleteVertexArray(vao);
            gl.deleteProgram(program);
            return failGl();
        }

        gl.bindVertexArray(vao);
        gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
        const posLoc = gl.getAttribLocation(program, 'aPos');
        gl.enableVertexAttribArray(posLoc);
        gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);
        gl.bindVertexArray(null);

        gl.bindTexture(gl.TEXTURE_2D, texture);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

        let presenterRef: CrtGlPresenter | null = null;
        const handleContextLost = (event: Event) => {
            event.preventDefault();
            if (presenterRef) presenterRef.contextLost = true;
            onContextLost();
        };
        const handleContextRestored = () => {
            if (presenterRef) presenterRef.contextLost = false;
            onContextRestored();
        };

        presenterRef = new CrtGlPresenter(
            canvas,
            gl,
            program,
            vao,
            vbo,
            texture,
            handleContextLost,
            handleContextRestored,
        );
        return presenterRef;
    }

    draw(sourceCanvas: HTMLCanvasElement, outWidth: number, outHeight: number, uniforms: CrtGlUniforms): void {
        const gl = this.gl;
        if (this.contextLost || gl.isContextLost()) return;
        gl.viewport(0, 0, outWidth, outHeight);
        gl.useProgram(this.program);
        gl.bindVertexArray(this.vao);

        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, this.texture);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 1);
        gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, 1);
        const texW = sourceCanvas.width;
        const texH = sourceCanvas.height;
        if (texW !== this.textureWidth || texH !== this.textureHeight) {
            this.textureWidth = texW;
            this.textureHeight = texH;
            gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, sourceCanvas);
        } else {
            gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, sourceCanvas);
        }

        gl.uniform2f(this.loc.resolution, outWidth, outHeight);
        gl.uniform1f(this.loc.time, uniforms.time);
        gl.uniform1f(this.loc.curvature, uniforms.curvature);
        gl.uniform1f(this.loc.scanlines, uniforms.scanlines);
        gl.uniform1f(this.loc.aberration, uniforms.aberration);
        gl.uniform1f(this.loc.glitch, uniforms.glitch);
        gl.uniform1f(this.loc.warmup, uniforms.warmup);
        gl.uniform1f(this.loc.staticMode, uniforms.staticMode);
        gl.uniform1f(this.loc.seeThrough, uniforms.seeThrough);
        gl.uniform3fv(this.loc.bezelColor, uniforms.bezelColor);

        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }

    destroy(): void {
        const gl = this.gl;
        this.canvas.removeEventListener('webglcontextlost', this.handleContextLost);
        this.canvas.removeEventListener('webglcontextrestored', this.handleContextRestored);
        if (!this.contextLost && !gl.isContextLost()) {
            gl.deleteTexture(this.texture);
            gl.deleteBuffer(this.vbo);
            gl.deleteVertexArray(this.vao);
            gl.deleteProgram(this.program);
            gl.getExtension('WEBGL_lose_context')?.loseContext();
        }
    }
}
