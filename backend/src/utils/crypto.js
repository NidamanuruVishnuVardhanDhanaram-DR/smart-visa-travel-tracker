import crypto from 'node:crypto';
import { env } from '../config/env.js';

function getAesKey() {
  return crypto.createHash('sha256').update(String(env.encryptionKey)).digest();
}

/**
 * Encrypts sensitive document identifiers (passport numbers, visa IDs, policy numbers)
 * using AES-256-GCM authenticated encryption.
 */
export function encryptText(plaintext) {
  if (!plaintext) return '';
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', getAesKey(), iv);
  const encrypted = Buffer.concat([cipher.update(String(plaintext), 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`;
}

/**
 * Decrypts AES-256-GCM ciphertext back to plaintext.
 */
export function decryptText(ciphertext) {
  if (!ciphertext) return '';
  const parts = String(ciphertext).split(':');
  if (parts.length !== 3) return '';
  try {
    const [ivHex, tagHex, dataHex] = parts;
    const decipher = crypto.createDecipheriv(
      'aes-256-gcm',
      getAesKey(),
      Buffer.from(ivHex, 'hex')
    );
    decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(dataHex, 'hex')),
      decipher.final(),
    ]);
    return decrypted.toString('utf8');
  } catch {
    return '';
  }
}

/**
 * Produces a safe masked identifier (e.g. "••••7890") for UI display.
 */
export function maskIdentifier(value) {
  const clean = String(value || '').trim();
  if (!clean) return '';
  if (clean.length <= 4) return '•'.repeat(clean.length);
  return `${'•'.repeat(Math.min(8, clean.length - 4))}${clean.slice(-4)}`;
}
