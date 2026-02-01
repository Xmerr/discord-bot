import type { ILogger } from "@xmer/consumer-shared";
import type { ChatInputCommandInteraction } from "discord.js";
import type {
	IDiscordClient,
	IDiscordEventPublisher,
	InteractionHandlerOptions,
} from "../../types/index.js";

export class CommandHandler {
	private readonly discordClient: IDiscordClient;
	private readonly publisher: IDiscordEventPublisher;
	private readonly logger: ILogger;

	constructor(options: InteractionHandlerOptions) {
		this.discordClient = options.discordClient;
		this.publisher = options.publisher;
		this.logger = options.logger.child({ component: "CommandHandler" });
	}

	register(): void {
		const client = this.discordClient.getClient();

		client.on("interactionCreate", async (interaction) => {
			if (!interaction.isChatInputCommand()) return;
			await this.handleCommand(interaction);
		});

		this.logger.info("Command handler registered");
	}

	private async handleCommand(
		interaction: ChatInputCommandInteraction,
	): Promise<void> {
		try {
			await interaction.deferReply();

			const options: Record<string, unknown> = {};
			for (const option of interaction.options.data) {
				options[option.name] = option.value;
			}

			await this.publisher.publishCommand({
				command_name: interaction.commandName,
				user_id: interaction.user.id,
				user_name: interaction.user.username,
				channel_id: interaction.channelId,
				guild_id: interaction.guildId ?? undefined,
				options,
				interaction_id: interaction.id,
				interaction_token: interaction.token,
			});

			this.logger.debug("Command event published", {
				command: interaction.commandName,
				userId: interaction.user.id,
			});
		} catch (error) {
			this.logger.error("Failed to handle command", {
				command: interaction.commandName,
				error: (error as Error).message,
			});
		}
	}
}
