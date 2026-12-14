import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { after, before, describe, it } from 'node:test';
import jwt from 'jsonwebtoken';
import { WebSocket } from 'ws';
import { env } from '../../../config/env';
import { RealtimeHub } from '../realtime.hub';

const SECRET = 'teste-tempo-real';

describe('RealtimeHub', () => {
    const hub = new RealtimeHub();
    const server = createServer();
    let url = '';
    let previous: string;

    before(async () => {
        previous = env.jwtSecret;
        env.jwtSecret = SECRET;
        hub.attach(server);
        await new Promise<void>((resolve) => server.listen(0, resolve));
        url = `ws://127.0.0.1:${(server.address() as AddressInfo).port}/ws`;
    });

    after(async () => {
        env.jwtSecret = previous;
        await new Promise<void>((resolve) => server.close(() => resolve()));
    });

    /** Conecta como `userId` e devolve o socket e as mensagens que chegarem. */
    async function connect(userId: string) {
        const socket = new WebSocket(`${url}?token=${jwt.sign({ sub: userId }, SECRET)}`);
        const received: unknown[] = [];

        await new Promise<void>((resolve) => {
            socket.on('message', (data) => {
                const message = JSON.parse(data.toString());

                if (message.type === 'ready') resolve();
                else received.push(message);
            });
        });

        return { socket, received };
    }

    const tick = () => new Promise((resolve) => setTimeout(resolve, 50));

    it('recusa quem não manda um token válido', async () => {
        const socket = new WebSocket(`${url}?token=errado`);
        const code = await new Promise<number>((resolve) => socket.on('close', resolve));

        assert.equal(code, 4401);
    });

    it('avisa só os jogadores indicados', async () => {
        const ana = await connect('ana');
        const bia = await connect('bia');

        hub.toUsers(['ana', null, 'ana'], { type: 'friends' });
        await tick();

        assert.deepEqual(ana.received, [{ type: 'friends' }]);
        assert.deepEqual(bia.received, []);
        ana.socket.close();
        bia.socket.close();
    });

    it('avisa quem acompanha a batalha, até deixar de acompanhar', async () => {
        const ana = await connect('ana');

        ana.socket.send(JSON.stringify({ subscribe: 'battle:b1' }));
        await tick();
        hub.toTopic('battle:b1', { type: 'battle', id: 'b1' });
        await tick();
        ana.socket.send(JSON.stringify({ unsubscribe: 'battle:b1' }));
        await tick();
        hub.toTopic('battle:b1', { type: 'battle', id: 'b1' });
        await tick();

        assert.deepEqual(ana.received, [{ type: 'battle', id: 'b1' }]);
        ana.socket.close();
    });
});
