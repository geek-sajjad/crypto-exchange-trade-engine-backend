// Mock for uuid v13 ESM module to work with Jest CommonJS
export function v4(): string {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function v1(): string {
  return v4();
}

export function v3(): string {
  return v4();
}

export function v5(): string {
  return v4();
}

export function v6(): string {
  return v4();
}

export function v7(): string {
  return v4();
}

export function parse(uuid: string): Uint8Array {
  return new Uint8Array(16);
}

export function stringify(arr: Uint8Array): string {
  return v4();
}

export function validate(uuid: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
    uuid,
  );
}

export function version(uuid: string): number {
  return 4;
}

export const NIL = '00000000-0000-0000-0000-000000000000';
export const MAX = 'ffffffff-ffff-ffff-ffff-ffffffffffff';
