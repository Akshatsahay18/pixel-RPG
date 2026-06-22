import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const TILE_SIZE = 32;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '..');
const sourceDir = path.join(projectRoot, 'assets');
const outputDir = path.join(projectRoot, 'public', 'assets');

const atlases = [
  {
    image: 'monster_pack.png',
    output: 'monster_pack.json',
    prefix: 'monster',
  },
  {
    image: 'rpg_tileset.png',
    output: 'rpg_tileset.json',
    prefix: 'tile',
  },
  {
    image: 'character_pack.png',
    output: 'character_pack.json',
    prefix: 'char',
  },
];

const pngSignature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

async function main() {
  await mkdir(outputDir, { recursive: true });

  for (const atlas of atlases) {
    const imagePath = path.join(sourceDir, atlas.image);
    const { width, height } = await readPngSize(imagePath);

    assertGridSize(atlas.image, width, height);

    const json = createTexturePackerAtlas({
      image: atlas.image,
      prefix: atlas.prefix,
      width,
      height,
    });

    const outputPath = path.join(outputDir, atlas.output);

    await writeFile(outputPath, `${JSON.stringify(json, null, 2)}\n`, 'utf8');
    console.log(`Generated ${path.relative(projectRoot, outputPath)} (${width}x${height})`);
  }
}

async function readPngSize(filePath) {
  let buffer;

  try {
    buffer = await readFile(filePath);
  } catch (error) {
    if (error.code === 'ENOENT') {
      throw new Error(`Missing PNG: ${path.relative(projectRoot, filePath)}`);
    }

    throw error;
  }

  if (buffer.length < 24 || !buffer.subarray(0, 8).equals(pngSignature)) {
    throw new Error(`Not a valid PNG: ${path.relative(projectRoot, filePath)}`);
  }

  return {
    width: buffer.readUInt32BE(16),
    height: buffer.readUInt32BE(20),
  };
}

function assertGridSize(image, width, height) {
  if (width % TILE_SIZE !== 0 || height % TILE_SIZE !== 0) {
    throw new Error(
      `${image} is ${width}x${height}; both dimensions must be divisible by ${TILE_SIZE}.`,
    );
  }
}

function createTexturePackerAtlas({ image, prefix, width, height }) {
  const columns = width / TILE_SIZE;
  const rows = height / TILE_SIZE;
  const frames = {};

  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < columns; col += 1) {
      const name = `${prefix}_${row}_${col}`;
      const x = col * TILE_SIZE;
      const y = row * TILE_SIZE;

      frames[name] = {
        frame: { x, y, w: TILE_SIZE, h: TILE_SIZE },
        rotated: false,
        trimmed: false,
        spriteSourceSize: { x: 0, y: 0, w: TILE_SIZE, h: TILE_SIZE },
        sourceSize: { w: TILE_SIZE, h: TILE_SIZE },
      };
    }
  }

  return {
    frames,
    meta: {
      app: 'scripts/gen-atlas.mjs',
      version: '1.0',
      image,
      format: 'RGBA8888',
      size: { w: width, h: height },
      scale: '1',
    },
  };
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
