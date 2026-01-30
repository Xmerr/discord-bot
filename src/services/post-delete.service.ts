import type { ILogger } from "@xmer/consumer-shared";
import type { Message, TextChannel } from "discord.js";
import {
	ChannelNotFoundError,
	MessageNotFoundError,
	StateNotFoundError,
} from "../errors/index.js";
import type {
	DeletePostMessage,
	IDiscordClient,
	IMessageStateManager,
	IPostDeleteService,
	PostDeleteServiceOptions,
} from "../types/index.js";

export class PostDeleteService implements IPostDeleteService {
	private readonly discordClient: IDiscordClient;
	private readonly stateManager: IMessageStateManager;
	private readonly logger: ILogger;

	constructor(options: PostDeleteServiceOptions) {
		this.discordClient = options.discordClient;
		this.stateManager = options.stateManager;
		this.logger = options.logger.child({ component: "PostDeleteService" });
	}

	async delete(message: DeletePostMessage): Promise<void> {
		const state = await this.stateManager.get(message.id);

		if (!state) {
			throw new StateNotFoundError(
				`No state found for correlation ID: ${message.id}`,
				"ERR_STATE_NOT_FOUND",
				{ correlationId: message.id },
			);
		}

		const channel = await this.getChannel(state.channelId);

		let discordMessage: Message;
		try {
			discordMessage = await channel.messages.fetch(state.messageId);
		} catch {
			this.logger.warn("Message already deleted or not found", {
				correlationId: message.id,
				messageId: state.messageId,
			});
			await this.stateManager.delete(message.id);
			return;
		}

		await discordMessage.delete();
		await this.stateManager.delete(message.id);

		this.logger.info("Message deleted", {
			correlationId: message.id,
			messageId: state.messageId,
			channelId: state.channelId,
		});
	}

	private async getChannel(channelId: string): Promise<TextChannel> {
		const client = this.discordClient.getClient();
		const channel = await client.channels.fetch(channelId);

		if (!channel || !channel.isTextBased() || channel.isDMBased()) {
			throw new ChannelNotFoundError(
				`Channel not found or not a text channel: ${channelId}`,
				"ERR_CHANNEL_NOT_FOUND",
				{ channelId },
			);
		}

		return channel as TextChannel;
	}
}
