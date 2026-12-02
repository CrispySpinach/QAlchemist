import { createApp } from './app.js'; import { loadConfig } from './config/env.js';
const config=loadConfig(); createApp().listen(config.PORT,()=>console.log(`QAlchemist API listening on port ${config.PORT}`));
