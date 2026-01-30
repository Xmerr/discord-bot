import type { ILogger } from "@xmer/consumer-shared";
import {
	ActionRowBuilder,
	ButtonBuilder,
	type ButtonStyle,
	EmbedBuilder,
	type MessageCreateOptions,
	type MessageEditOptions,
	StringSelectMenuBuilder,
	type TextChannel,
} from "discord.js";
import { ChannelNotFoundError } from "../errors/index.js";
import type {
	ActionRowData,
	ButtonData,
	ComponentData,
	DiscordEmbed,
	IDiscordClient,
	IMessageStateManager,
	IPostSendService,
	PostSendServiceOptions,
	SelectMenuData,
	SendPostMessage,
} from "../types/index.js";

export class PostSendService implements IPostSendService {
	private readonly discordClient: IDiscordClient;
	private readonly stateManager: IMessageStateManager;
	private readonly logger: ILogger;

	constructor(options: PostSendServiceOptions) {
		this.discordClient = options.discordClient;
		this.stateManager = options.stateManager;
		this.logger = options.logger.child({ component: "PostSendService" });
	}

	async send(message: SendPostMessage): Promise<void> {
		const existingState = await this.stateManager.get(message.id);

		if (existingState) {
			await this.updateExistingMessage(
				message,
				existingState.messageId,
				existingState.channelId,
			);
			return;
		}

		await this.createNewMessage(message);
	}

	private async createNewMessage(message: SendPostMessage): Promise<void> {
		const channel = await this.getChannel(message.channel_id);
		const messageOptions = this.buildMessageOptions(message);

		const sentMessage = message.reply_to
			? await channel.send({
					...messageOptions,
					reply: { messageReference: message.reply_to },
				})
			: await channel.send(messageOptions);

		await this.stateManager.set(message.id, {
			messageId: sentMessage.id,
			channelId: channel.id,
			guildId: channel.guild?.id,
			createdAt: new Date().toISOString(),
			context: message.context,
		});

		this.logger.info("Message sent", {
			correlationId: message.id,
			messageId: sentMessage.id,
			channelId: channel.id,
		});
	}

	private async updateExistingMessage(
		message: SendPostMessage,
		messageId: string,
		channelId: string,
	): Promise<void> {
		const channel = await this.getChannel(channelId);
		const existingMessage = await channel.messages.fetch(messageId);
		const editOptions = this.buildEditOptions(message);

		await existingMessage.edit(editOptions);

		await this.stateManager.set(message.id, {
			messageId,
			channelId,
			guildId: channel.guild?.id,
			createdAt: new Date().toISOString(),
			context: message.context,
		});

		this.logger.info("Message updated (resend)", {
			correlationId: message.id,
			messageId,
			channelId,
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

	private buildMessageOptions(message: SendPostMessage): MessageCreateOptions {
		const options: MessageCreateOptions = {};

		if (message.content) {
			options.content = message.content;
		}

		if (message.embed) {
			options.embeds = [this.buildEmbed(message.embed)];
		}

		if (message.components) {
			options.components = message.components.map((row) =>
				this.buildActionRow(row),
			);
		}

		return options;
	}

	private buildEditOptions(message: SendPostMessage): MessageEditOptions {
		const options: MessageEditOptions = {};

		if (message.content !== undefined) {
			options.content = message.content || null;
		}

		if (message.embed) {
			options.embeds = [this.buildEmbed(message.embed)];
		} else if (message.embed === null) {
			options.embeds = [];
		}

		if (message.components) {
			options.components = message.components.map((row) =>
				this.buildActionRow(row),
			);
		} else if (message.components === null) {
			options.components = [];
		}

		return options;
	}

	private buildEmbed(embed: DiscordEmbed): EmbedBuilder {
		const builder = new EmbedBuilder();

		if (embed.title) builder.setTitle(embed.title);
		if (embed.description) builder.setDescription(embed.description);
		if (embed.color !== undefined) builder.setColor(embed.color);
		if (embed.url) builder.setURL(embed.url);
		if (embed.timestamp) builder.setTimestamp(new Date(embed.timestamp));
		if (embed.footer) builder.setFooter(embed.footer);
		if (embed.thumbnail) builder.setThumbnail(embed.thumbnail.url);
		if (embed.image) builder.setImage(embed.image.url);
		if (embed.author) builder.setAuthor(embed.author);
		if (embed.fields) builder.addFields(embed.fields);

		return builder;
	}

	private buildActionRow(
		row: ActionRowData,
	): ActionRowBuilder<ButtonBuilder | StringSelectMenuBuilder> {
		const actionRow = new ActionRowBuilder<
			ButtonBuilder | StringSelectMenuBuilder
		>();

		for (const component of row.components) {
			if (component.type === 2) {
				actionRow.addComponents(this.buildButton(component as ButtonData));
			} else if (component.type === 3) {
				actionRow.addComponents(
					this.buildSelectMenu(component as SelectMenuData),
				);
			}
		}

		return actionRow;
	}

	private buildButton(button: ButtonData): ButtonBuilder {
		const builder = new ButtonBuilder();

		builder.setStyle(button.style as ButtonStyle);

		if (button.label) builder.setLabel(button.label);
		if (button.emoji) builder.setEmoji(button.emoji);
		if (button.custom_id) builder.setCustomId(button.custom_id);
		if (button.url) builder.setURL(button.url);
		if (button.disabled) builder.setDisabled(button.disabled);

		return builder;
	}

	private buildSelectMenu(menu: SelectMenuData): StringSelectMenuBuilder {
		const builder = new StringSelectMenuBuilder();

		builder.setCustomId(menu.custom_id);
		builder.addOptions(menu.options);

		if (menu.placeholder) builder.setPlaceholder(menu.placeholder);
		if (menu.min_values !== undefined) builder.setMinValues(menu.min_values);
		if (menu.max_values !== undefined) builder.setMaxValues(menu.max_values);
		if (menu.disabled) builder.setDisabled(menu.disabled);

		return builder;
	}
}
