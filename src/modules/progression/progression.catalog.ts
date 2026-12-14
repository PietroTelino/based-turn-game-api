import { weekStart } from '../../game';
import type { AiDifficulty } from '../../game';

/**
 * O conteúdo da progressão: personagens iniciais, conquistas, preços da loja e
 * o ouro de cada batalha. Para equilibrar o jogo, é só mexer aqui.
 */

/** Personagens que todo jogador já tem desde o começo. */
export const STARTER_CHARACTERS = ['piromante', 'cavaleiro', 'sacerdote', 'barbaro', 'criomante', 'arqueiro'] as const;

/** O que se conta para saber o progresso de uma conquista. */
export type AchievementMetric =
    | { kind: 'wins' } // vitórias em qualquer partida (fora o treino)
    | { kind: 'played' } // partidas terminadas (fora o treino)
    | { kind: 'winsHard' } // vitórias contra a IA no difícil
    | { kind: 'campaign' } // maior fase da campanha vencida
    | { kind: 'campaignHard' } // maior fase da campanha vencida no difícil
    | { kind: 'pvpWins' } // vitórias contra outros jogadores (salas e ranqueada)
    | { kind: 'rankedWins' } // vitórias na ranqueada
    | { kind: 'characterWins'; characterId: string }; // vitórias levando este personagem

/** As conquistas só dão recursos: os personagens se conseguem na loja. */
export interface AchievementReward {
    gold?: number;
    diamonds?: number;
}

export interface Achievement {
    id: string;
    metric: AchievementMetric;
    goal: number;
    reward: AchievementReward;
}

export const ACHIEVEMENTS: Achievement[] = [
    { id: 'primeira-vitoria', metric: { kind: 'wins' }, goal: 1, reward: { gold: 100 } },
    { id: 'aquecendo', metric: { kind: 'played' }, goal: 10, reward: { gold: 150 } },
    { id: 'cinco-vitorias', metric: { kind: 'wins' }, goal: 5, reward: { gold: 350 } },
    { id: 'quinze-vitorias', metric: { kind: 'wins' }, goal: 15, reward: { gold: 400 } },
    { id: 'quarenta-vitorias', metric: { kind: 'wins' }, goal: 40, reward: { gold: 500 } },
    { id: 'cem-vitorias', metric: { kind: 'wins' }, goal: 100, reward: { gold: 500, diamonds: 20 } },
    { id: 'desafio-aceito', metric: { kind: 'winsHard' }, goal: 1, reward: { gold: 400 } },
    { id: 'mestre-do-dificil', metric: { kind: 'winsHard' }, goal: 10, reward: { gold: 500 } },
    { id: 'campanha-1', metric: { kind: 'campaign' }, goal: 1, reward: { gold: 400 } },
    { id: 'campanha-3', metric: { kind: 'campaign' }, goal: 3, reward: { gold: 450 } },
    { id: 'campanha-completa', metric: { kind: 'campaign' }, goal: 12, reward: { gold: 600 } },
    { id: 'campanha-lendaria', metric: { kind: 'campaignHard' }, goal: 12, reward: { gold: 500, diamonds: 25 } },
    { id: 'primeiro-duelo', metric: { kind: 'pvpWins' }, goal: 1, reward: { gold: 400 } },
    { id: 'duelista', metric: { kind: 'pvpWins' }, goal: 10, reward: { gold: 500 } },
    { id: 'estreia-ranqueada', metric: { kind: 'rankedWins' }, goal: 1, reward: { gold: 450 } },
    { id: 'escalada', metric: { kind: 'rankedWins' }, goal: 10, reward: { gold: 600 } },
    { id: 'senhor-do-gelo', metric: { kind: 'characterWins', characterId: 'criomante' }, goal: 10, reward: { gold: 400 } },
    { id: 'voz-da-cura', metric: { kind: 'characterWins', characterId: 'sacerdote' }, goal: 10, reward: { gold: 400 } },
];

/**
 * Preços da loja, por faixa. A loja é o único jeito de conseguir um personagem
 * que não é dos iniciais (as conquistas só dão recursos).
 */
const TIERS = {
    1: { gold: 12000, diamonds: 600 },
    2: { gold: 24000, diamonds: 1200 },
    3: { gold: 50000, diamonds: 2400 },
} as const;

const TIER_OF: Record<string, keyof typeof TIERS> = {
    ladino: 1, driade: 1, harpia: 1, inquisidora: 1,
    bardo: 2, paladino: 2, espadachim: 2, xama: 2, druida: 2,
    guardiao: 3, vampiro: 3, necromante: 3, sucubo: 3, banshee: 3,
};

export function priceOf(characterId: string): { gold: number; diamonds: number } | null {
    const tier = TIER_OF[characterId];

    return tier ? TIERS[tier] : null;
}

/** Quantos personagens da loja ficam liberados de graça a cada semana. */
export const ROTATION_SIZE = 3;

/**
 * A rotação da semana (segunda a domingo, UTC): personagens da loja que todo
 * mundo pode jogar de graça, sem comprar, para experimentar. Um de cada faixa,
 * em rodízio: a cada semana entra o próximo da faixa, então todos passam pela
 * rotação de tempos em tempos. É a mesma para todos e muda toda segunda.
 */
export function rotationOf(date: Date): { characterIds: string[]; endsAt: Date } {
    const start = weekStart(date);
    const week = Math.floor(start.getTime() / (7 * 24 * 60 * 60 * 1000));
    const characterIds = ([1, 2, 3] as const).map((tier) => {
        const ids = Object.keys(TIER_OF).filter((id) => TIER_OF[id] === tier);

        return ids[week % ids.length]!;
    });

    return { characterIds: characterIds.slice(0, ROTATION_SIZE), endsAt: new Date(start.getTime() + 7 * 24 * 60 * 60 * 1000) };
}

export interface DiamondPack {
    id: string;
    diamonds: number;
    /** Diamantes de bônus, além dos do pacote. */
    bonus: number;
    /** Preço em reais, em centavos. */
    priceCents: number;
}

/**
 * Os pacotes de diamantes. Ainda não há pagamento: a loja mostra os pacotes,
 * mas a compra fica bloqueada ("em breve") até `DIAMOND_PACKS_AVAILABLE`.
 */
export const DIAMOND_PACKS_AVAILABLE = false;

export const DIAMOND_PACKS: readonly DiamondPack[] = [
    { id: 'punhado', diamonds: 120, bonus: 0, priceCents: 990 },
    { id: 'bolsa', diamonds: 300, bonus: 30, priceCents: 2490 },
    { id: 'bau', diamonds: 650, bonus: 100, priceCents: 4990 },
    { id: 'cofre', diamonds: 1400, bonus: 300, priceCents: 9990 },
    { id: 'tesouro', diamonds: 3000, bonus: 900, priceCents: 19990 },
];

/** Ouro de uma batalha terminada, para um jogador. O treino não paga nada. */
export function battleGold(input: { won: boolean; versus: boolean; ranked: boolean; difficulty: AiDifficulty | null; campaign: boolean }): number {
    if (!input.won) return 10;
    if (input.ranked) return 60;
    if (input.versus) return 50;

    const base = input.difficulty === 'hard' ? 60 : input.difficulty === 'easy' ? 25 : 40;

    return input.campaign ? Math.round(base * 1.5) : base;
}
