/* JUICE OS encrypted archive, format 1. All integers are unsigned big-endian.
 * 32-byte header = ASCII "JOSARCH" | version byte 1 | random salt[16] | random nonce prefix[8].
 * Key = PBKDF2(UTF8(password), salt, 600000, SHA-256) -> AES-256-GCM.
 * Frame = kind[1] | plaintext length[4] | ciphertext[length] | authentication tag[16].
 * IV = nonce prefix | zero-based frame index[4]. AAD = header | index[4] | kind | length.
 * Each data frame (kind 0) holds one UTF-8 JSON value. A mandatory final frame
 * (kind 1, length 0) authenticates the end position. No trailing bytes are valid.
 * Consumers must exhaust open() before treating a sequence as a complete backup.
 */
(() => {
  'use strict';
  const MiB = 1024 * 1024;
  const maxBytes = 2048 * MiB, maxRecord = 2 * MiB, maxRecords = 65536;
  const magic = new TextEncoder().encode('JOSARCH');
  const headerSize = 32, prefixSize = 5, tagSize = 16;
  const invalid = () => Error('Incomplete or damaged backup. Choose another copy.');
  const tooBig = () => Error('Backup exceeds the archive limit. Try an individual app.');
  const isMagic = bytes => magic.every((b, i) => bytes[i] === b);
  const u32 = (bytes, offset, value) => new DataView(bytes.buffer, bytes.byteOffset).setUint32(offset, value);
  function webCrypto() {
    if (!globalThis.crypto?.subtle) throw Error('Web Crypto is unavailable. Open this edition in a secure browser context.');
    return globalThis.crypto.subtle;
  }
  async function keyFor(header, password, usage) {
    const subtle = webCrypto();
    if (typeof password !== 'string' || !password.length) throw Error('Enter your backup password.');
    const bytes = new TextEncoder().encode(password);
    let secret;
    try {
      secret = await subtle.importKey('raw', bytes, 'PBKDF2', false, ['deriveKey']);
    } finally { bytes.fill(0); }
    return subtle.deriveKey({
      name: 'PBKDF2', salt: header.subarray(8, 24), iterations: 600000, hash: 'SHA-256'
    }, secret, { name: 'AES-GCM', length: 256 }, false, [usage]);
  }
  function parameters(header, index, prefix) {
    const iv = new Uint8Array(12);
    iv.set(header.subarray(24));
    u32(iv, 8, index);
    const additionalData = new Uint8Array(headerSize + 4 + prefixSize);
    additionalData.set(header);
    u32(additionalData, headerSize, index);
    additionalData.set(prefix, headerSize + 4);
    return { name: 'AES-GCM', iv, additionalData, tagLength: 128 };
  }
  async function read(blob, offset, size) {
    if (offset + size > blob.size) throw invalid();
    const bytes = new Uint8Array(await blob.slice(offset, offset + size).arrayBuffer());
    if (bytes.length !== size) throw invalid();
    return bytes;
  }
  async function isArchive(blob) {
    return blob.size >= magic.length && isMagic(await read(blob, 0, magic.length));
  }
  async function seal(records, password, progress) {
    const subtle = webCrypto();
    const header = new Uint8Array(headerSize);
    header.set(magic);
    header[7] = 1;
    globalThis.crypto.getRandomValues(header.subarray(8));
    const key = await keyFor(header, password, 'encrypt');
    const parts = [], encoder = new TextEncoder();
    let pending = [header], size = headerSize, flushed = 0, index = 0;
    async function append(plain, final) {
      const prefix = new Uint8Array(prefixSize);
      prefix[0] = final ? 1 : 0;
      u32(prefix, 1, plain.length);
      size += prefixSize + plain.length + tagSize;
      if (size > maxBytes) throw tooBig();
      const cipher = await subtle.encrypt(parameters(header, index++, prefix), key, plain);
      pending.push(prefix, cipher);
      // Keep JS buffers transient. The browser still needs space for the output Blob.
      if (final || size - flushed >= MiB || pending.length >= 512) {
        parts.push(new Blob(pending));
        pending = [];
        flushed = size;
      }
      progress?.(size);
    }
    for await (const value of records) {
      if (index >= maxRecords) throw tooBig();
      const json = JSON.stringify(value);
      if (typeof json !== 'string') throw Error('Invalid backup record.');
      if (json.length > maxRecord) throw tooBig();
      const plain = encoder.encode(json);
      if (plain.length > maxRecord) throw tooBig();
      await append(plain, false);
    }
    await append(new Uint8Array(0), true);
    return new Blob(parts, { type: 'application/octet-stream' });
  }
  async function* open(blob, password, progress) {
    const subtle = webCrypto();
    if (blob.size > maxBytes) throw tooBig();
    const header = await read(blob, 0, headerSize);
    if (!isMagic(header)) throw invalid();
    if (header[7] !== 1) throw Error('Unsupported JUICE OS archive version.');
    const decoder = new TextDecoder('utf-8', { fatal: true });
    let offset = headerSize, index = 0, key;
    for (;;) {
      const prefix = await read(blob, offset, prefixSize);
      offset += prefixSize;
      const length = new DataView(prefix.buffer).getUint32(1);
      const final = prefix[0] === 1;
      const end = offset + length + tagSize;
      if (final) {
        if (length !== 0 || end !== blob.size) throw invalid();
      } else if (prefix[0] !== 0 || !length || length > maxRecord ||
                 index >= maxRecords || end + prefixSize + tagSize > blob.size) {
        throw invalid();
      }
      key ??= await keyFor(header, password, 'decrypt');
      const cipher = await read(blob, offset, length + tagSize);
      let plain;
      try {
        plain = await subtle.decrypt(parameters(header, index++, prefix), key, cipher);
      } catch {
        throw Error('Wrong password or damaged backup. Check the password or try another copy.');
      }
      offset = end;
      progress?.(offset);
      if (final) return;
      let value;
      try { value = JSON.parse(decoder.decode(plain)); } catch { throw invalid(); }
      yield value;
    }
  }
  // Receipt fingerprint v1 = SHA-256 of concatenated binary SHA-256 digests of
  // consecutive 1 MiB slices, including the short last slice. Not sha256sum.
  async function fingerprint(blob, progress) {
    const subtle = webCrypto();
    if (blob.size > maxBytes) throw tooBig();
    const hashes = new Uint8Array(32 * Math.ceil(blob.size / MiB));
    for (let offset = 0; offset < blob.size; offset += MiB) {
      const bytes = await read(blob, offset, Math.min(MiB, blob.size - offset));
      const hash = await subtle.digest('SHA-256', bytes);
      hashes.set(new Uint8Array(hash), 32 * (offset / MiB));
      progress?.(offset + bytes.length);
    }
    const root = new Uint8Array(await subtle.digest('SHA-256', hashes));
    return Array.from(root, b => b.toString(16).padStart(2, '0')).join('');
  }
  globalThis.JuiceArchive = Object.freeze({ seal, open, isArchive, fingerprint });
})();
