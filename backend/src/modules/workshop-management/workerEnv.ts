/** Explicit allowlist: Windows env keys are case-insensitive; emit PATH once. */
export function imageWorkerEnv(source: NodeJS.ProcessEnv = process.env, platform: string = process.platform): NodeJS.ProcessEnv {
  const value = (name: string) => platform === 'win32'
    ? source[Object.keys(source).find(key => key.toLowerCase() === name.toLowerCase()) ?? name]
    : source[name];
  const result: NodeJS.ProcessEnv = {
    PATH: value('PATH') ?? '', NODE_ENV: value('NODE_ENV') ?? 'production', LANG: 'C.UTF-8',
  };
  if (platform === 'win32') for (const key of ['SystemRoot', 'WINDIR', 'TEMP', 'TMP']) {
    const entry = value(key); if (entry !== undefined) result[key] = entry;
  }
  return result;
}
