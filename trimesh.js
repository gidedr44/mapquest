export class Trimesh {

    constructor(positions, normals, indices) {
        this.positions = positions;
        this.normals = normals;
        this.indices = indices;
    }

    getPositions() {
        return this.positions;
    }

    getNormals() {
        return this.normals;
    }

    getIndices() {
        return this.indices.flat();
    }
}
