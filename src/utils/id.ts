function hexByte(value: number) {
  return value.toString(16).padStart(2, "0");
}

function uuidFromRandomValues(values: Uint8Array) {
  values[6] = (values[6] & 0x0f) | 0x40;
  values[8] = (values[8] & 0x3f) | 0x80;

  return [
    hexByte(values[0]) + hexByte(values[1]) + hexByte(values[2]) + hexByte(values[3]),
    hexByte(values[4]) + hexByte(values[5]),
    hexByte(values[6]) + hexByte(values[7]),
    hexByte(values[8]) + hexByte(values[9]),
    hexByte(values[10]) +
      hexByte(values[11]) +
      hexByte(values[12]) +
      hexByte(values[13]) +
      hexByte(values[14]) +
      hexByte(values[15])
  ].join("-");
}

function insecureFallbackUuid() {
  const now = Date.now().toString(16);
  const randomPart = Math.random().toString(16).slice(2, 14).padEnd(12, "0");

  return `fallback-${now}-${randomPart}`;
}

export function createId() {
  if (typeof globalThis.crypto?.randomUUID === "function") {
    return globalThis.crypto.randomUUID();
  }

  if (typeof globalThis.crypto?.getRandomValues === "function") {
    return uuidFromRandomValues(globalThis.crypto.getRandomValues(new Uint8Array(16)));
  }

  return insecureFallbackUuid();
}
