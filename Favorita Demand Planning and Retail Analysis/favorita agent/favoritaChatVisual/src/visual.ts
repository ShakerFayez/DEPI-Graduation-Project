/*
*  Power BI Visual CLI
*
*  Copyright (c) Microsoft Corporation
*  All rights reserved.
*  MIT License
*
*  Permission is hereby granted, free of charge, to any person obtaining a copy
*  of this software and associated documentation files (the ""Software""), to deal
*  in the Software without restriction, including without limitation the rights
*  to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
*  copies of the Software, and to permit persons to whom the Software is
*  furnished to do so, subject to the following conditions:
*
*  The above copyright notice and this permission notice shall be included in
*  all copies or substantial portions of the Software.
*
*  THE SOFTWARE IS PROVIDED *AS IS*, WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
*  IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
*  FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
*  AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
*  LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
*  OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
*  THE SOFTWARE.
*/
"use strict";

import powerbi from "powerbi-visuals-api";
import { FormattingSettingsService } from "powerbi-visuals-utils-formattingmodel";
import "./../style/visual.less";
import { LOCAL_API_KEY } from "./secrets";
import { VisualFormattingSettingsModel } from "./settings";

import VisualConstructorOptions = powerbi.extensibility.visual.VisualConstructorOptions;
import VisualUpdateOptions = powerbi.extensibility.visual.VisualUpdateOptions;
import IVisual = powerbi.extensibility.visual.IVisual;
import IVisualEventService = powerbi.extensibility.IVisualEventService;

// eslint-disable-next-line powerbi-visuals/no-http-string
const API_URL = "http://127.0.0.1:8000/ask";

const VISUAL_TITLE = "Favorita Agent";
const MIN_QUESTION_LENGTH = 2;
const REQUEST_TIMEOUT_MS = 45000;
const ORB_CONTAINER_PX = 150;
const COMPACT_BREAKPOINT_PX = 420;
const ULTRA_COMPACT_BREAKPOINT_PX = 290;
const SVG_NS = "http://www.w3.org/2000/svg";

const STARTER_PROMPTS: readonly { text: string; slotClass: string }[] = [
    { text: "How is WAPE calculated?", slotClass: "fav-pill-tl" },
    { text: "Explain the ABC × XYZ matrix", slotClass: "fav-pill-tr" },
    { text: "Why is 2017 data partial?", slotClass: "fav-pill-bl" },
    { text: "Which items have narrow store reach?", slotClass: "fav-pill-br" }
];

type OrbStateKey = "ready" | "thinking";

interface OrbStateConfig {
    speed: number;
    deep: [number, number, number];
    bright: [number, number, number];
    rim: [number, number, number];
    energy: (t: number) => number;
}

const ORB_STATES: Record<OrbStateKey, OrbStateConfig> = {
    ready: {
        speed: 0.10,
        deep: [0.048, 0.091, 0.091],
        bright: [0.069, 0.558, 0.497],
        rim: [0.201, 0.402, 0.397],
        energy: () => 0.14
    },
    thinking: {
        speed: 0.75,
        deep: [0.048, 0.091, 0.091],
        bright: [0.069, 0.558, 0.497],
        rim: [0.201, 0.402, 0.397],
        energy: (t: number) => 0.62 + 0.16 * Math.sin(3.1 * t)
    }
};

const ORB_STATE_KEYS: readonly OrbStateKey[] = ["ready", "thinking"];

const VERTEX_SHADER_SRC = `
  attribute vec2 a_pos;
  void main() {
    gl_Position = vec4(a_pos, 0.0, 1.0);
  }
`;

const FRAGMENT_SHADER_SRC = `
  precision highp float;

  uniform vec2 u_resolution;
  uniform vec2 u_center;
  uniform float u_radius;
  uniform float u_phase;
  uniform float u_energy;
  uniform float u_brightness;
  uniform vec3 u_deep;
  uniform vec3 u_bright;
  uniform vec3 u_rim;
  uniform vec2 u_pointer;
  uniform vec2 u_seed;

  float hash31(vec3 p) {
    p = fract(p * vec3(443.897, 441.423, 437.195));
    p += dot(p, p.yzx + 19.19);
    return fract((p.x + p.y) * p.z);
  }

  float vnoise(vec3 x) {
    vec3 i = floor(x);
    vec3 f = fract(x);
    f = f * f * (3.0 - 2.0 * f);

    float n000 = hash31(i + vec3(0.0, 0.0, 0.0));
    float n100 = hash31(i + vec3(1.0, 0.0, 0.0));
    float n010 = hash31(i + vec3(0.0, 1.0, 0.0));
    float n110 = hash31(i + vec3(1.0, 1.0, 0.0));
    float n001 = hash31(i + vec3(0.0, 0.0, 1.0));
    float n101 = hash31(i + vec3(1.0, 0.0, 1.0));
    float n011 = hash31(i + vec3(0.0, 1.0, 1.0));
    float n111 = hash31(i + vec3(1.0, 1.0, 1.0));

    float nx00 = mix(n000, n100, f.x);
    float nx10 = mix(n010, n110, f.x);
    float nx01 = mix(n001, n101, f.x);
    float nx11 = mix(n011, n111, f.x);

    float nxy0 = mix(nx00, nx10, f.y);
    float nxy1 = mix(nx01, nx11, f.y);

    return mix(nxy0, nxy1, f.z);
  }

  float fbm3(vec3 p) {
    float v = 0.0;
    v += 0.55 * vnoise(p * 1.0);
    v += 0.30 * vnoise(p * 2.1 + vec3(13.7, 5.2, 9.4));
    v += 0.15 * vnoise(p * 4.3 + vec3(27.1, 18.6, 3.9));
    return v;
  }

  vec3 warpField(vec3 p) {
    return vec3(
      fbm3(p + vec3(0.0, 0.0, 0.0)),
      fbm3(p + vec3(31.4, 17.2, 8.9)),
      fbm3(p + vec3(12.8, 43.1, 24.6))
    ) - 0.5;
  }

  float ditherNoise(vec2 uv) {
    vec3 p3 = fract(vec3(uv.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z) - 0.5;
  }

  void main() {
    vec2 screenPos = vec2(gl_FragCoord.x, u_resolution.y - gl_FragCoord.y);
    vec2 p = vec2(screenPos.x - u_center.x, u_center.y - screenPos.y) / max(u_radius, 1.0);
    float r = length(p);

    // Soft outer bloom that fades cleanly to 0 before the 150px canvas edge
    float outsideDist = max(0.0, r - 1.0);
    float bloomFalloff = exp(-outsideDist * 4.8) * smoothstep(1.36, 1.0, r);
    vec3 bloomSrgb = pow(max(u_rim, vec3(0.0)), vec3(1.0 / 2.2));
    float bloomAlpha = clamp(bloomFalloff * 0.42 * u_brightness, 0.0, 1.0);

    vec3 sphereColor = vec3(0.0);
    if (r < 1.04) {
      float rClamped = min(r, 0.9995);
      vec3 normal = vec3(p.x, p.y, sqrt(max(0.0, 1.0 - rClamped * rClamped)));

      vec3 viewRay = vec3(0.0, 0.0, -1.0);
      vec3 refracted = refract(viewRay, normal, 1.0 / 1.4);
      float chord = max(0.0, 2.0 * dot(-refracted, normal));

      vec3 accum = vec3(0.0);
      for (int i = 0; i < 10; i++) {
        float fi = (float(i) + 0.5) / 10.0;
        vec3 pos = normal + refracted * (chord * fi);

        pos.xy += u_pointer * (0.28 * (1.0 - fi));

        float angle = u_phase * 0.7 + pos.y * (0.6 + u_energy);
        float ca = cos(angle);
        float sa = sin(angle);
        vec3 rotPos = vec3(
          pos.x * ca - pos.z * sa,
          pos.y,
          pos.x * sa + pos.z * ca
        );

        vec3 baseSample = rotPos * 2.1;
        vec3 warpedSample = baseSample + warpField(baseSample) * 1.6;
        float d = fbm3(warpedSample);

        float shaped = smoothstep(0.40, 0.78, d);
        float shellFade = smoothstep(1.02, 0.35, length(pos));
        float density = shaped * shellFade;

        vec3 fogCol = mix(u_deep, u_bright, smoothstep(0.45, 0.90, d));
        accum += fogCol * density * 0.24;

        float threadField = vnoise(warpedSample * 1.6 + vec3(5.3, 11.7, 2.1));
        float filament = pow(max(0.0, 1.0 - abs(2.0 * threadField - 1.0)), 10.0);
        accum += u_bright * filament * shellFade * (0.5 + u_energy * 2.2) * 0.085;
      }

      // Rich deep-aqua glass interior body + rolled-off fog and luminous filaments
      vec3 interior = 1.0 - exp(-(accum + u_deep * 0.45) * 1.3);

      // Glass Fresnel edge glow with subtle chromatic dispersion
      float fresnelBase = clamp(1.0 - normal.z, 0.0, 1.0);
      vec3 rimSplit = vec3(
        pow(fresnelBase, 2.1),
        pow(fresnelBase, 2.6),
        pow(fresnelBase, 3.3)
      );
      interior += u_rim * rimSplit * 0.72;

      // Soft studio window highlight on upper-left glass face
      vec2 winCenter = vec2(-0.40, 0.47) + u_pointer * 0.45;
      vec2 winDelta = p - winCenter;
      float rad20 = radians(20.0);
      float cw = cos(rad20);
      float sw = sin(rad20);
      vec2 winLocal = vec2(
        winDelta.x * cw + winDelta.y * sw,
        -winDelta.x * sw + winDelta.y * cw
      );
      vec2 winBox = abs(winLocal) - vec2(0.16, 0.09);
      float winDist = length(max(winBox, 0.0)) + min(max(winBox.x, winBox.y), 0.0);
      float windowSpec = smoothstep(0.048, -0.022, winDist) * 0.88;
      interior += vec3(0.95, 0.98, 1.0) * windowSpec;

      // Subtle lower-right caustic echo
      vec2 echoCenter = vec2(0.36, -0.44) - u_pointer * 0.25;
      float echoDist = length(p - echoCenter);
      float echoSpec = smoothstep(0.24, 0.02, echoDist) * 0.16;
      interior += mix(u_rim, vec3(1.0), 0.45) * echoSpec;

      sphereColor = interior;
    }

    float pixelWidth = 2.0 / max(u_radius, 1.0);
    float sphereMask = 1.0 - smoothstep(1.0 - pixelWidth * 0.5, 1.0 + pixelWidth * 0.5, r);

    vec3 sphereSrgb = pow(max(sphereColor * u_brightness, vec3(0.0)), vec3(1.0 / 2.2));

    // Confine per-pixel dithering strictly inside r <= 1.0 so transparent pixels stay 100% clean
    if (r <= 1.0) {
      sphereSrgb += ditherNoise(gl_FragCoord.xy + u_seed) * 0.018;
    }

    vec3 finalRgb = mix(bloomSrgb, sphereSrgb, sphereMask);
    float finalAlpha = mix(bloomAlpha, u_brightness, sphereMask);

    if (finalAlpha < 0.001) {
      gl_FragColor = vec4(0.0, 0.0, 0.0, 0.0);
      return;
    }

    gl_FragColor = vec4(clamp(finalRgb, 0.0, 1.0), clamp(finalAlpha, 0.0, 1.0));
  }
`;

interface OrbUniformLocations {
    u_resolution: WebGLUniformLocation | null;
    u_center: WebGLUniformLocation | null;
    u_radius: WebGLUniformLocation | null;
    u_phase: WebGLUniformLocation | null;
    u_energy: WebGLUniformLocation | null;
    u_brightness: WebGLUniformLocation | null;
    u_deep: WebGLUniformLocation | null;
    u_bright: WebGLUniformLocation | null;
    u_rim: WebGLUniformLocation | null;
    u_pointer: WebGLUniformLocation | null;
    u_seed: WebGLUniformLocation | null;
}

class AquaOrbController {
    private canvas: HTMLCanvasElement;
    private fallbackEl: HTMLElement;
    private gl: WebGLRenderingContext | null = null;
    private uniforms: OrbUniformLocations | null = null;
    private webglReady: boolean = false;
    private readonly prefersReducedMotion: boolean;
    private readonly resolutionSteps: number[];
    private resStepIndex: number = 0;
    private slowFrameStreak: number = 0;
    private rafId: number | null = null;
    private lastFrameTime: number = 0;
    private isPageHidden: boolean = false;
    private isWelcomeVisible: boolean = true;
    private destroyed: boolean = false;

    private sim: {
        targetState: OrbStateKey;
        weights: Record<OrbStateKey, number>;
        phase: number;
        energy: number;
        loadScale: number;
        loadBrightness: number;
        kick: number;
        pointerTargetX: number;
        pointerTargetY: number;
        pointerX: number;
        pointerY: number;
    };

    private onVisibilityChange: () => void;
    private onPointerMove: (e: PointerEvent) => void;
    private onPointerLeave: () => void;
    private onPointerDown: (e: PointerEvent) => void;

    constructor(
        canvas: HTMLCanvasElement,
        fallbackEl: HTMLElement,
        interactionSurface: HTMLElement
    ) {
        this.canvas = canvas;
        this.fallbackEl = fallbackEl;
        this.prefersReducedMotion =
            typeof window !== "undefined" &&
            typeof window.matchMedia === "function" &&
            window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        this.isPageHidden = typeof document !== "undefined" ? document.hidden : false;

        const baseDpr = typeof window !== "undefined" ? Math.min(window.devicePixelRatio || 1, 2) : 1;
        this.resolutionSteps = [baseDpr, Math.min(baseDpr, 1.5), 1.0, 0.75];

        this.sim = {
            targetState: "ready",
            weights: { ready: 1, thinking: 0 },
            phase: 1.4,
            energy: 0.14,
            loadScale: this.prefersReducedMotion ? 1.0 : 0.82,
            loadBrightness: this.prefersReducedMotion ? 1.0 : 0.0,
            kick: 0.0,
            pointerTargetX: 0,
            pointerTargetY: 0,
            pointerX: 0,
            pointerY: 0
        };

        this.webglReady = this.initWebGL();
        if (!this.webglReady) {
            this.canvas.style.display = "none";
            this.fallbackEl.classList.add("is-active");
        } else {
            this.resizeCanvas();
        }

        this.onVisibilityChange = () => {
            this.isPageHidden = document.hidden;
            this.syncAnimationLoop();
        };

        this.onPointerMove = (e: PointerEvent) => {
            if (this.prefersReducedMotion || !this.isWelcomeVisible) {
                return;
            }
            const rect = this.canvas.getBoundingClientRect();
            if (rect.width <= 0 || rect.height <= 0) {
                return;
            }
            const cx = rect.left + rect.width * 0.5;
            const cy = rect.top + rect.height * 0.5;
            const nx = (e.clientX - cx) / Math.max(rect.width, 1);
            const ny = (e.clientY - cy) / Math.max(rect.height, 1);
            this.sim.pointerTargetX = Math.max(-1, Math.min(1, nx));
            this.sim.pointerTargetY = Math.max(-1, Math.min(1, -ny));
        };

        this.onPointerLeave = () => {
            this.sim.pointerTargetX = 0;
            this.sim.pointerTargetY = 0;
        };

        this.onPointerDown = (e: PointerEvent) => {
            const rect = this.canvas.getBoundingClientRect();
            const radiusPx = Math.min(rect.width, rect.height) * 0.36;
            const cx = rect.left + rect.width * (0.5 + this.sim.pointerX * 0.014);
            const cy = rect.top + rect.height * (0.5 - this.sim.pointerY * 0.014);
            if (Math.hypot(e.clientX - cx, e.clientY - cy) <= radiusPx * 1.1) {
                this.sim.kick = Math.min(1.6, this.sim.kick + 1.0);
                if (this.prefersReducedMotion) {
                    this.renderFrame(performance.now());
                    this.sim.kick = 0;
                }
            }
        };

        document.addEventListener("visibilitychange", this.onVisibilityChange);
        interactionSurface.addEventListener("pointermove", this.onPointerMove, { passive: true });
        interactionSurface.addEventListener("pointerleave", this.onPointerLeave, { passive: true });
        this.canvas.addEventListener("pointerdown", this.onPointerDown);

        if (this.prefersReducedMotion) {
            this.renderFrame(performance.now());
        } else {
            this.syncAnimationLoop();
        }
    }

    private initWebGL(): boolean {
        try {
            const gl = this.canvas.getContext("webgl", {
                alpha: true,
                premultipliedAlpha: false,
                antialias: false,
                depth: false,
                stencil: false,
                powerPreference: "high-performance"
            });
            if (!gl) {
                return false;
            }

            const compileShader = (type: number, source: string): WebGLShader | null => {
                const shader = gl.createShader(type);
                if (!shader) {
                    return null;
                }
                gl.shaderSource(shader, source);
                gl.compileShader(shader);
                if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
                    gl.deleteShader(shader);
                    return null;
                }
                return shader;
            };

            const vs = compileShader(gl.VERTEX_SHADER, VERTEX_SHADER_SRC);
            const fs = compileShader(gl.FRAGMENT_SHADER, FRAGMENT_SHADER_SRC);
            if (!vs || !fs) {
                return false;
            }

            const program = gl.createProgram();
            if (!program) {
                return false;
            }
            gl.attachShader(program, vs);
            gl.attachShader(program, fs);
            gl.linkProgram(program);
            if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
                return false;
            }

            gl.useProgram(program);
            gl.disable(gl.BLEND);
            gl.clearColor(0.0, 0.0, 0.0, 0.0);

            const buffer = gl.createBuffer();
            gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
            gl.bufferData(
                gl.ARRAY_BUFFER,
                new Float32Array([-1, -1, 3, -1, -1, 3]),
                gl.STATIC_DRAW
            );

            const posLoc = gl.getAttribLocation(program, "a_pos");
            gl.enableVertexAttribArray(posLoc);
            gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);

            this.gl = gl;
            this.uniforms = {
                u_resolution: gl.getUniformLocation(program, "u_resolution"),
                u_center: gl.getUniformLocation(program, "u_center"),
                u_radius: gl.getUniformLocation(program, "u_radius"),
                u_phase: gl.getUniformLocation(program, "u_phase"),
                u_energy: gl.getUniformLocation(program, "u_energy"),
                u_brightness: gl.getUniformLocation(program, "u_brightness"),
                u_deep: gl.getUniformLocation(program, "u_deep"),
                u_bright: gl.getUniformLocation(program, "u_bright"),
                u_rim: gl.getUniformLocation(program, "u_rim"),
                u_pointer: gl.getUniformLocation(program, "u_pointer"),
                u_seed: gl.getUniformLocation(program, "u_seed")
            };

            return true;
        } catch {
            return false;
        }
    }

    private resizeCanvas(): void {
        if (!this.webglReady || !this.gl) {
            return;
        }
        const scale = this.resolutionSteps[this.resStepIndex];
        const w = Math.max(1, Math.floor(ORB_CONTAINER_PX * scale));
        const h = Math.max(1, Math.floor(ORB_CONTAINER_PX * scale));
        if (this.canvas.width !== w || this.canvas.height !== h) {
            this.canvas.width = w;
            this.canvas.height = h;
            this.gl.viewport(0, 0, w, h);
        }
    }

    public setState(state: OrbStateKey): void {
        this.sim.targetState = state;
        this.fallbackEl.classList.toggle("is-thinking", state === "thinking");

        if (this.prefersReducedMotion && this.webglReady) {
            for (const k of ORB_STATE_KEYS) {
                this.sim.weights[k] = k === state ? 1 : 0;
            }
            this.sim.energy = ORB_STATES[state].energy(0.6);
            this.renderFrame(performance.now());
        }
    }

    public setWelcomeVisible(visible: boolean): void {
        this.isWelcomeVisible = visible;
        this.syncAnimationLoop();
    }

    private shouldAnimate(): boolean {
        return !this.destroyed && this.webglReady && this.isWelcomeVisible && !this.isPageHidden && !this.prefersReducedMotion;
    }

    private syncAnimationLoop(): void {
        if (this.shouldAnimate()) {
            if (this.rafId === null) {
                this.lastFrameTime = performance.now();
                this.rafId = requestAnimationFrame(this.tick);
            }
        } else if (this.rafId !== null) {
            cancelAnimationFrame(this.rafId);
            this.rafId = null;
        }
    }

    private tick = (now: number): void => {
        if (!this.shouldAnimate()) {
            this.rafId = null;
            return;
        }

        const rawDt = (now - this.lastFrameTime) / 1000;
        this.lastFrameTime = now;

        if (rawDt > 0.036 && this.resStepIndex < this.resolutionSteps.length - 1) {
            this.slowFrameStreak += 1;
            if (this.slowFrameStreak >= 6) {
                this.resStepIndex += 1;
                this.slowFrameStreak = 0;
                this.resizeCanvas();
            }
        } else {
            this.slowFrameStreak = Math.max(0, this.slowFrameStreak - 1);
        }

        const dt = Math.min(Math.max(rawDt, 0), 0.05);
        const tSec = now / 1000;

        const stateAlpha = 1 - Math.exp(-3.2 * dt);
        let weightSum = 0;
        for (const k of ORB_STATE_KEYS) {
            const target = k === this.sim.targetState ? 1 : 0;
            this.sim.weights[k] += (target - this.sim.weights[k]) * stateAlpha;
            weightSum += this.sim.weights[k];
        }
        if (weightSum > 0) {
            for (const k of ORB_STATE_KEYS) {
                this.sim.weights[k] /= weightSum;
            }
        }

        let blendedSpeed = 0;
        let targetEnergy = 0;
        for (const k of ORB_STATE_KEYS) {
            const w = this.sim.weights[k];
            blendedSpeed += ORB_STATES[k].speed * w;
            targetEnergy += ORB_STATES[k].energy(tSec) * w;
        }

        const energyAlpha = 1 - Math.exp(-5.0 * dt);
        this.sim.energy += (targetEnergy - this.sim.energy) * energyAlpha;

        if (this.sim.kick > 0.0005) {
            this.sim.kick *= Math.exp(-2.2 * dt);
        } else {
            this.sim.kick = 0;
        }

        this.sim.phase += dt * (blendedSpeed + this.sim.kick * 1.6);

        const loadAlpha = 1 - Math.exp(-1.7 * dt);
        this.sim.loadScale += (1.0 - this.sim.loadScale) * loadAlpha;
        this.sim.loadBrightness += (1.0 - this.sim.loadBrightness) * loadAlpha;

        const pointerAlpha = 1 - Math.exp(-4.0 * dt);
        this.sim.pointerX += (this.sim.pointerTargetX - this.sim.pointerX) * pointerAlpha;
        this.sim.pointerY += (this.sim.pointerTargetY - this.sim.pointerY) * pointerAlpha;

        this.renderFrame(now);
        this.rafId = requestAnimationFrame(this.tick);
    };

    private renderFrame(nowMs: number): void {
        if (!this.webglReady || !this.gl || !this.uniforms) {
            return;
        }

        const gl = this.gl;
        const u = this.uniforms;
        const w = this.canvas.width;
        const h = this.canvas.height;

        const cx = w * (0.5 + this.sim.pointerX * 0.014);
        const cy = h * (0.5 - this.sim.pointerY * 0.014);
        const radius = Math.min(w, h) * 0.36 * this.sim.loadScale;

        let deepR = 0;
        let deepG = 0;
        let deepB = 0;
        let brightR = 0;
        let brightG = 0;
        let brightB = 0;
        let rimR = 0;
        let rimG = 0;
        let rimB = 0;

        for (const k of ORB_STATE_KEYS) {
            const weight = this.sim.weights[k];
            if (weight <= 0.0001) {
                continue;
            }
            const st = ORB_STATES[k];
            deepR += st.deep[0] * weight;
            deepG += st.deep[1] * weight;
            deepB += st.deep[2] * weight;

            brightR += st.bright[0] * weight;
            brightG += st.bright[1] * weight;
            brightB += st.bright[2] * weight;

            rimR += st.rim[0] * weight;
            rimG += st.rim[1] * weight;
            rimB += st.rim[2] * weight;
        }

        const flareBrightness = this.sim.loadBrightness * (1.0 + this.sim.kick * 0.25);

        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.uniform2f(u.u_resolution, w, h);
        gl.uniform2f(u.u_center, cx, cy);
        gl.uniform1f(u.u_radius, radius);
        gl.uniform1f(u.u_phase, this.sim.phase);
        gl.uniform1f(u.u_energy, this.sim.energy + this.sim.kick * 0.7);
        gl.uniform1f(u.u_brightness, flareBrightness);
        gl.uniform3f(u.u_deep, deepR, deepG, deepB);
        gl.uniform3f(u.u_bright, brightR, brightG, brightB);
        gl.uniform3f(u.u_rim, rimR, rimG, rimB);
        gl.uniform2f(u.u_pointer, this.sim.pointerX, this.sim.pointerY);
        gl.uniform2f(u.u_seed, (nowMs * 0.017) % 97.0, (nowMs * 0.031) % 89.0);

        gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    public destroy(): void {
        this.destroyed = true;
        if (this.rafId !== null) {
            cancelAnimationFrame(this.rafId);
            this.rafId = null;
        }
        document.removeEventListener("visibilitychange", this.onVisibilityChange);
        this.canvas.removeEventListener("pointerdown", this.onPointerDown);
    }
}

interface AskResponse {
    answer?: unknown;
    model?: unknown;
}

interface ErrorResponsePayload {
    detail?: unknown;
    message?: unknown;
    error?: unknown;
}

function createSvgElement<K extends keyof SVGElementTagNameMap>(
    tag: K,
    attrs: Record<string, string>
): SVGElementTagNameMap[K] {
    const el = document.createElementNS(SVG_NS, tag);
    for (const [key, value] of Object.entries(attrs)) {
        el.setAttribute(key, value);
    }
    return el;
}

function createClearIcon(): SVGSVGElement {
    const svg = createSvgElement("svg", {
        width: "16",
        height: "16",
        viewBox: "0 0 16 16",
        fill: "none",
        stroke: "currentColor",
        "stroke-width": "1.6",
        "stroke-linecap": "round",
        "stroke-linejoin": "round",
        "aria-hidden": "true"
    });
    svg.appendChild(createSvgElement("path", { d: "M2.5 4.2h11" }));
    svg.appendChild(createSvgElement("path", { d: "M6 4.2V2.8a.8.8 0 0 1 .8-.8h2.4a.8.8 0 0 1 .8.8v1.4" }));
    svg.appendChild(createSvgElement("path", { d: "M4 4.2l.7 8.4a1.2 1.2 0 0 0 1.2 1.1h4.2a1.2 1.2 0 0 0 1.2-1.1l.7-8.4" }));
    svg.appendChild(createSvgElement("path", { d: "M6.7 7v4" }));
    svg.appendChild(createSvgElement("path", { d: "M9.3 7v4" }));
    return svg;
}

function createSendArrowIcon(): SVGSVGElement {
    const svg = createSvgElement("svg", {
        width: "15",
        height: "15",
        viewBox: "0 0 16 16",
        fill: "none",
        stroke: "currentColor",
        "stroke-width": "2",
        "stroke-linecap": "round",
        "stroke-linejoin": "round",
        "aria-hidden": "true"
    });
    svg.appendChild(createSvgElement("path", { d: "M8 12.5V3.5" }));
    svg.appendChild(createSvgElement("path", { d: "M3.8 7.5L8 3.3l4.2 4.2" }));
    return svg;
}

function appendInlineMarkdown(parent: HTMLElement, text: string): void {
    let cursor = 0;

    while (cursor < text.length) {
        const codeOpen = text.indexOf("`", cursor);
        const boldOpen = text.indexOf("**", cursor);

        const nextCode = codeOpen === -1 ? Number.POSITIVE_INFINITY : codeOpen;
        const nextBold = boldOpen === -1 ? Number.POSITIVE_INFINITY : boldOpen;

        if (nextCode === Number.POSITIVE_INFINITY && nextBold === Number.POSITIVE_INFINITY) {
            parent.appendChild(document.createTextNode(text.slice(cursor)));
            break;
        }

        if (nextCode < nextBold) {
            if (codeOpen > cursor) {
                parent.appendChild(document.createTextNode(text.slice(cursor, codeOpen)));
            }
            const codeClose = text.indexOf("`", codeOpen + 1);
            if (codeClose === -1) {
                parent.appendChild(document.createTextNode(text.slice(codeOpen)));
                break;
            }
            const codeEl = document.createElement("code");
            codeEl.textContent = text.slice(codeOpen + 1, codeClose);
            parent.appendChild(codeEl);
            cursor = codeClose + 1;
        } else {
            if (boldOpen > cursor) {
                parent.appendChild(document.createTextNode(text.slice(cursor, boldOpen)));
            }
            const boldClose = text.indexOf("**", boldOpen + 2);
            if (boldClose === -1) {
                parent.appendChild(document.createTextNode(text.slice(boldOpen)));
                break;
            }
            const strongEl = document.createElement("strong");
            appendInlineMarkdown(strongEl, text.slice(boldOpen + 2, boldClose));
            parent.appendChild(strongEl);
            cursor = boldClose + 2;
        }
    }
}

async function copyTextToClipboard(text: string): Promise<boolean> {
    try {
        if (typeof navigator !== "undefined" && navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
            await navigator.clipboard.writeText(text);
            return true;
        }
    } catch {
        // Fallback below when sandboxed Clipboard API is restricted
    }

    try {
        const temp = document.createElement("textarea");
        temp.value = text;
        temp.setAttribute("readonly", "");
        temp.style.position = "fixed";
        temp.style.opacity = "0";
        temp.style.pointerEvents = "none";
        document.body.appendChild(temp);
        temp.select();
        const copied = document.execCommand("copy");
        document.body.removeChild(temp);
        return copied;
    } catch {
        return false;
    }
}

function isCalloutParagraph(lines: string[]): boolean {
    if (lines.length === 0) {
        return false;
    }
    const first = lines[0].trim();
    return /^(?:⚠️|warning:|caveat:|guardrail:|important:|note:|\*\*(?:warning|caveat|guardrail|important|note)[:*])/i.test(
        first
    );
}

function renderCodeBlock(container: HTMLElement, lang: string, codeLines: string[]): void {
    const block = document.createElement("div");
    block.className = "fav-code-block";
    block.setAttribute("dir", "ltr");

    const codeHeader = document.createElement("div");
    codeHeader.className = "fav-code-header";

    const langLabel = document.createElement("span");
    langLabel.className = "fav-code-lang";
    langLabel.textContent = lang ? lang.toUpperCase() : "CODE";

    const codeText = codeLines.join("\n");
    const copyBtn = document.createElement("button");
    copyBtn.type = "button";
    copyBtn.className = "fav-code-copy";
    copyBtn.textContent = "Copy";
    let resetTimer: ReturnType<typeof setTimeout> | null = null;
    copyBtn.addEventListener("click", () => {
        void copyTextToClipboard(codeText).then((ok) => {
            copyBtn.textContent = ok ? "Copied" : "Unavailable";
            if (resetTimer) {
                clearTimeout(resetTimer);
            }
            resetTimer = setTimeout(() => {
                copyBtn.textContent = "Copy";
            }, 1500);
        });
    });

    codeHeader.appendChild(langLabel);
    codeHeader.appendChild(copyBtn);
    block.appendChild(codeHeader);

    const pre = document.createElement("pre");
    pre.className = "fav-code-pre";
    const code = document.createElement("code");
    code.textContent = codeText;
    pre.appendChild(code);
    block.appendChild(pre);

    container.appendChild(block);
}

function renderMarkdownToElement(container: HTMLElement, markdown: string): void {
    const lines = markdown.replace(/\r\n/g, "\n").split("\n");
    let paragraphLines: string[] = [];
    let quoteLines: string[] = [];
    let listEl: HTMLUListElement | HTMLOListElement | null = null;
    let listType: "ul" | "ol" | null = null;
    let inCodeBlock = false;
    let codeLang = "";
    let codeLines: string[] = [];

    const flushParagraph = (): void => {
        if (paragraphLines.length === 0) {
            return;
        }
        const p = document.createElement("p");
        p.setAttribute("dir", "auto");
        if (isCalloutParagraph(paragraphLines)) {
            p.className = "fav-md-callout";
        }
        paragraphLines.forEach((line, index) => {
            if (index > 0) {
                p.appendChild(document.createElement("br"));
            }
            appendInlineMarkdown(p, line);
        });
        container.appendChild(p);
        paragraphLines = [];
    };

    const flushQuote = (): void => {
        if (quoteLines.length === 0) {
            return;
        }
        const callout = document.createElement("div");
        callout.className = "fav-md-callout";
        callout.setAttribute("dir", "auto");
        quoteLines.forEach((line, index) => {
            if (index > 0) {
                callout.appendChild(document.createElement("br"));
            }
            appendInlineMarkdown(callout, line);
        });
        container.appendChild(callout);
        quoteLines = [];
    };

    const flushList = (): void => {
        listEl = null;
        listType = null;
    };

    for (const line of lines) {
        const fenceMatch = line.match(/^\s*```([a-zA-Z0-9_-]*)\s*$/);
        if (fenceMatch) {
            if (!inCodeBlock) {
                flushParagraph();
                flushQuote();
                flushList();
                inCodeBlock = true;
                codeLang = fenceMatch[1] || "";
                codeLines = [];
            } else {
                renderCodeBlock(container, codeLang, codeLines);
                inCodeBlock = false;
                codeLang = "";
                codeLines = [];
            }
            continue;
        }

        if (inCodeBlock) {
            codeLines.push(line);
            continue;
        }

        if (line.trim().length === 0) {
            flushParagraph();
            flushQuote();
            flushList();
            continue;
        }

        if (/^\s*([-*_])\1{2,}\s*$/.test(line)) {
            flushParagraph();
            flushQuote();
            flushList();
            const hr = document.createElement("hr");
            hr.className = "fav-md-hr";
            container.appendChild(hr);
            continue;
        }

        const quoteMatch = line.match(/^\s*>\s?(.*)$/);
        if (quoteMatch) {
            flushParagraph();
            flushList();
            quoteLines.push(quoteMatch[1]);
            continue;
        }
        flushQuote();

        const ulMatch = line.match(/^\s*[-*•]\s+(.*)$/);
        if (ulMatch) {
            flushParagraph();
            if (listType !== "ul" || !listEl) {
                listEl = document.createElement("ul");
                listEl.setAttribute("dir", "auto");
                container.appendChild(listEl);
                listType = "ul";
            }
            const li = document.createElement("li");
            li.setAttribute("dir", "auto");
            appendInlineMarkdown(li, ulMatch[1]);
            listEl.appendChild(li);
            continue;
        }

        const olMatch = line.match(/^\s*\d+[.)]\s+(.*)$/);
        if (olMatch) {
            flushParagraph();
            if (listType !== "ol" || !listEl) {
                listEl = document.createElement("ol");
                listEl.setAttribute("dir", "auto");
                container.appendChild(listEl);
                listType = "ol";
            }
            const li = document.createElement("li");
            li.setAttribute("dir", "auto");
            appendInlineMarkdown(li, olMatch[1]);
            listEl.appendChild(li);
            continue;
        }

        const headingMatch = line.match(/^\s*#{1,4}\s+(.*)$/);
        if (headingMatch) {
            flushParagraph();
            flushList();
            const heading = document.createElement("p");
            heading.className = "fav-md-heading";
            heading.setAttribute("dir", "auto");
            const strong = document.createElement("strong");
            appendInlineMarkdown(strong, headingMatch[1]);
            heading.appendChild(strong);
            container.appendChild(heading);
            continue;
        }

        flushList();
        paragraphLines.push(line);
    }

    if (inCodeBlock && codeLines.length > 0) {
        renderCodeBlock(container, codeLang, codeLines);
    }
    flushParagraph();
    flushQuote();
    flushList();
}

function extractErrorDetail(payload: unknown): string {
    if (!payload || typeof payload !== "object") {
        return "";
    }
    const record = payload as ErrorResponsePayload;
    if (typeof record.detail === "string" && record.detail.trim().length > 0) {
        return record.detail.trim();
    }
    if (typeof record.message === "string" && record.message.trim().length > 0) {
        return record.message.trim();
    }
    if (typeof record.error === "string" && record.error.trim().length > 0) {
        return record.error.trim();
    }
    return "";
}

function formatHttpErrorMessage(status: number, detail: string): string {
    const suffix = detail ? ` (${detail})` : "";
    switch (status) {
        case 401:
            return `Authentication failed (401): Invalid X-API-Key. Update LOCAL_API_KEY in src/secrets.ts to match the local backend.${suffix}`;
        case 422:
            return `Validation error (422): Question is too short or invalid (minimum ${MIN_QUESTION_LENGTH} characters required).${suffix}`;
        case 429:
            return `Daily quota reached (429): Rate limit or daily quota exceeded. Please try again later.${suffix}`;
        case 500:
            return `Backend error (500): The local FastAPI server encountered an error. Check the uvicorn console logs.${suffix}`;
        default:
            return `Request failed (HTTP ${status}).${suffix}`;
    }
}

export class Visual implements IVisual {
    private events: IVisualEventService;
    private target: HTMLElement;
    private formattingSettingsService: FormattingSettingsService;
    private formattingSettings: VisualFormattingSettingsModel;
    private root: HTMLDivElement | null = null;
    private headerEl: HTMLElement | null = null;
    private miniOrbEl: HTMLSpanElement | null = null;
    private welcomeStageEl: HTMLDivElement | null = null;
    private messagesEl: HTMLDivElement | null = null;
    private inputEl: HTMLTextAreaElement | null = null;
    private sendBtn: HTMLButtonElement | null = null;
    private clearBtn: HTMLButtonElement | null = null;
    private starterButtons: HTMLButtonElement[] = [];
    private orbController: AquaOrbController | null = null;
    private isLoading: boolean = false;
    private activeAbortController: AbortController | null = null;
    private cancelledByUser: boolean = false;

    constructor(options: VisualConstructorOptions) {
        this.events = options.host.eventService;
        this.target = options.element;
        this.target.style.position = "relative";
        this.target.style.width = "100%";
        this.target.style.height = "100%";
        this.target.style.margin = "0";
        this.target.style.padding = "0";
        this.target.style.boxSizing = "border-box";
        this.formattingSettingsService = new FormattingSettingsService();
        this.formattingSettings = new VisualFormattingSettingsModel();

        if (typeof document !== "undefined") {
            this.buildChatDom();
        }
    }

    private buildChatDom(): void {
        const root = document.createElement("div");
        root.id = "fav-chat-root";
        root.className = "fav-chat-root";

        // Minimal header: mini Aqua/Teal orb badge + "Favorita Agent" + subtle Clear button
        const header = document.createElement("header");
        header.className = "fav-chat-header";
        this.headerEl = header;

        const brand = document.createElement("div");
        brand.className = "fav-header-brand";

        const miniOrb = document.createElement("span");
        miniOrb.className = "fav-mini-orb";
        miniOrb.setAttribute("aria-hidden", "true");
        this.miniOrbEl = miniOrb;

        const title = document.createElement("span");
        title.className = "fav-chat-title";
        title.textContent = VISUAL_TITLE;

        brand.appendChild(miniOrb);
        brand.appendChild(title);

        const clearBtn = document.createElement("button");
        clearBtn.type = "button";
        clearBtn.className = "fav-clear-btn";
        clearBtn.title = "Clear conversation";
        clearBtn.setAttribute("aria-label", "Clear conversation");
        clearBtn.appendChild(createClearIcon());
        clearBtn.addEventListener("click", () => {
            this.handleClearConversation();
        });
        this.clearBtn = clearBtn;

        header.appendChild(brand);
        header.appendChild(clearBtn);
        root.appendChild(header);

        // Scrollable middle stage (holds welcome stage OR chat messages)
        const stageScroll = document.createElement("div");
        stageScroll.className = "fav-stage-scroll";

        const welcomeStage = document.createElement("div");
        welcomeStage.className = "fav-welcome-stage";
        this.welcomeStageEl = welcomeStage;

        const orbHub = document.createElement("div");
        orbHub.className = "fav-orb-hub";

        const orbWrap = document.createElement("div");
        orbWrap.className = "fav-orb-wrap";

        const orbCanvas = document.createElement("canvas");
        orbCanvas.className = "fav-orb-canvas";
        orbCanvas.setAttribute("aria-hidden", "true");

        const orbFallback = document.createElement("div");
        orbFallback.className = "fav-orb-fallback";
        orbFallback.setAttribute("aria-hidden", "true");

        orbWrap.appendChild(orbCanvas);
        orbWrap.appendChild(orbFallback);
        orbHub.appendChild(orbWrap);

        for (const prompt of STARTER_PROMPTS) {
            const pill = document.createElement("button");
            pill.type = "button";
            pill.className = `fav-starter-pill ${prompt.slotClass}`;
            pill.textContent = prompt.text;
            pill.addEventListener("click", () => {
                void this.submitQuestion(prompt.text);
            });
            this.starterButtons.push(pill);
            orbHub.appendChild(pill);
        }

        welcomeStage.appendChild(orbHub);

        const welcomeCopy = document.createElement("div");
        welcomeCopy.className = "fav-welcome-copy";

        const welcomeHeading = document.createElement("h1");
        welcomeHeading.className = "fav-welcome-heading";
        welcomeHeading.textContent = "Welcome to Favorita Agent";

        const welcomeSub = document.createElement("p");
        welcomeSub.className = "fav-welcome-sub";
        welcomeSub.textContent = "How can I help you?";

        welcomeCopy.appendChild(welcomeHeading);
        welcomeCopy.appendChild(welcomeSub);
        welcomeStage.appendChild(welcomeCopy);

        stageScroll.appendChild(welcomeStage);

        const messages = document.createElement("div");
        messages.className = "fav-messages is-hidden";
        this.messagesEl = messages;
        stageScroll.appendChild(messages);

        root.appendChild(stageScroll);

        // Text-only proportioned input footer
        const inputFooter = document.createElement("div");
        inputFooter.className = "fav-input-footer";

        const inputPill = document.createElement("div");
        inputPill.className = "fav-input-pill";

        const textarea = document.createElement("textarea");
        textarea.className = "fav-input";
        textarea.rows = 1;
        textarea.setAttribute("dir", "auto");
        textarea.placeholder = "Ask about KPIs, DAX measures, or model rules...";
        textarea.addEventListener("keydown", (event: KeyboardEvent) => {
            if (event.key === "Enter" && !event.shiftKey) {
                event.preventDefault();
                void this.handleSendFromInput();
            }
        });
        textarea.addEventListener("input", () => {
            this.adjustTextareaHeight();
        });
        this.inputEl = textarea;

        const sendBtn = document.createElement("button");
        sendBtn.type = "button";
        sendBtn.className = "fav-send-btn";
        sendBtn.title = "Send message";
        sendBtn.setAttribute("aria-label", "Send message");
        sendBtn.appendChild(createSendArrowIcon());
        sendBtn.addEventListener("click", () => {
            void this.handleSendFromInput();
        });
        this.sendBtn = sendBtn;

        inputPill.appendChild(textarea);
        inputPill.appendChild(sendBtn);
        inputFooter.appendChild(inputPill);
        root.appendChild(inputFooter);

        this.root = root;
        this.target.appendChild(root);

        this.orbController = new AquaOrbController(orbCanvas, orbFallback, welcomeStage);
        this.applyResponsiveBreakpoints(this.target.clientWidth);
    }

    private applyResponsiveBreakpoints(width: number): void {
        if (!this.root || width <= 0) {
            return;
        }
        this.root.classList.toggle("is-compact", width <= COMPACT_BREAKPOINT_PX);
        this.root.classList.toggle("is-ultra-compact", width <= ULTRA_COMPACT_BREAKPOINT_PX);
    }

    private adjustTextareaHeight(): void {
        if (!this.inputEl) {
            return;
        }
        this.inputEl.style.height = "32px";
        const scrollH = this.inputEl.scrollHeight;
        const maxH = 110;
        const nextHeight = Math.min(scrollH, maxH);
        this.inputEl.style.height = `${Math.max(32, nextHeight)}px`;
        this.inputEl.style.overflowY = scrollH > maxH ? "auto" : "hidden";
    }

    private showChatStage(): void {
        if (this.welcomeStageEl) {
            this.welcomeStageEl.classList.add("is-hidden");
        }
        if (this.messagesEl) {
            this.messagesEl.classList.remove("is-hidden");
        }
        this.orbController?.setWelcomeVisible(false);
    }

    private handleClearConversation(): void {
        if (this.activeAbortController) {
            this.cancelledByUser = true;
            this.activeAbortController.abort();
            this.activeAbortController = null;
        }

        if (this.messagesEl) {
            this.messagesEl.textContent = "";
            this.messagesEl.classList.add("is-hidden");
        }
        if (this.welcomeStageEl) {
            this.welcomeStageEl.classList.remove("is-hidden");
        }

        this.setLoadingState(false);
        this.orbController?.setWelcomeVisible(true);

        if (this.inputEl) {
            this.inputEl.value = "";
            this.adjustTextareaHeight();
            this.inputEl.focus();
        }
    }

    private setLoadingState(loading: boolean): void {
        this.isLoading = loading;
        const orbState: OrbStateKey = loading ? "thinking" : "ready";
        this.orbController?.setState(orbState);

        if (this.miniOrbEl) {
            this.miniOrbEl.classList.toggle("is-thinking", loading);
        }
        if (this.inputEl) {
            this.inputEl.disabled = loading;
        }
        if (this.sendBtn) {
            this.sendBtn.disabled = loading;
            this.sendBtn.classList.toggle("is-loading", loading);
        }
        for (const pill of this.starterButtons) {
            pill.disabled = loading;
        }
    }

    private scrollToBottom(): void {
        if (this.messagesEl && this.messagesEl.parentElement) {
            const scroller = this.messagesEl.parentElement;
            scroller.scrollTop = scroller.scrollHeight;
        }
    }

    private appendUserMessage(text: string): void {
        if (!this.messagesEl) {
            return;
        }
        const bubble = document.createElement("div");
        bubble.className = "fav-msg fav-msg-user";
        bubble.setAttribute("dir", "auto");
        bubble.textContent = text;
        this.messagesEl.appendChild(bubble);
        this.scrollToBottom();
    }

    private appendBotMessage(markdown: string, modelName?: string): void {
        if (!this.messagesEl) {
            return;
        }
        const bubble = document.createElement("div");
        bubble.className = "fav-msg fav-msg-bot";
        bubble.setAttribute("dir", "auto");
        renderMarkdownToElement(bubble, markdown);

        if (modelName && modelName.trim().length > 0) {
            const meta = document.createElement("div");
            meta.className = "fav-msg-meta";
            meta.textContent = modelName.trim();
            bubble.appendChild(meta);
        }

        this.messagesEl.appendChild(bubble);
        this.scrollToBottom();
    }

    private appendLoadingBubble(): HTMLDivElement | null {
        if (!this.messagesEl) {
            return null;
        }
        const bubble = document.createElement("div");
        bubble.className = "fav-msg fav-msg-bot fav-msg-loading";
        bubble.setAttribute("dir", "auto");

        const dots = document.createElement("span");
        dots.className = "fav-thinking-dots";
        dots.setAttribute("aria-hidden", "true");
        for (let i = 0; i < 3; i++) {
            dots.appendChild(document.createElement("span"));
        }

        const label = document.createElement("span");
        label.textContent = "Thinking...";

        bubble.appendChild(dots);
        bubble.appendChild(label);
        this.messagesEl.appendChild(bubble);
        this.scrollToBottom();
        return bubble;
    }

    private appendErrorMessage(message: string): void {
        if (!this.messagesEl) {
            return;
        }
        const bubble = document.createElement("div");
        bubble.className = "fav-msg fav-msg-error";
        bubble.setAttribute("dir", "auto");
        bubble.textContent = message;
        this.messagesEl.appendChild(bubble);
        this.scrollToBottom();
    }

    private async handleSendFromInput(): Promise<void> {
        if (!this.inputEl || this.isLoading) {
            return;
        }
        const trimmed = this.inputEl.value.trim();
        if (trimmed.length < MIN_QUESTION_LENGTH) {
            this.showChatStage();
            this.appendErrorMessage(`Please enter at least ${MIN_QUESTION_LENGTH} characters before sending.`);
            this.inputEl.focus();
            return;
        }

        this.inputEl.value = "";
        this.adjustTextareaHeight();
        await this.submitQuestion(trimmed);
    }

    private async submitQuestion(rawQuestion: string): Promise<void> {
        if (this.isLoading) {
            return;
        }

        const question = rawQuestion.trim();
        if (question.length < MIN_QUESTION_LENGTH) {
            this.showChatStage();
            this.appendErrorMessage(`Please enter at least ${MIN_QUESTION_LENGTH} characters before sending.`);
            return;
        }

        this.showChatStage();
        this.appendUserMessage(question);
        this.setLoadingState(true);
        const loadingBubble = this.appendLoadingBubble();

        const controller = new AbortController();
        this.activeAbortController = controller;
        this.cancelledByUser = false;
        let didTimeout = false;
        const timeoutId = setTimeout(() => {
            didTimeout = true;
            controller.abort();
        }, REQUEST_TIMEOUT_MS);

        try {
            const response = await fetch(API_URL, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    "X-API-Key": LOCAL_API_KEY
                },
                body: JSON.stringify({ question }),
                signal: controller.signal
            });

            if (this.cancelledByUser) {
                return;
            }

            if (loadingBubble && loadingBubble.parentNode) {
                loadingBubble.parentNode.removeChild(loadingBubble);
            }

            if (!response.ok) {
                let detail = "";
                try {
                    const errBody: unknown = await response.json();
                    detail = extractErrorDetail(errBody);
                } catch {
                    // Ignore non-JSON error bodies
                }
                this.appendErrorMessage(formatHttpErrorMessage(response.status, detail));
                return;
            }

            const data: AskResponse = (await response.json()) as AskResponse;
            if (typeof data.answer !== "string" || data.answer.trim().length === 0) {
                this.appendErrorMessage("Received an unexpected empty response from the backend.");
                return;
            }

            const modelName = typeof data.model === "string" ? data.model : undefined;
            this.appendBotMessage(data.answer, modelName);
        } catch (error: unknown) {
            if (loadingBubble && loadingBubble.parentNode) {
                loadingBubble.parentNode.removeChild(loadingBubble);
            }

            if (this.cancelledByUser) {
                return;
            }

            if (didTimeout || (error instanceof Error && error.name === "AbortError")) {
                this.appendErrorMessage(
                    `Request timed out after ${REQUEST_TIMEOUT_MS / 1000}s. The local backend took too long to respond—please try again.`
                );
            } else {
                this.appendErrorMessage(
                    "Network error: Could not connect to http://127.0.0.1:8000. Make sure uvicorn is running on 127.0.0.1:8000."
                );
            }
        } finally {
            clearTimeout(timeoutId);
            if (this.activeAbortController === controller) {
                this.activeAbortController = null;
            }
            if (!this.cancelledByUser) {
                this.setLoadingState(false);
                this.scrollToBottom();
                if (this.inputEl) {
                    this.inputEl.focus();
                }
            }
        }
    }

    public update(options: VisualUpdateOptions): void {
        this.events.renderingStarted(options);

        try {
            if (options.dataViews && options.dataViews[0]) {
                this.formattingSettings = this.formattingSettingsService.populateFormattingSettingsModel(
                    VisualFormattingSettingsModel,
                    options.dataViews[0]
                );
            }

            const appearance = this.formattingSettings.copilotAppearanceCard;
            if (this.headerEl) {
                this.headerEl.classList.toggle("is-hidden", !appearance.showHeader.value);
            }
            for (const pill of this.starterButtons) {
                pill.classList.toggle("is-hidden", !appearance.showStarterPrompts.value);
            }

            if (this.root) {
                this.root.style.width = "100%";
                this.root.style.height = "100%";
                if (options.viewport && options.viewport.width > 0) {
                    this.applyResponsiveBreakpoints(options.viewport.width);
                }
            }

            this.events.renderingFinished(options);
        } catch (error: unknown) {
            this.events.renderingFailed(options, String(error));
        }
    }

    public getFormattingModel(): powerbi.visuals.FormattingModel {
        return this.formattingSettingsService.buildFormattingModel(this.formattingSettings);
    }

    public destroy(): void {
        if (this.activeAbortController) {
            this.cancelledByUser = true;
            this.activeAbortController.abort();
            this.activeAbortController = null;
        }
        this.orbController?.destroy();
        this.orbController = null;
    }
}
