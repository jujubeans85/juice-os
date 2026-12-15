import test from 'node:test';
import assert from 'node:assert/strict';
import { createCipheriv, createHash, pbkdf2Sync } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import '../docs/archive.js';

const { open, seal, fingerprint, isArchive } = globalThis.JuiceArchive;
const MiB = 1024 * 1024;
const password = '  fictional ☄️ tiny comet  ';
const records = [{ name: 'Orbital Diary', id: 'fictional-app' }, 'North', 'South', null, true, 17];
const collect = async (file, pass = password, progress) => {
  const result = [];
  for await (const obj of open(file, pass, progress)) result.push(obj);
  return result;
};
const blob = await seal(records, password);
const bytes = Buffer.from(await blob.arrayBuffer());
const edited = index => {
  const copy = Buffer.from(bytes);
  copy[index] ^= 1;
  return new Blob([copy]);
};

test('async JSON values round trip with fresh salt, private content and monotonic byte counts', async () => {
  async function* source() { yield* records; }
  const encrypted = [], decrypted = [];
  const other = await seal(source(), password, n => encrypted.push(n));
  assert.equal(await isArchive(other), true);
  assert.equal(await isArchive(new Blob(['{}'])), false);
  assert.equal(await isArchive(new Blob(['{"type":"juice-os-v1"}'])), false);
  assert.equal(bytes.includes('Orbital Diary'), false);
  assert.equal(bytes.includes(password), false);
  assert.notDeepEqual(bytes.subarray(8, 24), Buffer.from(await other.slice(8, 24).arrayBuffer()));
  assert.notEqual(await fingerprint(blob), await fingerprint(other));
  assert.deepEqual(await collect(other, password, n => decrypted.push(n)), records);
  assert.deepEqual(decrypted, encrypted);
  assert.equal(decrypted.at(-1), other.size);
  assert.ok(decrypted.every((n, i) => !i || n > decrypted[i - 1]));
  assert.deepEqual(await collect(await seal([], password)), []);
});

test('wrong password or altered first frame yields nothing, no trimming or fallback', async () => {
  for (const [file, pass] of [[blob, password.trim()], [edited(8), password],
    [edited(24), password], [edited(37), password]]) {
    await assert.rejects(open(file, pass).next(), /Wrong password or damaged backup/);
  }
  await assert.rejects(seal(records, ''), /password/);
  await assert.rejects(collect(blob, ''), /password/);
});

test('incomplete, appended, reordered, duplicated and late-corrupted sequences never complete', async () => {
  const frames = [];
  for (let i = 32; i < bytes.length;) {
    const end = i + 5 + bytes.readUInt32BE(i + 1) + 16;
    frames.push(bytes.subarray(i, end));
    i = end;
  }
  const [first, second, third, ...tail] = frames;
  const modified = (...sequence) => new Blob([bytes.subarray(0, 32), ...sequence]);
  for (const file of [
    blob.slice(0, -1), blob.slice(0, -21), blob.slice(0, 32),
    new Blob([blob, 'x']), modified(first, third, second, ...tail),
    modified(first, second, second, third, ...tail), modified(first, second, third, tail.at(-1)),
    edited(bytes.length - 22), edited(bytes.length - 1)
  ]) await assert.rejects(collect(file), /damaged backup/);
});

test('impossible sizes, kind, format and unsupported version rejected before key derivation', async () => {
  const fake = { size: 2048 * MiB + 1, slice: () => assert.fail('oversize file read') };
  await assert.rejects(collect(fake, ''), /limit/);
  await assert.rejects(fingerprint(fake), /limit/);
  await assert.rejects(collect(edited(7), ''), /version/);
  await assert.rejects(collect(edited(0), ''), /damaged backup/);
  for (const [kind, length] of [[2, 1], [0, 0], [0, 0xffffffff], [1, 1], [1, 0]]) {
    const copy = Buffer.from(bytes);
    copy[32] = kind;
    copy.writeUInt32BE(length, 33);
    await assert.rejects(collect(new Blob([copy]), ''), /damaged backup/);
  }
  await assert.rejects(seal(['é'.repeat(MiB)], password), /limit/);
});

test('receipt fingerprint matches independent binary 1 MiB chunk calculation without whole-file reads', async () => {
  const data = Buffer.alloc(2 * MiB + 31, 73);
  data[MiB] = 17;
  const progress = [];
  const guarded = {
    size: data.length,
    slice(start, end) {
      assert.ok(end - start <= MiB);
      return new Blob([data.subarray(start, end)]);
    }
  };
  const root = createHash('sha256');
  for (let i = 0; i < data.length; i += MiB) {
    root.update(createHash('sha256').update(data.subarray(i, i + MiB)).digest());
  }
  assert.equal(await fingerprint(guarded, n => progress.push(n)), root.digest('hex'));
  assert.deepEqual(progress, [MiB, MiB * 2, data.length]);
});

test('large multi-part Blob opens by frame, progress exceptions cancel all operations', async () => {
  const values = ['x'.repeat(2 * MiB - 2), 'y'.repeat(MiB), '🌒'];
  const big = await seal(values, password);
  const guard = {
    size: big.size,
    slice(start, end) {
      assert.ok(end - start <= 2 * MiB + 16);
      return big.slice(start, end);
    }
  };
  assert.deepEqual(await collect(guard), values);
  const cancel = () => { throw Error('Cancelled'); };
  await assert.rejects(fingerprint(blob, cancel), /Cancelled/);
  await assert.rejects(collect(blob, password, cancel), /Cancelled/);
  await assert.rejects(seal(records, password, cancel), /Cancelled/);
});

test('unavailable Web Crypto fails closed', async () => {
  const isolated = { TextEncoder };
  runInNewContext(readFileSync(new URL('../docs/archive.js', import.meta.url), 'utf8'), isolated);
  const a = isolated.JuiceArchive;
  await assert.rejects(a.seal(records, password), /Web Crypto/);
  await assert.rejects(a.open(blob, password).next(), /Web Crypto/);
  await assert.rejects(a.fingerprint(blob), /Web Crypto/);
});

test('independent Node crypto fixture verifies key, AAD, IV, JSON and strict UTF-8', async () => {
  // Fixed header only for this independent test vector. Never use it for real data.
  const header = Buffer.from('JOSARCH\x010123456789abcdef12345678');
  const key = pbkdf2Sync(password, header.subarray(8, 24), 600000, 32, 'sha256');
  const frame = (index, plain) => {
    const seq = Buffer.alloc(4);
    seq.writeUInt32BE(index);
    const prefix = Buffer.alloc(5);
    prefix[0] = plain.length ? 0 : 1;
    prefix.writeUInt32BE(plain.length, 1);
    const cipher = createCipheriv('aes-256-gcm', key, Buffer.concat([header.subarray(24), seq]));
    cipher.setAAD(Buffer.concat([header, seq, prefix]));
    return Buffer.concat([prefix, cipher.update(plain), cipher.final(), cipher.getAuthTag()]);
  };
  const fixture = plain => {
    header[31]++; // Distinct nonce prefixes for the three test archives.
    return new Blob([header, frame(0, plain), frame(1, Buffer.alloc(0))]);
  };
  assert.deepEqual(await collect(fixture(Buffer.from('{"moon":true}'))), [{ moon: true }]);
  await assert.rejects(collect(fixture(Buffer.from('{'))), /damaged backup/);
  await assert.rejects(collect(fixture(Buffer.from([34, 255, 34]))), /damaged backup/);
});
