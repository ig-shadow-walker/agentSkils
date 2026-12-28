import * as THREE from "three/webgpu";
type Channel = "r" | "g" | "b" | "a";
type Packing = {
    occlusion?: Channel;
    roughness?: Channel;
    metallic?: Channel;
};
/** Splits `"rock.png#roughness=a"` into the picture and its channels. A `#` part without `=` stays in the path. */
export declare function splitPacked(path: string): {
    picture: string;
    packing: Packing | null;
};
export interface MaterialMaps {
    map?: string;
    /** A normal map's RGB (OpenGL convention, +Y up, as glTF uses). */
    normalMap?: string;
    /** Roughness in green, or where the path's channel list says. */
    roughnessMap?: string;
}
/** Loads each picture once and frees them all together. */
export declare class Textures {
    private readonly url;
    private readonly loader;
    private readonly loaded;
    constructor(url: (path: string) => string);
    private load;
    /** Puts the maps on a material. */
    set(material: THREE.MeshStandardNodeMaterial, maps: MaterialMaps): void;
    dispose(): void;
}
export {};
