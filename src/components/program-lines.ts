/** Some whole lines of code, and whether they are new since the last lesson. */
export interface Lines {
  code: string;
  isNew: boolean;
}
export const old = (code: string): Lines => ({ code, isNew: false });
export const added = (code: string): Lines => ({ code, isNew: true });
export const joinLines = (parts: Lines[]) => parts.map(({ code }) => code).join('\n');
