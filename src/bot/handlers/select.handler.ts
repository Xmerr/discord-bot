import type { ILogger } from "@xmer/consumer-shared";
import type { StringSelectMenuInteraction } from "discord.js";
import type {
	IDiscordClient,
	IDiscordEventPublisher,
	IMessageStateManager,
	InteractionHandlerOptions,
} from "../../types/index.js";

export class SelectHandler {
	private readonly discordClient: IDiscordClient;
	private readonly stateManager: IMessageStateManager;
	private readonly publisher: IDiscordEventPublisher;
	private readonly logger: ILogger;

	constructor(options: InteractionHandlerOptions) {
		this.discordClient = options.discordClient;
		this.stateManager = options.stateManager;
		this.publisher = options.publisher;
		this.logger = options.logger.child({ component: "SelectHandler" });
	}

	register(): void {
		const client = this.discordClient.getClient();

		client.on("interactionCreate", async (interaction) => {
			if (!interaction.isStringSelectMenu()) return;
			await this.handleSelect(interaction);
		});

		this.logger.info("Select handler registered");
	}

	private async handleSelect(
		interaction: StringSelectMenuInteraction,
	): Promise<void> {
		try {
			await interaction.deferUpdate();

			const messageId = interaction.message.id;
			const correlationId = await this.stateManager.getByMessageId(messageId);

			let context: Record<string, unknown> | undefined;
			if (correlationId) {
				const state = await this.stateManager.get(correlationId);
				context = state?.context;
			}

			await this.publisher.publishSelect({
				custom_id: interaction.customId,
				values: interaction.values,
				user_id: interaction.user.id,
				user_name: interaction.user.username,
				channel_id: interaction.channelId,
				guild_id: interaction.guildId ?? undefined,
				message_id: messageId,
				correlation_id: correlationId ?? undefined,
				context,
				interaction_id: interaction.id,
				interaction_token: interaction.token,
			});

			this.logger.debug("Select event published", {
				customId: interaction.customId,
				values: interaction.values,
				userId: interaction.user.id,
				correlationId,
			});
		} catch (error) {
			this.logger.error("Failed to handle select", {
				customId: interaction.customId,
				error: (error as Error).message,
			});
		}
	}
}
