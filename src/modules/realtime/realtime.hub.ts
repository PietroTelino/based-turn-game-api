import type { IncomingMessage, Server } from 'node:http';
import jwt from 'jsonwebtoken';
import { WebSocket, WebSocketServer } from 'ws';
import { env } from '../../config/env';

/**
 * Tempo real: o servidor avisa na hora quem precisa saber que algo mudou.
 *
 * O aviso é só um "cutucão" (o que mudou e o id); quem recebe busca os dados
 * pelas rotas de sempre, que continuam checando permissões. Assim as telas
 * não precisam perguntar ao servidor a cada segundo: perguntam quando são
 * avisadas (e, de vez em quando, por garantia).
 *
 * Conexão: `ws(s)://<servidor>/ws?token=<access token>`. Mensagens do cliente:
 * `{ "subscribe": "battle:<id>" }` e `{ "unsubscribe": "battle:<id>" }`, para
 * acompanhar uma batalha de que ele não participa (assistindo um amigo).
 */
export type RealtimeMessage =
    | { type: 'battle'; id: string }
    | { type: 'room'; id: string }
    | { type: 'ranked' }
    | { type: 'draft'; id: string }
    | { type: 'friends' }
    | { type: 'invites' };

export const REALTIME_PATH = '/ws';

/** De quanto em quanto tempo o servidor confere se a conexão está viva. */
const HEARTBEAT_MS = 30_000;

interface Client extends WebSocket {
    userId?: string;
    alive?: boolean;
    topics?: Set<string>;
}

export class RealtimeHub {
    private users = new Map<string, Set<Client>>();
    private topics = new Map<string, Set<Client>>();
    private server: WebSocketServer | null = null;

    /** Liga o tempo real no servidor HTTP (no caminho /ws). */
    attach(http: Server): void {
        const wss = new WebSocketServer({ server: http, path: REALTIME_PATH });

        wss.on('connection', (socket: Client, request: IncomingMessage) => this.connect(socket, request));

        const heartbeat = setInterval(() => {
            for (const socket of wss.clients as Set<Client>) {
                if (socket.alive === false) {
                    socket.terminate();
                    continue;
                }

                socket.alive = false;
                socket.ping();
            }
        }, HEARTBEAT_MS);

        heartbeat.unref();

        wss.on('close', () => clearInterval(heartbeat));
        this.server = wss;
    }

    /** Avisa estes jogadores (ids nulos ou repetidos são ignorados). */
    toUsers(userIds: readonly (string | null | undefined)[], message: RealtimeMessage): void {
        const data = JSON.stringify(message);

        for (const userId of new Set(userIds)) {
            if (!userId) continue;

            for (const socket of this.users.get(userId) ?? []) this.send(socket, data);
        }
    }

    /** Avisa quem está acompanhando este assunto (ex.: "battle:<id>"). */
    toTopic(topic: string, message: RealtimeMessage): void {
        const data = JSON.stringify(message);

        for (const socket of this.topics.get(topic) ?? []) this.send(socket, data);
    }

    /** Quantas conexões abertas há (para testes e diagnóstico). */
    get connections(): number {
        return this.server?.clients.size ?? 0;
    }

    private connect(socket: Client, request: IncomingMessage): void {
        const userId = this.authenticate(request);

        if (!userId) {
            socket.close(4401, 'unauthorized');
            return;
        }

        socket.userId = userId;
        socket.alive = true;
        socket.topics = new Set();
        this.add(this.users, userId, socket);

        socket.on('pong', () => {
            socket.alive = true;
        });
        socket.on('message', (raw) => this.receive(socket, raw.toString()));
        socket.on('close', () => {
            this.remove(this.users, userId, socket);
            for (const topic of socket.topics ?? []) this.remove(this.topics, topic, socket);
        });
        this.send(socket, JSON.stringify({ type: 'ready' }));
    }

    private receive(socket: Client, raw: string): void {
        let message: { subscribe?: unknown; unsubscribe?: unknown };

        try {
            message = JSON.parse(raw);
        } catch {
            return;
        }

        const valid = (topic: unknown): topic is string => typeof topic === 'string' && /^battle:[\w-]{1,64}$/.test(topic);

        if (valid(message.subscribe) && socket.topics!.size < 20) {
            socket.topics!.add(message.subscribe);
            this.add(this.topics, message.subscribe, socket);
        }

        if (valid(message.unsubscribe)) {
            socket.topics!.delete(message.unsubscribe);
            this.remove(this.topics, message.unsubscribe, socket);
        }
    }

    /** O id do jogador pelo access token da URL, ou null se não valer. */
    private authenticate(request: IncomingMessage): string | null {
        const token = new URL(request.url ?? '', 'http://localhost').searchParams.get('token');

        if (!token || !env.jwtSecret) return null;

        try {
            const payload = jwt.verify(token, env.jwtSecret);

            return typeof payload === 'object' && typeof payload.sub === 'string' ? payload.sub : null;
        } catch {
            return null;
        }
    }

    private send(socket: Client, data: string): void {
        if (socket.readyState === WebSocket.OPEN) socket.send(data);
    }

    private add(map: Map<string, Set<Client>>, key: string, socket: Client): void {
        const set = map.get(key) ?? new Set<Client>();

        set.add(socket);
        map.set(key, set);
    }

    private remove(map: Map<string, Set<Client>>, key: string, socket: Client): void {
        const set = map.get(key);

        if (!set) return;

        set.delete(socket);
        if (!set.size) map.delete(key);
    }
}

/** O tempo real do servidor. Sem `attach` (nos testes), os avisos não vão a lugar nenhum. */
export const realtime = new RealtimeHub();
