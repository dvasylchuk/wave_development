import app from './app';
import { config } from './config';
import { ensureOwner } from './lib/auth';
import { migrate } from './migrate';
import { startSweeper } from './services/orders';

const main = async () => {
  const applied = await migrate();
  if (applied.length) console.log('migrations applied:', applied.join(', '));
  await ensureOwner();
  startSweeper();
  app.listen(config.PORT, () => console.log(`wave listening on :${config.PORT}`));
};
main().catch((e) => { console.error(e); process.exit(1); });
