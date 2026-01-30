import type { ILogger } from "@xmer/consumer-shared";
import { Client, GatewayIntentBits } from "discord.js";
import type { DiscordClientOptions, IDiscordClient } from "../types/index.js";

export class DiscordClient implements IDiscordClient {
	private readonly client: Client;
	private readonly token: string;
	private readonly logger: ILogger;
	private ready = false;
	private readyCallbacks: Array<() => void> = [];

	constructor(options: DiscordClientOptions) {
		this.token = options.token;
		this.logger = options.logger.child({ component: "DiscordClient" });
		this.client = new Client({
			intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMessages],
		});

		this.setupEventHandlers();
	}

	async login(): Promise<void> {
		this.logger.info("Logging in to Discord");
		await this.client.login(this.token);
	}

	async destroy(): Promise<void> {
		this.logger.info("Destroying Discord client");
		this.ready = false;
		await this.client.destroy();
		this.logger.info("Discord client destroyed");
	}

	getClient(): Client {
		return this.client;
	}

	isReady(): boolean {
		return this.ready;
	}

	onReady(callback: () => void): void {
		if (this.ready) {
			callback();
		} else {
			this.readyCallbacks.push(callback);
		}
	}

	private setupEventHandlers(): void {
		this.client.once("ready", () => {
			this.ready = true;
			this.logger.info("Discord client ready", {
				user: this.client.user?.tag,
				guilds: this.client.guilds.cache.size,
			});
			for (const callback of this.readyCallbacks) {
				callback();
			}
			this.readyCallbacks = [];
		});

		this.client.on("error", (error) => {
			this.logger.error("Discord client error", { error: error.message });
		});

		this.client.on("warn", (message) => {
			this.logger.warn("Discord client warning", { message });
		});
	}
}
