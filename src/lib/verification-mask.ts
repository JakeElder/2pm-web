const MASK_CHARACTERS = "#$%!@";

export const verificationMaskCharacter = (address: string, index: number) => {
  const key = `${address.trim().toLowerCase()}:${index}`;
  let hash = 2166136261;

  for (let position = 0; position < key.length; position++) {
    hash ^= key.charCodeAt(position);
    hash = Math.imul(hash, 16777619);
  }

  return MASK_CHARACTERS[(hash >>> 0) % MASK_CHARACTERS.length];
};
