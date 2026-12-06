export const effectNames = ['emissiveBloom','clusteredLights','litFog','computeSnow','milkyWay','auroraRays',
  'snowSparkle','spindrift'];
export const defaultEffects = Object.freeze(Object.fromEntries(effectNames.map(name => [name,true])));

export function validEffects(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value) &&
    Object.entries(value).every(([key,enabled]) => effectNames.includes(key) && typeof enabled === 'boolean');
}

export function effectOptions(settings, params, {webgpu, frozen}) {
  const names = key => new Set((params.get(key) ?? '').split(',').map(s => s.trim()));
  const only = names('fxonly'), off = names('fxoff');
  const enabled = effectNames.filter(name => settings[name] && !off.has(name) &&
    (!params.has('fxonly') || only.has(name)) &&
    (webgpu || (name !== 'clusteredLights' && name !== 'computeSnow')) &&
    (!frozen || name !== 'computeSnow'));
  const raw = params.get('settle'), count = Number(raw);
  return {enabled, settle: /^\d+$/.test(raw ?? '') && count >= 1 && count <= 128 ? count : 16};
}

// Register reversals before changing shared state, including changes preceding an await.
export async function setupEffects(names, modules, context, warn = console.warn) {
  const active = {}, failed = [];
  for (const name of names) {
    const undo = [];
    try {
      active[name] = await modules[name](context, cleanup => undo.push(cleanup));
    } catch (error) {
      const errors=[error];
      for (const cleanup of undo.reverse()) {
        try { cleanup(); } catch (rollbackError) { errors.push(rollbackError); }
      }
      failed.push(name);
      warn('Disabled ' + name, errors.length===1 ? error : new AggregateError(errors));
    }
  }
  return {active,failed};
}
