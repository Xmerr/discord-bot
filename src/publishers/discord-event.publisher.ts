import { BasePublisher } from "@xmer/consumer-shared";
import type {
	ButtonEvent,
	CommandEvent,
	DiscordEventPublisherOptions,
	IDiscordEventPublisher,
	ModalEvent,
	SelectEvent,
} from "../types/index.js";

export class DiscordEventPublisher
	extends BasePublisher
	implements IDiscordEventPublisher
{
	async publishCommand(event: CommandEvent): Promise<void> {
		await this.publish(
			"interaction.command",
			event as unknown as Record<string, unknown>,
		);
	}

	async publishButton(event: ButtonEvent): Promise<void> {
		await this.publish(
			"interaction.button",
			event as unknown as Record<string, unknown>,
		);
	}

	async publishSelect(event: SelectEvent): Promise<void> {
		await this.publish(
			"interaction.select",
			event as unknown as Record<string, unknown>,
		);
	}

	async publishModal(event: ModalEvent): Promise<void> {
		await this.publish(
			"interaction.modal",
			event as unknown as Record<string, unknown>,
		);
	}
}
