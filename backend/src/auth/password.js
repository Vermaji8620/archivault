import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const scryptAsync = promisify(scrypt);
const KEY_LENGTH = 64;
const COST = 16_384;
const BLOCK_SIZE = 8;
const PARALLELIZATION = 1;
const MAX_MEMORY = 64 * 1024 * 1024;

export async function hashPassword(password) {
  const salt = randomBytes(16);
  const derivedKey = await scryptAsync(password, salt, KEY_LENGTH, {
    N: COST,
    r: BLOCK_SIZE,
    p: PARALLELIZATION,
    maxmem: MAX_MEMORY,
  });
  return [
    'scrypt', COST, BLOCK_SIZE, PARALLELIZATION,
    salt.toString('base64url'), Buffer.from(derivedKey).toString('base64url'),
  ].join('$');
}

export async function verifyPassword(password, encodedHash) {
  if (typeof password !== 'string' || typeof encodedHash !== 'string') return false;
  const [algorithm, costValue, blockValue, parallelValue, saltValue, keyValue, extra] = encodedHash.split('$');
  if (algorithm !== 'scrypt' || extra !== undefined) return false;

  const cost = Number(costValue);
  const blockSize = Number(blockValue);
  const parallelization = Number(parallelValue);
  const salt = Buffer.from(saltValue || '', 'base64url');
  const expected = Buffer.from(keyValue || '', 'base64url');
  if (!Number.isInteger(cost) || cost < 4_096 || cost > 32_768 || (cost & (cost - 1)) !== 0) return false;
  if (!Number.isInteger(blockSize) || blockSize < 1 || blockSize > 16) return false;
  if (!Number.isInteger(parallelization) || parallelization < 1 || parallelization > 4) return false;
  if (128 * cost * blockSize > MAX_MEMORY - 1024 * 1024) return false;
  if (salt.length < 16 || expected.length !== KEY_LENGTH) return false;

  const actual = await scryptAsync(password, salt, expected.length, {
    N: cost,
    r: blockSize,
    p: parallelization,
    maxmem: MAX_MEMORY,
  });
  return timingSafeEqual(Buffer.from(actual), expected);
}
