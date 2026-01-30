import type { ILogger } from "@xmer/consumer-shared";
import { Redis } from "ioredis";
import type {
	IMessageStateManager,
	MessageState,
	MessageStateManagerOptions,
} from "../types/index.js";

const KEY_PREFIX = "discord-bot:messages:";
const REVERSE_KEY_PREFIX = "discord-bot:reverse:";

export class MessageStateManager implements IMessageStateManager {
	private readonly redis: Redis;
	private readonly ttlSeconds: number;
	private readonly logger: ILogger;

	constructor(options: MessageStateManagerOptions) {
		this.redis = new Redis(options.redisUrl);
		this.ttlSeconds = options.ttlSeconds;
		this.logger = options.logger.child({ component: "MessageStateManager" });

		this.redis.on("error", (error: Error) => {
			this.logger.error("Redis connection error", { error: error.message });
		});

		this.redis.on("connect", () => {
			this.logger.info("Connected to Redis");
		});
	}

	async set(correlationId: string, state: MessageState): Promise<void> {
		const key = `${KEY_PREFIX}${correlationId}`;
		const reverseKey = `${REVERSE_KEY_PREFIX}${state.messageId}`;

		const pipeline = this.redis.pipeline();
		pipeline.setex(key, this.ttlSeconds, JSON.stringify(state));
		pipeline.setex(reverseKey, this.ttlSeconds, correlationId);
		await pipeline.exec();

		this.logger.debug("State saved", {
			correlationId,
			messageId: state.messageId,
		});
	}

	async get(correlationId: string): Promise<MessageState | null> {
		const key = `${KEY_PREFIX}${correlationId}`;
		const data = await this.redis.get(key);

		if (!data) {
			this.logger.debug("State not found", { correlationId });
			return null;
		}

		return JSON.parse(data) as MessageState;
	}

	async delete(correlationId: string): Promise<boolean> {
		const state = await this.get(correlationId);
		if (!state) {
			return false;
		}

		const key = `${KEY_PREFIX}${correlationId}`;
		const reverseKey = `${REVERSE_KEY_PREFIX}${state.messageId}`;

		const pipeline = this.redis.pipeline();
		pipeline.del(key);
		pipeline.del(reverseKey);
		await pipeline.exec();

		this.logger.debug("State deleted", {
			correlationId,
			messageId: state.messageId,
		});
		return true;
	}

	async getByMessageId(messageId: string): Promise<string | null> {
		const reverseKey = `${REVERSE_KEY_PREFIX}${messageId}`;
		const correlationId = await this.redis.get(reverseKey);

		if (!correlationId) {
			this.logger.debug("Correlation ID not found for message", { messageId });
			return null;
		}

		return correlationId;
	}

	async disconnect(): Promise<void> {
		await this.redis.quit();
		this.logger.info("Disconnected from Redis");
	}
}
