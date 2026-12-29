import { Camera } from "./camera.js";
import { Vector3 } from "./vector.js";

const MAX_PITCH = 85 * Math.PI / 180;

export class TerrainCamera extends Camera {
    constructor(from, to, worldUp, terrain, eyeLevel) {
        super(from, to, worldUp);
        this.terrain = terrain;
        this.eyeLevel = eyeLevel;
        this.buoy();
        this.reorient();
    }

    buoy() {
        this.from.y = this.terrain.blerp(this.from.x, this.from.z) + this.eyeLevel;
    }

    /** Moves along the ground, stopping at the edges of the terrain. */
    walk(direction, distance) {
        const clamp = (value, max) => Math.min(Math.max(value, 0), max);
        this.from.x = clamp(this.from.x + direction.x * distance, this.terrain.width - 1);
        this.from.z = clamp(this.from.z + direction.z * distance, this.terrain.depth - 1);
        this.buoy();
        this.reorient();
    }

    advance(distance) {
        // Leave out the tilt, so that looking up or down doesn't slow you down.
        this.walk(new Vector3(this.forward.x, 0, this.forward.z).normalize(), distance);
    }

    strafe(distance) {
        this.walk(this.right, distance);
    }

    pitch(radians) {
        // Looking straight up or down would leave no way to tell which way is right.
        const current = Math.asin(Math.min(1, Math.max(-1, this.forward.y)));
        const target = Math.min(MAX_PITCH, Math.max(-MAX_PITCH, current + radians));
        super.pitch(target - current);
    }
}
