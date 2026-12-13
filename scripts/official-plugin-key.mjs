import { createPublicKey } from 'node:crypto';

export const officialPluginKeyId = 'islune-official-public-key';
const publicKey = 'SLKPp+/J5PgWZpTbtDlROSAsbKKFAgXEd2n4G9dkA7w=';

export const officialPluginPublicKey = createPublicKey({
  key: Buffer.concat([
    Buffer.from('302a300506032b6570032100', 'hex'),
    Buffer.from(publicKey, 'base64'),
  ]),
  format: 'der',
  type: 'spki',
});
