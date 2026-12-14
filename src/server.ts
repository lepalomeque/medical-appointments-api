import { config } from './config';
import { createPool } from './db';
import { createApp } from './app';

const pool = createPool(config.databaseUrl);
const app = createApp(pool);

app.listen(config.port, () => {
  console.log(`API escuchando en http://localhost:${config.port}`);
});
