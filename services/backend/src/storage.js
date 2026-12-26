// Product images. IMAGE_STORAGE picks where they live:
//   local: files in IMAGE_DIR (a Docker volume)
//   s3:    objects in an S3 bucket (AWS S3, or any S3-compatible store)
const fs = require('node:fs/promises');
const path = require('node:path');
const { randomUUID } = require('node:crypto');

const EXTENSIONS = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
const TYPES = Object.fromEntries(Object.entries(EXTENSIONS).map(([type, ext]) => [ext, type]));
const KEY = /^[a-f0-9]{32}\.(jpg|png|webp)$/;

const newKey = (contentType) => `${randomUUID().replaceAll('-', '')}.${EXTENSIONS[contentType]}`;
/** Only keys this service made are accepted, so a request can never reach other files. */
const isValidKey = (key) => KEY.test(key);
const contentTypeFor = (key) => TYPES[key.split('.').pop()];

function localStorage(root) {
  const file = (key) => path.join(root, key);
  return {
    name: 'local',
    put: (key, data) => fs.writeFile(file(key), data),
    async get(key) {
      try {
        return await fs.readFile(file(key));
      } catch (e) {
        if (e.code === 'ENOENT') return null;
        throw e;
      }
    },
    delete: (key) => fs.rm(file(key), { force: true }),
    async check() {
      await fs.mkdir(root, { recursive: true });
      await fs.access(root, fs.constants.W_OK);
    },
  };
}

function s3Storage({ bucket, region, endpoint, prefix = 'products/' }) {
  // Loaded only when S3 is used. With no keys set, the SDK uses the standard AWS credential chain.
  const { S3Client, PutObjectCommand, GetObjectCommand, DeleteObjectCommand, HeadBucketCommand } = require('@aws-sdk/client-s3');
  const client = new S3Client({ region, ...(endpoint && { endpoint, forcePathStyle: true }) });
  const at = (key) => ({ Bucket: bucket, Key: prefix + key });
  return {
    name: 's3',
    put: (key, data) => client.send(new PutObjectCommand({ ...at(key), Body: data, ContentType: contentTypeFor(key) })),
    async get(key) {
      try {
        const object = await client.send(new GetObjectCommand(at(key)));
        return Buffer.from(await object.Body.transformToByteArray());
      } catch (e) {
        if (e.name === 'NoSuchKey') return null;
        throw e;
      }
    },
    delete: (key) => client.send(new DeleteObjectCommand(at(key))),
    check: () => client.send(new HeadBucketCommand({ Bucket: bucket })),
  };
}

function storageFromEnv(env = process.env) {
  const kind = (env.IMAGE_STORAGE || 'local').toLowerCase();
  if (kind === 'local') return localStorage(env.IMAGE_DIR || '/data/images');
  if (kind !== 's3') throw new Error("IMAGE_STORAGE must be 'local' or 's3'");
  if (!env.S3_BUCKET) throw new Error('IMAGE_STORAGE=s3 needs S3_BUCKET');
  return s3Storage({ bucket: env.S3_BUCKET, region: env.AWS_REGION || 'us-east-1', endpoint: env.S3_ENDPOINT || undefined });
}

module.exports = { localStorage, storageFromEnv, newKey, isValidKey, contentTypeFor, IMAGE_TYPES: Object.keys(EXTENSIONS) };
