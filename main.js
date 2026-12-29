import {createProgram, setUniforms, createMesh} from './gl.js';
import {Matrix4} from './matrix.js';
import {Vector3} from './vector.js';
import {Terrain} from './terrain.js';
import {TerrainCamera} from './TerrainCamera.js';

const MAPS = {
  'Hills': 'heightmaps/hills.png',
  'Crater': 'heightmaps/crater.png',
  'Bumps': 'heightmaps/bumps.png',
  'Peaks': 'heightmaps/peaks.jpg',
};
const EYE_LEVEL = 15;
const WALK_SPEED = 40;
const RUN_SPEED = 120;
const TURN_SPEED = 1.5;
const MOUSE_SPEED = 0.002;
const SKY = [0.6, 0.78, 0.93];

const vertexSource = `
uniform mat4 clipFromEye;
uniform mat4 eyeFromWorld;
in vec3 position;
in vec3 normal;
in vec3 color;
out vec3 mixNormal;
out vec3 mixColor;
out float eyeDistance;

void main() {
  vec4 eyePosition = eyeFromWorld * vec4(position, 1.0);
  gl_Position = clipFromEye * eyePosition;
  // The normal stays in world space, so the sun doesn't turn with the camera.
  mixNormal = normal;
  mixColor = color;
  eyeDistance = length(eyePosition.xyz);
}
`;

const fragmentSource = `
uniform vec3 sky;
const float ambientFactor = 0.4;
const vec3 lightDirection = normalize(vec3(1.0, 1.0, 1.0));
in vec3 mixNormal;
in vec3 mixColor;
in float eyeDistance;
out vec4 fragmentColor;

void main() {
  float litness = max(0.0, dot(normalize(mixNormal), lightDirection));
  vec3 lit = mixColor * (litness * (1.0 - ambientFactor) + ambientFactor);
  float haze = smoothstep(150.0, 600.0, eyeDistance);
  fragmentColor = vec4(mix(lit, sky, haze), 1.0);
}
`;

const canvas = document.getElementById('canvas');
const picker = document.getElementById('maps');
const statusLine = document.getElementById('status');

const heldKeys = new Set();
let gl;
let program;
let ground;
let clipFromEye;
let camera;
let lastFrame = 0;
let loadCount = 0;

function render() {
  gl.viewport(0, 0, canvas.width, canvas.height);
  gl.clearColor(...SKY, 1);
  gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  if (!camera) {
    return;
  }

  gl.useProgram(program);
  setUniforms(gl, program, {clipFromEye, eyeFromWorld: camera.eyeFromWorld, sky: SKY});
  ground.draw();
}

// Turns a pair of opposite controls into -1, 0 or 1.
function axis(positiveKeys, negativeKeys) {
  const isHeld = key => heldKeys.has(key);
  return Number(positiveKeys.some(isHeld)) - Number(negativeKeys.some(isHeld));
}

function animate(now) {
  // Cap the step, so that coming back to the tab doesn't cause a jump.
  const seconds = Math.min((now - lastFrame) / 1000, 0.1);
  lastFrame = now;

  if (camera) {
    const ahead = axis(['KeyW', 'ArrowUp'], ['KeyS', 'ArrowDown']);
    const aside = axis(['KeyD', 'ArrowRight'], ['KeyA', 'ArrowLeft']);
    const turn = axis(['KeyQ'], ['KeyE']);
    // Keep diagonal steps the same length as straight ones.
    const length = Math.hypot(ahead, aside) || 1;
    const isRunning = heldKeys.has('ShiftLeft') || heldKeys.has('ShiftRight');
    const step = (isRunning ? RUN_SPEED : WALK_SPEED) * seconds / length;

    if (ahead) camera.advance(ahead * step);
    if (aside) camera.strafe(aside * step);
    if (turn) camera.yaw(turn * TURN_SPEED * seconds);
  }

  render();
  requestAnimationFrame(animate);
}

function onResizeWindow() {
  canvas.width = Math.round(canvas.clientWidth * devicePixelRatio);
  canvas.height = Math.round(canvas.clientHeight * devicePixelRatio);
  clipFromEye = Matrix4.fovPerspective(45, canvas.width / canvas.height, 0.5, 1000);
}

// Grass low down, rock on steep slopes, and snow on top.
function pickColor(position, normal, highest) {
  if (normal.y < 0.6) {
    return [0.45, 0.42, 0.38];
  }
  return position.y > highest * 0.8 ? [0.93, 0.95, 0.97] : [0.3373, 0.4902, 0.2745];
}

function show(heightmap) {
  const terrain = new Terrain(imageToGrayscale(heightmap), heightmap.width, heightmap.height);
  const mesh = terrain.toTrimesh();
  const positions = mesh.getPositions();
  const normals = mesh.getNormals();
  const highest = positions.reduce((max, position) => Math.max(max, position.y), 0);
  const colors = positions.flatMap((position, i) => pickColor(position, normals[i], highest));
  const flatten = vectors => vectors.flatMap(v => [v.x, v.y, v.z]);

  ground?.destroy();
  ground = createMesh(gl, program, {
    position: flatten(positions),
    normal: flatten(normals),
    color: colors,
  }, mesh.getIndices());

  // Start somewhere in the middle half, looking level in a random direction.
  const from = new Vector3(
    terrain.width * (0.25 + Math.random() * 0.5),
    0,
    terrain.depth * (0.25 + Math.random() * 0.5),
  );
  const angle = Math.random() * 2 * Math.PI;
  const to = from.add(new Vector3(Math.cos(angle), 0, Math.sin(angle)));
  camera = new TerrainCamera(from, to, new Vector3(0, 1, 0), terrain, EYE_LEVEL);
}

// Loads are async, so ignore one that finishes after a newer one has started.
async function load(name) {
  const id = ++loadCount;
  statusLine.textContent = `Loading ${name}…`;
  try {
    const heightmap = await readImage(MAPS[name]);
    if (id === loadCount) {
      show(heightmap);
      statusLine.textContent = '';
    }
  } catch (error) {
    if (id === loadCount) {
      statusLine.textContent = `Couldn't load ${name}. ${error.message}`;
    }
  }
}

async function readImage(url) {
  const image = new Image();
  image.src = url;
  await image.decode();
  return image;
}

function imageToGrayscale(image) {
  const canvas = document.createElement('canvas');
  canvas.width = image.width;
  canvas.height = image.height;

  const context = canvas.getContext('2d');
  context.drawImage(image, 0, 0, image.width, image.height);
  const pixels = context.getImageData(0, 0, image.width, image.height);

  const grays = new Array(image.width * image.height);
  for (let i = 0; i < image.width * image.height; ++i) {
    grays[i] = pixels.data[i * 4];
  }

  return grays;
}

function initialize() {
  gl = canvas.getContext('webgl2');
  if (!gl) {
    statusLine.textContent = 'This browser does not support WebGL 2.';
    return;
  }
  gl.enable(gl.CULL_FACE);
  gl.enable(gl.DEPTH_TEST);
  program = createProgram(gl, vertexSource, fragmentSource);

  window.addEventListener('resize', onResizeWindow);
  onResizeWindow();

  // Physical key codes, so that Shift or Caps Lock doesn't change the letter.
  window.addEventListener('keydown', event => {
    if (event.target === picker || event.metaKey || event.ctrlKey || event.altKey) {
      return;
    }
    if (event.code.startsWith('Arrow')) {
      event.preventDefault();
    }
    heldKeys.add(event.code);
  });
  window.addEventListener('keyup', event => {
    // macOS sends no keyup for letters held together with Command.
    if (event.key === 'Meta') {
      heldKeys.clear();
    }
    heldKeys.delete(event.code);
  });
  window.addEventListener('blur', () => heldKeys.clear());

  canvas.addEventListener('click', () => {
    picker.blur();
    // The browser refuses if you click again right after pressing Esc.
    canvas.requestPointerLock()?.catch(() => {});
  });
  window.addEventListener('mousemove', event => {
    if (document.pointerLockElement && camera) {
      camera.yaw(-event.movementX * MOUSE_SPEED);
      camera.pitch(-event.movementY * MOUSE_SPEED);
    }
  });

  for (const name of Object.keys(MAPS)) {
    picker.add(new Option(name));
  }
  picker.addEventListener('change', () => {
    picker.blur();
    load(picker.value);
  });

  load(picker.value);
  requestAnimationFrame(animate);
}

window.addEventListener('load', initialize);
