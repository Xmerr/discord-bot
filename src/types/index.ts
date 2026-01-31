import type {
	BaseConsumerOptions,
	BasePublisherOptions,
	ILogger,
} from "@xmer/consumer-shared";
import type {
	ActionRowBuilder,
	ButtonBuilder,
	Client,
	EmbedBuilder,
	SelectMenuBuilder,
} from "discord.js";

// Message State
export interface MessageState {
	readonly messageId: string;
	readonly channelId: string;
	readonly guildId?: string;
	readonly createdAt: string;
	readonly context?: Record<string, unknown>;
}

// Inbound Messages (RabbitMQ -> Discord)
export interface SendPostMessage {
	readonly id: string;
	readonly channel_id: string;
	readonly content?: string;
	readonly embed?: DiscordEmbed;
	readonly components?: ActionRowData[];
	readonly reply_to?: string;
	readonly context?: Record<string, unknown>;
}

export interface UpdatePostMessage {
	readonly id: string;
	readonly content?: string;
	readonly embed?: DiscordEmbed;
	readonly components?: ActionRowData[];
}

export interface DeletePostMessage {
	readonly id: string;
}

export interface DiscordEmbed {
	readonly title?: string;
	readonly description?: string;
	readonly color?: number;
	readonly url?: string;
	readonly timestamp?: string;
	readonly footer?: { text: string; icon_url?: string };
	readonly thumbnail?: { url: string };
	readonly image?: { url: string };
	readonly author?: { name: string; icon_url?: string; url?: string };
	readonly fields?: Array<{
		name: string;
		value: string;
		inline?: boolean;
	}>;
}

export interface ActionRowData {
	readonly type: 1;
	readonly components: ComponentData[];
}

export interface ButtonData {
	readonly type: 2;
	readonly style: 1 | 2 | 3 | 4 | 5;
	readonly label?: string;
	readonly emoji?: { name: string; id?: string };
	readonly custom_id?: string;
	readonly url?: string;
	readonly disabled?: boolean;
}

export interface SelectMenuData {
	readonly type: 3;
	readonly custom_id: string;
	readonly placeholder?: string;
	readonly min_values?: number;
	readonly max_values?: number;
	readonly disabled?: boolean;
	readonly options: Array<{
		label: string;
		value: string;
		description?: string;
		emoji?: { name: string; id?: string };
		default?: boolean;
	}>;
}

export type ComponentData = ButtonData | SelectMenuData;

// Outbound Events (Discord -> RabbitMQ)
export interface CommandEvent {
	readonly command_name: string;
	readonly user_id: string;
	readonly user_name: string;
	readonly channel_id: string;
	readonly guild_id?: string;
	readonly options: Record<string, unknown>;
	readonly interaction_id: string;
	readonly interaction_token: string;
}

export interface ButtonEvent {
	readonly custom_id: string;
	readonly user_id: string;
	readonly user_name: string;
	readonly channel_id: string;
	readonly guild_id?: string;
	readonly message_id: string;
	readonly correlation_id?: string;
	readonly context?: Record<string, unknown>;
	readonly interaction_id: string;
	readonly interaction_token: string;
}

export interface SelectEvent {
	readonly custom_id: string;
	readonly values: string[];
	readonly user_id: string;
	readonly user_name: string;
	readonly channel_id: string;
	readonly guild_id?: string;
	readonly message_id: string;
	readonly correlation_id?: string;
	readonly context?: Record<string, unknown>;
	readonly interaction_id: string;
	readonly interaction_token: string;
}

export interface ModalEvent {
	readonly custom_id: string;
	readonly user_id: string;
	readonly user_name: string;
	readonly channel_id: string;
	readonly guild_id?: string;
	readonly message_id?: string;
	readonly correlation_id?: string;
	readonly inputs: Record<string, string>;
	readonly context?: Record<string, unknown>;
	readonly interaction_id: string;
	readonly interaction_token: string;
}

// Interfaces
export interface IDiscordClient {
	login(): Promise<void>;
	destroy(): Promise<void>;
	getClient(): Client;
	isReady(): boolean;
	onReady(callback: () => void): void;
}

export interface IMessageStateManager {
	set(correlationId: string, state: MessageState): Promise<void>;
	get(correlationId: string): Promise<MessageState | null>;
	delete(correlationId: string): Promise<boolean>;
	getByMessageId(messageId: string): Promise<string | null>;
}

export interface IDiscordEventPublisher {
	publishCommand(event: CommandEvent): Promise<void>;
	publishButton(event: ButtonEvent): Promise<void>;
	publishSelect(event: SelectEvent): Promise<void>;
	publishModal(event: ModalEvent): Promise<void>;
}

export interface IPostSendService {
	send(message: SendPostMessage): Promise<void>;
}

export interface IPostUpdateService {
	update(message: UpdatePostMessage): Promise<void>;
}

export interface IPostDeleteService {
	delete(message: DeletePostMessage): Promise<void>;
}

// Options
export interface DiscordClientOptions {
	readonly token: string;
	readonly clientId: string;
	readonly guildId?: string;
	readonly logger: ILogger;
}

export interface MessageStateManagerOptions {
	readonly redisUrl: string;
	readonly ttlSeconds: number;
	readonly logger: ILogger;
}

export interface DiscordEventPublisherOptions extends BasePublisherOptions {}

export interface PostSendServiceOptions {
	readonly discordClient: IDiscordClient;
	readonly stateManager: IMessageStateManager;
	readonly logger: ILogger;
}

export interface PostUpdateServiceOptions {
	readonly discordClient: IDiscordClient;
	readonly stateManager: IMessageStateManager;
	readonly logger: ILogger;
}

export interface PostDeleteServiceOptions {
	readonly discordClient: IDiscordClient;
	readonly stateManager: IMessageStateManager;
	readonly logger: ILogger;
}

export interface PostSendConsumerOptions extends BaseConsumerOptions {
	readonly postSendService: IPostSendService;
}

export interface PostUpdateConsumerOptions extends BaseConsumerOptions {
	readonly postUpdateService: IPostUpdateService;
}

export interface PostDeleteConsumerOptions extends BaseConsumerOptions {
	readonly postDeleteService: IPostDeleteService;
}

export interface InteractionHandlerOptions {
	readonly discordClient: IDiscordClient;
	readonly stateManager: IMessageStateManager;
	readonly publisher: IDiscordEventPublisher;
	readonly logger: ILogger;
}
