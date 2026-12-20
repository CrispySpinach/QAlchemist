import express from 'express';
import { createApp } from './backend/src/app.js';

const app: express.Express = createApp();

export default app;