import { Prisma } from '@prisma/client';

const models = new Map(Prisma.dmmf.datamodel.models.map(model => [model.name, model]));
type Shape = Record<string, any>;

/** Preserve the app's SQL meaning of optional-field null: null OR absent in Mongo. */
export function mongoWhere(where: Shape | undefined, modelName: string): Shape | undefined {
  if (!where || typeof where !== 'object') return where;
  const fields = models.get(modelName)?.fields || [];
  const result: Shape = {};
  const extra: Shape[] = [];
  for (const [key, value] of Object.entries(where)) {
    if (['AND', 'OR', 'NOT'].includes(key)) {
      result[key] = Array.isArray(value) ? value.map(v => mongoWhere(v, modelName)) : mongoWhere(value, modelName);
      continue;
    }
    const field = fields.find(f => f.name === key);
    if (field && field.kind !== 'object' && !field.isRequired && (value === null || (value && typeof value === 'object' && Object.keys(value).length === 1 && value.equals === null))) {
      extra.push({ OR: [{ [key]: null }, { [key]: { isSet: false } }] });
    } else if (field?.kind === 'object' && value && typeof value === 'object') {
      const nested: Shape = {};
      const relationOperators = ['some', 'none', 'every', 'is', 'isNot'];
      if (Object.keys(value).some(k => relationOperators.includes(k))) {
        for (const [operator, condition] of Object.entries(value)) nested[operator] = mongoWhere(condition as Shape, field.type);
        result[key] = nested;
      } else result[key] = mongoWhere(value, field.type);
    } else result[key] = value;
  }
  if (extra.length) result.AND = [...(Array.isArray(result.AND) ? result.AND : result.AND ? [result.AND] : []), ...extra];
  return result;
}

export function mongoQueryArgs(args: Shape, modelName: string): Shape {
  const output = { ...args };
  if (args.where) output.where = mongoWhere(args.where, modelName);
  for (const kind of ['include', 'select']) {
    if (!args[kind]) continue;
    output[kind] = { ...args[kind] };
    for (const [name, selection] of Object.entries(args[kind])) {
      const field = models.get(modelName)?.fields.find(f => f.name === name && f.kind === 'object');
      if (field && selection && typeof selection === 'object') output[kind][name] = mongoQueryArgs(selection, field.type);
    }
  }
  return output;
}

export async function retryMongoTransaction<T>(run: () => Promise<T>): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try { return await run(); }
    catch (error) {
      if (attempt >= 4 || !error || typeof error !== 'object' || !('code' in error) || error.code !== 'P2034') throw error;
      await new Promise(resolve => setTimeout(resolve, 20 * 2 ** attempt + Math.floor(Math.random() * 20)));
    }
  }
}
