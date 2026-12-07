import crypto from 'node:crypto';

// No 0/O, 1/I/L: the code is typed by hand from a printed sign.
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

/** Random 6-character room check-in code, e.g. 'K7Q2XM'. */
export function randomRoomCode(length = 6) {
  let out = '';
  for (let i = 0; i < length; i += 1) out += ALPHABET[crypto.randomInt(ALPHABET.length)];
  return out;
}
