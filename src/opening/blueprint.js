import { Color, MeshNormalMaterial, Uniform } from "three";
import { BlendFunction, Effect, EffectAttribute } from "postprocessing";

/* A drawing of the models as the CAD program shows them. The scene is first
   drawn with every surface coloured by the way it faces; a line goes wherever
   that changes suddenly, or where something stands in front of something else. */
export const facing = new MeshNormalMaterial({ fog: false });

export class BlueprintEffect extends Effect {
  constructor() {
    super("BlueprintEffect", /* glsl */ `
      uniform vec3 ink, paper;
      float away(vec2 uv) { return -getViewZ(readDepth(uv)); }
      void mainImage(const in vec4 inputColor, const in vec2 uv, const in float depth, out vec4 outputColor) {
        vec2 px = texelSize * 1.1, dx = vec2(px.x, 0.), dy = vec2(0., px.y);
        float turn = distance(texture2D(inputBuffer, uv + dx).rgb, texture2D(inputBuffer, uv - dx).rgb) + distance(texture2D(inputBuffer, uv + dy).rgb, texture2D(inputBuffer, uv - dy).rgb);
        float z = away(uv), step_ = abs(away(uv + dx) + away(uv - dx) - 2. * z) + abs(away(uv + dy) + away(uv - dy) - 2. * z);
        float line = max(smoothstep(.12, .55, turn), smoothstep(.012, .05, step_ / z));
        vec2 grid = abs(fract(gl_FragCoord.xy / 48.) - .5);
        float ruled = step(.489, max(grid.x, grid.y)) * .05;
        float fade = depth > .9999 ? 0. : exp(-z * .018);
        vec3 fill = depth > .9999 ? paper : paper * (.9 + 1.5 * inputColor.g);
        outputColor = vec4(fill + ink * (line * 1.7 * fade + ruled), 1.);
      }
    `, {
      blendFunction: BlendFunction.NORMAL,
      attributes: EffectAttribute.DEPTH | EffectAttribute.CONVOLUTION,
      uniforms: new Map([["ink", new Uniform(new Color("#58b8ff"))], ["paper", new Uniform(new Color("#0a2f5c"))]]),
    });
  }
}
