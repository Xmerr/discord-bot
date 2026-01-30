import type { ILogger } from "@xmer/consumer-shared";
import {
	ActionRowBuilder,
	ButtonBuilder,
	type ButtonStyle,
	EmbedBuilder,
	type Message,
	type MessageEditOptions,
	StringSelectMenuBuilder,
	type TextChannel,
} from "discord.js";
import {
	ChannelNotFoundError,
	MessageNotFoundError,
	StateNotFoundError,
} from "../errors/index.js";
import type {
	ActionRowData,
	ButtonData,
	DiscordEmbed,
	IDiscordClient,
	IMessageStateManager,
	IPostUpdateService,
	PostUpdateServiceOptions,
	SelectMenuData,
	UpdatePostMessage,
} from "../types/index.js";

export class PostUpdateService implements IPostUpdateService {
	private readonly discordClient: IDiscordClient;
	private readonly stateManager: IMessageStateManager;
	private readonly logger: ILogger;

	constructor(options: PostUpdateServiceOptions) {
		this.discordClient = options.discordClient;
		this.stateManager = options.stateManager;
		this.logger = options.logger.child({ component: "PostUpdateService" });
	}

	async update(message: UpdatePostMessage): Promise<void> {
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
			throw new MessageNotFoundError(
				`Message not found: ${state.messageId}`,
				"ERR_MESSAGE_NOT_FOUND",
				{ messageId: state.messageId, channelId: state.channelId },
			);
		}

		const editOptions = this.buildEditOptions(message);
		await discordMessage.edit(editOptions);

		this.logger.info("Message updated", {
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

	private buildEditOptions(message: UpdatePostMessage): MessageEditOptions {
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
