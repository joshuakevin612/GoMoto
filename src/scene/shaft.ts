// Shared by the Analytics theatre and the landing page's night track: one spotlight, one look.

// Shaft of light in the theatre haze: brightest near the lamp, soft at the rim, slowly drifting.
export const shaft = {
  vertexShader: /* glsl */ `
    varying vec3 vN; varying vec3 vV; varying float vY; varying vec3 vP;
    void main() {
      vec4 w = modelMatrix * vec4(position, 1.0);
      vP = w.xyz; vN = normalize(mat3(modelMatrix) * normal); vV = normalize(cameraPosition - w.xyz); vY = uv.y;
      gl_Position = projectionMatrix * viewMatrix * w;
    }`,
  fragmentShader: /* glsl */ `
    uniform float uPower; uniform float uTime; uniform vec3 uColor;
    varying vec3 vN; varying vec3 vV; varying float vY; varying vec3 vP;
    float h(vec3 p){ return fract(sin(dot(p, vec3(12.99, 78.23, 37.72))) * 43758.5453); }
    float n(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
      return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),
                 mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z); }
    void main() {
      float rim = pow(abs(dot(normalize(vN), normalize(vV))), 2.6);
      float haze = 0.62 + 0.55 * n(vP * 1.3 + vec3(0.0, -uTime * 0.06, uTime * 0.04)) * n(vP * 3.1 + uTime * 0.05);
      float a = rim * haze * (0.3 + 0.7 * vY) * smoothstep(0.0, 0.16, vY) * uPower;
      gl_FragColor = vec4(uColor * a, a);
      #include <colorspace_fragment>
    }`,
}
