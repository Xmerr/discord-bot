import { ConfigurationError } from "@xmer/consumer-shared";

export class Config {
	readonly rabbitmqUrl: string;
	readonly discordToken: string;
	readonly discordClientId: string;
	readonly discordGuildId: string | undefined;
	readonly redisUrl: string;
	readonly exchangeName: string;
	readonly messageStateTtlSeconds: number;
	readonly lokiHost: string | undefined;
	readonly logLevel: string;

	constructor(env: Record<string, string | undefined> = process.env) {
		this.rabbitmqUrl = this.requireEnv(env, "RABBITMQ_URL");
		this.discordToken = this.requireEnv(env, "DISCORD_TOKEN");
		this.discordClientId = this.requireEnv(env, "DISCORD_CLIENT_ID");
		this.discordGuildId = env.DISCORD_GUILD_ID;
		this.redisUrl = env.REDIS_URL ?? "redis://redis:6379";
		this.exchangeName = env.EXCHANGE_NAME ?? "discord";
		this.messageStateTtlSeconds = this.parseNumber(
			env.MESSAGE_STATE_TTL_SECONDS,
			604800,
		);
		this.lokiHost = env.LOKI_HOST;
		this.logLevel = env.LOG_LEVEL ?? "info";
	}

	private requireEnv(
		env: Record<string, string | undefined>,
		key: string,
	): string {
		const value = env[key];
		if (!value) {
			throw new ConfigurationError(
				`Missing required environment variable: ${key}`,
				key,
			);
		}
		return value;
	}

	private parseNumber(value: string | undefined, defaultValue: number): number {
		if (!value) return defaultValue;
		const parsed = Number.parseInt(value, 10);
		return Number.isNaN(parsed) ? defaultValue : parsed;
	}
}
