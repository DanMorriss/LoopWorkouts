import {
    Color,
    DirectionalLight,
    HemisphereLight,
    MeshStandardMaterial,
    Scene,
    ShaderChunk,
    Vector3,
} from 'three';

/**
 * The studio the 3D demo figure (EXR-13) is lit in, as a product photo is: a soft key light from
 * above and to one side, a cool fill, light round its edges from behind, and softboxes for its
 * kit's metal to reflect. It all goes round with the camera, so turning the figure is turning
 * it on a stand under the same lights, never leaving its front in the dark.
 */

/**
 * What shines on the figure from all round, as three.js would read it from an environment map: a
 * dim room with a bright panel overhead and a tall strip either side, one white and one the
 * app's cyan. Worked out here rather than drawn to a map first, as making the map took longer
 * than drawing the figure where there's no GPU. `way` is turned to go round with the camera.
 * The rougher the surface, the softer and dimmer each panel.
 */
const STUDIO = `
    uniform float studioTurn;
    uniform float studioStrength;
    float studioPanel(float facing, float size, float roughness) {
        float blur = 0.04 + roughness * 0.75;
        return smoothstep(size - blur, size + blur, facing) * size / (size + blur * 0.5);
    }
    vec3 studioLight(vec3 way, float roughness) {
        float c = cos(studioTurn);
        float s = sin(studioTurn);
        vec3 at = vec3(c * way.x + s * way.z, way.y, c * way.z - s * way.x);
        vec3 light = mix(vec3(0.004, 0.007, 0.014), vec3(0.105, 0.112, 0.125), smoothstep(-0.9, 0.1, at.y));
        // A strip is tall, so it's how far round it is that counts
        vec2 round = normalize(at.xz + 1e-4);
        float level = 1.0 - smoothstep(0.55, 0.95, abs(at.y - 0.15));
        light += vec3(4.0) * studioPanel(at.y, 0.9, roughness);
        light += vec3(3.0) * level * studioPanel(dot(round, vec2(-0.95, 0.31)), 0.95, roughness);
        light += vec3(1.0, 2.0, 2.4) * level * studioPanel(dot(round, vec2(0.95, -0.31)), 0.95, roughness);
        return light * studioStrength;
    }`;

/** The edge light, and the studio's turn and strength, shared by every material under them. */
export interface EdgeLight {
    readonly color: { value: Color };
    readonly strength: { value: number };
    readonly studioTurn: { value: number };
    readonly studioStrength: { value: number };
}

/**
 * A surface that catches light round its edges, as skin and satin do, so the figure stands out
 * from the page without an outline drawn round it.
 */
export function satin(edge: EdgeLight, roughness: number, metalness = 0) {
    const material = new MeshStandardMaterial({ roughness, metalness });
    material.onBeforeCompile = (shader) => {
        shader.uniforms['edgeColor'] = edge.color;
        shader.uniforms['edgeStrength'] = edge.strength;
        shader.uniforms['studioTurn'] = edge.studioTurn;
        shader.uniforms['studioStrength'] = edge.studioStrength;
        // How far the muscles stand out here, from each part's own shape (figure-body.ts)
        shader.vertexShader = shader.vertexShader
            .replace(
                '#include <common>',
                `#include <common>
                attribute float relief;
                attribute vec3 other;
                varying float vRelief;
                varying vec3 vOther;`
            )
            .replace(
                '#include <begin_vertex>',
                `#include <begin_vertex>
                vRelief = relief;
                vOther = other;`
            );
        shader.fragmentShader = shader.fragmentShader
            .replace(
                '#include <normal_fragment_maps>',
                ShaderChunk.normal_fragment_maps.replace(
                    'mapN.xy *= normalScale;',
                    'mapN.xy *= normalScale * vRelief;'
                )
            )
            .replace(
                '#include <common>',
                `#include <common>
                uniform vec3 edgeColor;
                uniform float edgeStrength;
                varying float vRelief;
                varying vec3 vOther;
                ${STUDIO}`
            )
            .replace(
                '#include <lights_fragment_maps>',
                `#include <lights_fragment_maps>
                vec3 mirrored = reflect(-geometryViewDir, geometryNormal);
                iblIrradiance += PI * studioLight(inverseTransformDirection(geometryNormal, viewMatrix), 1.0);
                radiance += studioLight(
                    inverseTransformDirection(mirrored, viewMatrix), material.roughness
                );`
            )
            // Down the sides, where the front drawing meets the back, each fades into the other
            .replace(
                '#include <map_fragment>',
                `#ifdef USE_MAP
                    diffuseColor.rgb *= mix(
                        texture2D(map, vOther.xy).rgb,
                        texture2D(map, vMapUv).rgb,
                        vOther.z
                    );
                #endif`
            )
            // Lit a little from within by its own colour, so a worked muscle glows
            .replace(
                '#include <emissivemap_fragment>',
                'totalEmissiveRadiance *= diffuseColor.rgb;'
            )
            .replace(
                '#include <opaque_fragment>',
                `float edge = pow(1.0 - saturate(dot(normalize(vViewPosition), normal)), 3.0);
                outgoingLight = mix(outgoingLight, edgeColor, edge * edgeStrength);
                #include <opaque_fragment>`
            );
    };
    material.customProgramCacheKey = () => 'satin';
    return material;
}

/** The lights, to put in a scene and move round with its camera. */
export class StudioLights {
    readonly key = new DirectionalLight(0xf1f9ff, 2.6);
    private readonly rim = new DirectionalLight(0xa5ecff, 2.2);
    private readonly fill = new HemisphereLight(0xdcecff, 0x1b2940, 0.9);

    constructor(
        scene: Scene,
        private readonly target: Vector3,
        reach: number
    ) {
        const { key, rim, fill } = this;
        key.target.position.copy(target);
        rim.target.position.copy(target);
        key.castShadow = true;
        key.shadow.mapSize.set(1024, 1024);
        Object.assign(key.shadow.camera, {
            left: -reach,
            right: reach,
            top: reach,
            bottom: -reach,
            far: 900,
        });
        key.shadow.bias = -0.0006;
        key.shadow.normalBias = 1.2;
        key.shadow.radius = 5;
        scene.add(key, key.target, rim, rim.target, fill);
    }

    /** Set for a dark page or a light one. */
    setTheme(dark: boolean) {
        this.key.intensity = dark ? 2.5 : 1.75;
        this.rim.intensity = dark ? 2.6 : 0.5;
        this.fill.intensity = dark ? 0.8 : 0.75;
    }

    /** Puts them round the target for a camera `round` radians round it. */
    follow(round: number) {
        const at = (turn: number, up: number, away: number) =>
            new Vector3(Math.cos(round + turn) * away, up, Math.sin(round + turn) * away).add(
                this.target
            );
        this.key.position.copy(at(0.75, 330, 230));
        this.rim.position.copy(at(-2.5, 190, 300));
    }
}
