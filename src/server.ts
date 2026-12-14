import { app } from './app';
import { env } from './config/env';
import { realtime } from './modules/realtime/realtime.hub';

const server = app.listen(env.port, () => {
    console.log(`Server is running in ${env.port}`);
});

// Tempo real (WebSocket em /ws) no mesmo servidor e na mesma porta da API.
realtime.attach(server);