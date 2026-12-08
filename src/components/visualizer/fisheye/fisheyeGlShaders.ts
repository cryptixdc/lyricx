// src/components/visualizer/fisheye/fisheyeGlShaders.ts
// WebGL2 convex bulbous Fisheye TV spherical projection, prism dispersion, bezel frame, and scanlines.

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
uniform float uLens;
uniform float uChromatic;
uniform float uScanlines;
uniform float uBounce;
uniform float uTvFrame;
uniform float uStatic;
uniform float uSeeThrough;
uniform vec3 uBezelColor;

in vec2 vUv;
out vec4 outColor;

float roundedBoxSdf(vec2 p, vec2 b, float r) {
    vec2 q = abs(p) - b + vec2(r);
    return min(max(q.x, q.y), 0.0) + length(max(q, 0.0)) - r;
}

vec2 fisheyeWarp(vec2 uv, float strength, float pulse) {
    vec2 p = uv * 2.0 - 1.0;
    float r = length(p);
    float k = clamp(strength * (0.55 + pulse * 0.08), 0.0, 1.35);
    if (k < 0.01 || r < 0.0001) return uv;
    float factor = atan(r * k) / (r * atan(k));
    vec2 warped = p * factor;
    if (uTvFrame > 0.5 && uSeeThrough < 0.5) {
        warped /= mix(1.0, 1.08, clamp(strength * 0.5, 0.0, 1.0));
    }
    return warped * 0.5 + 0.5;
}

void main() {
    vec2 p = vUv * 2.0 - 1.0;

    if (uTvFrame > 0.5 && uSeeThrough < 0.5) {
        float outerDist = roundedBoxSdf(p, vec2(0.96, 0.94), 0.14);
        if (outerDist > 0.0) {
            // Subtle molded studio TV housing outside rounded screen glass
            float rimLight = clamp(1.0 - outerDist * 18.0, 0.0, 1.0);
            vec3 housing = uBezelColor * 0.55 + vec3(0.06, 0.08, 0.12) * rimLight;
            outColor = vec4(housing, 1.0);
            return;
        }
    }

    vec2 baseUv = fisheyeWarp(vUv, uLens, uBounce);
    if (baseUv.x < 0.0 || baseUv.x > 1.0 || baseUv.y < 0.0 || baseUv.y > 1.0) {
        outColor = uSeeThrough > 0.5 ? vec4(0.0) : vec4(uBezelColor * 0.3, 1.0);
        return;
    }

    // Radial prism dispersion increases cleanly near the bulging lens perimeter
    vec2 radial = baseUv - 0.5;
    float r2 = dot(radial, radial);
    vec2 splitVec = radial * (0.004 + 0.022 * r2) * uChromatic;
    vec2 uvR = clamp(baseUv + splitVec, 0.0, 1.0);
    vec2 uvB = clamp(baseUv - splitVec, 0.0, 1.0);

    vec4 colR = texture(uTex, uvR);
    vec4 colG = texture(uTex, baseUv);
    vec4 colB = texture(uTex, uvB);

    vec3 color = vec3(colR.r, colG.g, colB.b);
    float alpha = clamp(max(colG.a, max(colR.a, colB.a)), 0.0, 1.0);

    // Subtle phosphor horizontal scanlines curving subtly with spherical warp
    float scanPhase = baseUv.y * uResolution.y * 0.42 + (1.0 - uStatic) * uTime * 2.8;
    float scan = 0.5 + 0.5 * sin(scanPhase * 3.14159);
    color *= 1.0 - clamp(uScanlines, 0.0, 2.0) * 0.14 * scan;

    // Convex lens glass rim vignette and Fresnel studio catchlight
    float edgeVignette = clamp(1.0 - r2 * (0.45 + 0.35 * clamp(uLens, 0.0, 1.5)), 0.15, 1.0);
    color *= edgeVignette;

    if (uSeeThrough < 0.5) {
        float catchlight = smoothstep(0.46, 0.02, length((vUv - vec2(0.24, 0.80)) * vec2(1.0, 1.6)));
        color += vec3(0.07, 0.09, 0.12) * catchlight * (0.45 + 0.45 * uTvFrame);
        outColor = vec4(color, 1.0);
    } else {
        float finalAlpha = clamp(alpha * edgeVignette, 0.0, 1.0);
        outColor = vec4(min(color, vec3(finalAlpha)), finalAlpha);
    }
}`;

export interface FisheyeGlUniforms {
    time: number;
    lens: number;
    chromatic: number;
    scanlines: number;
    bounce: number;
    tvFrame: number;
    staticMode: number;
    seeThrough: number;
    bezelColor: [number, number, number];
}

export class FisheyeGlPresenter {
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
        lens: WebGLUniformLocation | null;
        chromatic: WebGLUniformLocation | null;
        scanlines: WebGLUniformLocation | null;
        bounce: WebGLUniformLocation | null;
        tvFrame: WebGLUniformLocation | null;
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
            lens: gl.getUniformLocation(program, 'uLens'),
            chromatic: gl.getUniformLocation(program, 'uChromatic'),
            scanlines: gl.getUniformLocation(program, 'uScanlines'),
            bounce: gl.getUniformLocation(program, 'uBounce'),
            tvFrame: gl.getUniformLocation(program, 'uTvFrame'),
            staticMode: gl.getUniformLocation(program, 'uStatic'),
            seeThrough: gl.getUniformLocation(program, 'uSeeThrough'),
            bezelColor: gl.getUniformLocation(program, 'uBezelColor'),
        };
    }

    static create(
        canvas: HTMLCanvasElement,
        onContextLost: () => void,
        onContextRestored: () => void,
    ): FisheyeGlPresenter | null {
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

        let presenterRef: FisheyeGlPresenter | null = null;
        const handleContextLost = (event: Event) => {
            event.preventDefault();
            if (presenterRef) presenterRef.contextLost = true;
            onContextLost();
        };
        const handleContextRestored = () => {
            if (presenterRef) presenterRef.contextLost = false;
            onContextRestored();
        };

        presenterRef = new FisheyeGlPresenter(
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

    draw(sourceCanvas: HTMLCanvasElement, outWidth: number, outHeight: number, uniforms: FisheyeGlUniforms): void {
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
        gl.uniform1f(this.loc.lens, uniforms.lens);
        gl.uniform1f(this.loc.chromatic, uniforms.chromatic);
        gl.uniform1f(this.loc.scanlines, uniforms.scanlines);
        gl.uniform1f(this.loc.bounce, uniforms.bounce);
        gl.uniform1f(this.loc.tvFrame, uniforms.tvFrame);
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
