// Puts texture files on a material. Colour pictures read as sRGB, data pictures (normal, roughness,
// metalness, occlusion) as raw numbers. A path may end in a channel list, for sets that keep several
// maps in one picture: "rock_nrm_rgh.png#roughness=a" reads the roughness from the alpha, and
// "#occlusion=r,roughness=g,metallic=b" reads all three from one picture.

import * as THREE from "three/webgpu";
import * as TSL from "three/tsl";

/** Splits `"rock.png#roughness=a"` into the picture and its channels. A `#` part without `=` stays in the path. */
export function splitPacked(path) {
    const at = path.lastIndexOf("#");
    if (at < 0 || !path.slice(at + 1).includes("="))
        return { picture: path, packing: null };
    const packing = {};
    for (const part of path.slice(at + 1).split(",")) {
        const [name, channel] = part.split("=").map((p) => p.trim());
        const key = name === "ao" ? "occlusion" : name;
        if (key !== "occlusion" && key !== "roughness" && key !== "metallic")
            throw new Error(`${path}: "${name}" isn't a packed map; the maps are occlusion, roughness and metallic`);
        if (!["r", "g", "b", "a"].includes(channel))
            throw new Error(`${path}: "${channel}" isn't a channel; the channels are r, g, b and a`);
        packing[key] = channel;
    }
    return { picture: path.slice(0, at), packing };
}

/** Loads each picture once and frees them all together. */
export class Textures {
    url;
    loader = new THREE.TextureLoader();
    loaded = new Map();

    constructor(url) {
        this.url = url;
    }

    load(picture, colour) {
        const key = `${colour}:${picture}`;
        let texture = this.loaded.get(key);
        if (!texture) {
            texture = this.loader.load(this.url(picture));
            texture.colorSpace = colour ? THREE.SRGBColorSpace : THREE.NoColorSpace;
            texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
            texture.anisotropy = 8;
            this.loaded.set(key, texture);
        }
        return texture;
    }

    /** Puts the maps on a material. */
    set(material, maps) {
        if (maps.map)
            material.map = this.load(maps.map, true);
        if (maps.normalMap)
            material.normalMap = this.load(maps.normalMap, false);
        if (!maps.roughnessMap)
            return;
        const { picture, packing } = splitPacked(maps.roughnessMap);
        const texture = this.load(picture, false);
        if (!packing) {
            material.roughnessMap = texture;
            return;
        }
        const sample = TSL.texture(texture);
        if (packing.roughness)
            material.roughnessNode = sample[packing.roughness].mul(TSL.materialRoughness);
        if (packing.metallic)
            material.metalnessNode = sample[packing.metallic].mul(TSL.materialMetalness);
        if (packing.occlusion)
            material.aoNode = sample[packing.occlusion];
    }

    dispose() {
        for (const texture of this.loaded.values())
            texture.dispose();
        this.loaded.clear();
    }
}
