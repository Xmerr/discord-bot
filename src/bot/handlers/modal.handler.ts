import type { ILogger } from "@xmer/consumer-shared";
import type { ModalSubmitInteraction } from "discord.js";
import type {
	IDiscordClient,
	IDiscordEventPublisher,
	IMessageStateManager,
	InteractionHandlerOptions,
} from "../../types/index.js";

export class ModalHandler {
	private readonly discordClient: IDiscordClient;
	private readonly stateManager: IMessageStateManager;
	private readonly publisher: IDiscordEventPublisher;
	private readonly logger: ILogger;

	constructor(options: InteractionHandlerOptions) {
		this.discordClient = options.discordClient;
		this.stateManager = options.stateManager;
		this.publisher = options.publisher;
		this.logger = options.logger.child({ component: "ModalHandler" });
	}

	register(): void {
		const client = this.discordClient.getClient();

		client.on("interactionCreate", async (interaction) => {
			if (!interaction.isModalSubmit()) return;
			await this.handleModal(interaction);
		});

		this.logger.info("Modal handler registered");
	}

	private async handleModal(
		interaction: ModalSubmitInteraction,
	): Promise<void> {
		try {
			await interaction.deferReply({ flags: 64 });

			const messageId = interaction.message?.id;
			let correlationId: string | undefined;
			let context: Record<string, unknown> | undefined;

			if (messageId) {
				correlationId =
					(await this.stateManager.getByMessageId(messageId)) ?? undefined;

				if (correlationId) {
					const state = await this.stateManager.get(correlationId);
					context = state?.context;
				}
			}

			const inputs = this.extractInputs(interaction);

			await this.publisher.publishModal({
				custom_id: interaction.customId,
				user_id: interaction.user.id,
				user_name: interaction.user.username,
				channel_id: interaction.channelId ?? "",
				guild_id: interaction.guildId ?? undefined,
				message_id: messageId,
				correlation_id: correlationId,
				inputs,
				context,
				interaction_id: interaction.id,
				interaction_token: interaction.token,
			});

			this.logger.debug("Modal event published", {
				customId: interaction.customId,
				userId: interaction.user.id,
				correlationId,
				inputCount: Object.keys(inputs).length,
			});
		} catch (error) {
			this.logger.error("Failed to handle modal", {
				customId: interaction.customId,
				error: (error as Error).message,
			});
		}
	}

	private extractInputs(
		interaction: ModalSubmitInteraction,
	): Record<string, string> {
		const inputs: Record<string, string> = {};

		for (const row of interaction.components) {
			if ("components" in row) {
				for (const component of row.components) {
					if (component.customId && component.value !== null) {
						inputs[component.customId] = component.value;
					}
				}
			}
		}

		return inputs;
	}
}
