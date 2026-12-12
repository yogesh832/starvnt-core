import fs from 'node:fs';
import { Prisma } from '@prisma/client';
import { MongoClient, type IndexDescription } from 'mongodb';

const bsonTypes: Record<string, string> = {
  String: 'string', Int: 'number', Float: 'number', Decimal: 'number',
  Boolean: 'bool', DateTime: 'date', BigInt: 'number', Bytes: 'binData',
};

/** Mongo unique indexes must exclude absent/null optional fields, unlike SQL. */
export function invitationIndexManifest() {
  const schema = fs.readFileSync(new URL('../../prisma/schema.prisma', import.meta.url), 'utf8');
  return Prisma.dmmf.datamodel.models.map(model => {
    const collection = model.dbName || '';
    if (!collection.startsWith('invitation_')) throw new Error('Refusing an unnamespaced collection');
    const specs: IndexDescription[] = [];
    const add = (names: string[], unique: boolean) => {
      const fields = names.map(name => {
        const field = model.fields.find(f => f.name === name);
        if (!field || field.kind === 'object') throw new Error('Invalid invitation index field');
        return field;
      });
      const key = Object.fromEntries(fields.map(f => [f.dbName || f.name, 1]));
      if (specs.some(s => JSON.stringify(s.key) === JSON.stringify(key))) return;
      const optional = fields.filter(f => !f.isRequired);
      const partialFilterExpression = unique && optional.length
        ? Object.fromEntries(optional.map(f => [f.dbName || f.name, { $type: bsonTypes[f.type] || 'string' }]))
        : undefined;
      specs.push({ key, name: `invite_${names.join('_')}_${unique ? 'unique' : 'index'}`,
        ...(unique ? { unique: true } : {}), ...(partialFilterExpression ? { partialFilterExpression } : {}) });
    };
    for (const field of model.fields) if (field.isUnique && !field.isId) add([field.name], true);
    for (const index of model.uniqueIndexes) add([...index.fields], true);
    const body = schema.match(new RegExp(`model ${model.name} \\{([\\s\\S]*?)\\n\\}`))?.[1] || '';
    for (const match of body.matchAll(/@@index\(\[([^\]]+)\]/g)) add(match[1].split(',').map(s => s.trim()), false);
    return { collection, indexes: specs };
  });
}

export async function ensureInvitationIndexes() {
  const client = new MongoClient(process.env.DATABASE_URL!, { maxPoolSize: 3, serverSelectionTimeoutMS: 15000 });
  try {
    await client.connect();
    const db = client.db();
    const hello = await db.admin().command({ hello: 1 });
    if (!hello.setName && hello.msg !== 'isdbgrid') throw new Error('Invitation requires an Atlas cluster or MongoDB replica set for transactions.');
    for (const { collection, indexes } of invitationIndexManifest()) {
      if (indexes.length) await db.collection(collection).createIndexes(indexes);
    }
  } finally { await client.close(); }
}
