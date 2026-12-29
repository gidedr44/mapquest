// Small helpers around the WebGL 2 calls that every drawing needs.

const HEADER = '#version 300 es\nprecision highp float;\n';

/** Compiles and links a shader pair. Throws an Error with the compiler's log. */
export function createProgram(gl, vertexSource, fragmentSource) {
  const program = gl.createProgram();
  const stages = [[gl.VERTEX_SHADER, vertexSource], [gl.FRAGMENT_SHADER, fragmentSource]];
  const shaders = stages.map(([type, source]) => {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, HEADER + source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    // Only marks it: WebGL keeps the shader until the program is deleted.
    gl.deleteShader(shader);
    return shader;
  });
  gl.linkProgram(program);

  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    const logs = [...shaders.map(shader => gl.getShaderInfoLog(shader)), gl.getProgramInfoLog(program)];
    gl.deleteProgram(program);
    throw new Error(logs.map(log => (log ?? '').replaceAll('\0', '').trim()).find(Boolean) ?? 'The shader failed to link.');
  }
  return program;
}

/**
 * Sets uniforms of the program in use from an object of names and values: a
 * number, an array of 2 to 4 numbers, or a Matrix4. WebGL ignores names that
 * the shader doesn't use.
 */
export function setUniforms(gl, program, values) {
  for (const [name, value] of Object.entries(values)) {
    const location = gl.getUniformLocation(program, name);
    if (typeof value === 'number') {
      gl.uniform1f(location, value);
    } else if (Array.isArray(value)) {
      gl[`uniform${value.length}fv`](location, value);
    } else {
      gl.uniformMatrix4fv(location, false, value.toBuffer());
    }
  }
}

/**
 * Uploads triangles to the graphics card. `attributes` maps each shader input
 * to a flat array with three numbers per vertex. Without `indices`, every
 * three vertices make a triangle.
 */
export function createMesh(gl, program, attributes, indices = null) {
  const vertexArray = gl.createVertexArray();
  const buffers = [];
  const upload = (target, data) => {
    const buffer = gl.createBuffer();
    buffers.push(buffer);
    gl.bindBuffer(target, buffer);
    gl.bufferData(target, data, gl.STATIC_DRAW);
  };

  gl.bindVertexArray(vertexArray);
  for (const [name, numbers] of Object.entries(attributes)) {
    const location = gl.getAttribLocation(program, name);
    if (location >= 0) {
      upload(gl.ARRAY_BUFFER, new Float32Array(numbers));
      gl.enableVertexAttribArray(location);
      gl.vertexAttribPointer(location, 3, gl.FLOAT, false, 0, 0);
    }
  }
  if (indices) {
    upload(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(indices));
  }
  gl.bindVertexArray(null);

  const count = indices ? indices.length : Object.values(attributes)[0].length / 3;
  return {
    draw() {
      gl.bindVertexArray(vertexArray);
      if (indices) {
        gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_INT, 0);
      } else {
        gl.drawArrays(gl.TRIANGLES, 0, count);
      }
      gl.bindVertexArray(null);
    },
    destroy() {
      gl.deleteVertexArray(vertexArray);
      buffers.forEach(buffer => gl.deleteBuffer(buffer));
    },
  };
}
