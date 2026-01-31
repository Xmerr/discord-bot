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
		const routingKey = `command.${event.command_name}`;
		await this.publish(routingKey, event as unknown as Record<string, unknown>);
	}

	async publishButton(event: ButtonEvent): Promise<void> {
		const routingKey = `button.${event.custom_id}`;
		await this.publish(routingKey, event as unknown as Record<string, unknown>);
	}

	async publishSelect(event: SelectEvent): Promise<void> {
		const routingKey = `select.${event.custom_id}`;
		await this.publish(routingKey, event as unknown as Record<string, unknown>);
	}

	async publishModal(event: ModalEvent): Promise<void> {
		const routingKey = `modal.${event.custom_id}`;
		await this.publish(routingKey, event as unknown as Record<string, unknown>);
	}
}
