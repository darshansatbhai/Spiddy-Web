/**
 * Stark Industries E2E Encryption Module (Web Crypto API)
 *
 * Uses native browser AES-256-GCM + PBKDF2 (SHA-256, 250,000 iterations).
 * Binary envelope format:
 *   [8 bytes magic "SPDYENC1"] [16 bytes salt] [12 bytes iv] [ciphertext + 16B GCM tag]
 *
 * Zero dependencies. Server never sees the plaintext or encryption key.
 */
(function (global) {
    const MAGIC = new TextEncoder().encode('SPDYENC1');
    const MAGIC_LEN = 8;
    const SALT_LEN = 16;
    const IV_LEN = 12;
    const HEADER_LEN = MAGIC_LEN + SALT_LEN + IV_LEN;
    const PBKDF2_ITERATIONS = 250000;

    function isSupported() {
        return Boolean(global.crypto && global.crypto.subtle && global.crypto.getRandomValues);
    }

    function bytesToBase64Url(bytes) {
        let binary = '';
        for (let i = 0; i < bytes.length; i++) {
            binary += String.fromCharCode(bytes[i]);
        }
        return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    }

    function generateKey() {
        const raw = new Uint8Array(32);
        global.crypto.getRandomValues(raw);
        return bytesToBase64Url(raw);
    }

    async function deriveKey(secret, salt, usage) {
        const enc = new TextEncoder();
        const keyMaterial = await global.crypto.subtle.importKey(
            'raw',
            enc.encode(secret),
            { name: 'PBKDF2' },
            false,
            ['deriveKey']
        );
        return global.crypto.subtle.deriveKey(
            {
                name: 'PBKDF2',
                salt: salt,
                iterations: PBKDF2_ITERATIONS,
                hash: 'SHA-256',
            },
            keyMaterial,
            { name: 'AES-GCM', length: 256 },
            false,
            [usage]
        );
    }

    function isEncryptedBuffer(buffer) {
        if (!buffer || buffer.byteLength < HEADER_LEN) return false;
        const head = new Uint8Array(buffer, 0, MAGIC_LEN);
        for (let i = 0; i < MAGIC_LEN; i++) {
            if (head[i] !== MAGIC[i]) return false;
        }
        return true;
    }

    async function encryptBlob(blob, secret) {
        if (!isSupported()) throw new Error('Web Crypto API is not available in this browser.');
        if (!secret) throw new Error('Encryption key/passcode is required.');

        const salt = global.crypto.getRandomValues(new Uint8Array(SALT_LEN));
        const iv = global.crypto.getRandomValues(new Uint8Array(IV_LEN));
        const key = await deriveKey(secret, salt, 'encrypt');
        const plainBuffer = await blob.arrayBuffer();

        const cipherBuffer = await global.crypto.subtle.encrypt(
            { name: 'AES-GCM', iv: iv },
            key,
            plainBuffer
        );

        const out = new Uint8Array(HEADER_LEN + cipherBuffer.byteLength);
        out.set(MAGIC, 0);
        out.set(salt, MAGIC_LEN);
        out.set(iv, MAGIC_LEN + SALT_LEN);
        out.set(new Uint8Array(cipherBuffer), HEADER_LEN);

        return new Blob([out], { type: 'application/octet-stream' });
    }

    async function encryptFile(file, secret) {
        const encryptedBlob = await encryptBlob(file, secret);
        return new File([encryptedBlob], file.name, { type: 'application/octet-stream' });
    }

    async function decryptBuffer(buffer, secret) {
        if (!isSupported()) throw new Error('Web Crypto API is not available in this browser.');
        if (!isEncryptedBuffer(buffer)) return buffer;
        if (!secret) throw new Error('This file is Stark E2E encrypted. Enter the passcode or open the full secret link.');

        const bytes = new Uint8Array(buffer);
        const salt = bytes.slice(MAGIC_LEN, MAGIC_LEN + SALT_LEN);
        const iv = bytes.slice(MAGIC_LEN + SALT_LEN, HEADER_LEN);
        const ciphertext = bytes.slice(HEADER_LEN);
        const key = await deriveKey(secret, salt, 'decrypt');

        try {
            return await global.crypto.subtle.decrypt(
                { name: 'AES-GCM', iv: iv },
                key,
                ciphertext
            );
        } catch (err) {
            throw new Error('Decryption failed — wrong passcode or corrupted encryption key.');
        }
    }

    async function decryptBlob(blob, secret) {
        const buffer = await blob.arrayBuffer();
        const plain = await decryptBuffer(buffer, secret);
        return new Blob([plain]);
    }

    function getHashKey() {
        const hash = global.location.hash || '';
        const match = hash.match(/[#&]k=([A-Za-z0-9\-_]+)/);
        return match ? match[1] : null;
    }

    global.SpiddyCrypto = {
        isSupported,
        generateKey,
        isEncryptedBuffer,
        encryptBlob,
        encryptFile,
        decryptBuffer,
        decryptBlob,
        getHashKey,
    };
})(window);
