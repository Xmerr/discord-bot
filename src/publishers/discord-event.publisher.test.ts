import { beforeEach, describe, expect, it, mock } from "bun:test";
import type { ILogger } from "@xmer/consumer-shared";
import type { Channel } from "amqplib";
import type {
	ButtonEvent,
	CommandEvent,
	ModalEvent,
	SelectEvent,
} from "../types/index.js";
import { DiscordEventPublisher } from "./discord-event.publisher.js";

const mockLogger: ILogger = {
	debug: mock(() => {}),
	info: mock(() => {}),
	warn: mock(() => {}),
	error: mock(() => {}),
	child: mock(() => mockLogger),
};

function createMockChannel(): Channel {
	return {
		assertExchange: mock(() => Promise.resolve({ exchange: "discord" })),
		publish: mock(() => true),
	} as unknown as Channel;
}

describe("DiscordEventPublisher", () => {
	let channel: Channel;
	let publisher: DiscordEventPublisher;

	beforeEach(() => {
		channel = createMockChannel();
		publisher = new DiscordEventPublisher({
			channel,
			exchange: "discord",
			logger: mockLogger,
		});
	});

	describe("publishCommand", () => {
		it("should publish command event with correct routing key", async () => {
			// Arrange
			const event: CommandEvent = {
				command_name: "ping",
				user_id: "user-123",
				user_name: "testuser",
				channel_id: "ch-456",
				guild_id: "guild-789",
				options: { arg: "value" },
				interaction_id: "int-123",
				interaction_token: "token-123",
			};

			// Act
			await publisher.publishCommand(event);

			// Assert
			expect(channel.publish).toHaveBeenCalledWith(
				"discord",
				"command.ping",
				expect.any(Buffer),
				expect.objectContaining({
					persistent: true,
					contentType: "application/json",
				}),
			);
		});
	});

	describe("publishButton", () => {
		it("should publish button event with correct routing key", async () => {
			// Arrange
			const event: ButtonEvent = {
				custom_id: "approve_btn",
				user_id: "user-123",
				user_name: "testuser",
				channel_id: "ch-456",
				guild_id: "guild-789",
				message_id: "msg-123",
				correlation_id: "corr-123",
				context: { key: "value" },
				interaction_id: "int-123",
				interaction_token: "token-123",
			};

			// Act
			await publisher.publishButton(event);

			// Assert
			expect(channel.publish).toHaveBeenCalledWith(
				"discord",
				"button.approve_btn",
				expect.any(Buffer),
				expect.objectContaining({
					persistent: true,
					contentType: "application/json",
				}),
			);
		});
	});

	describe("publishSelect", () => {
		it("should publish select event with correct routing key", async () => {
			// Arrange
			const event: SelectEvent = {
				custom_id: "role_select",
				values: ["admin", "moderator"],
				user_id: "user-123",
				user_name: "testuser",
				channel_id: "ch-456",
				guild_id: "guild-789",
				message_id: "msg-123",
				correlation_id: "corr-123",
				context: { key: "value" },
				interaction_id: "int-123",
				interaction_token: "token-123",
			};

			// Act
			await publisher.publishSelect(event);

			// Assert
			expect(channel.publish).toHaveBeenCalledWith(
				"discord",
				"select.role_select",
				expect.any(Buffer),
				expect.objectContaining({
					persistent: true,
					contentType: "application/json",
				}),
			);
		});
	});

	describe("publishModal", () => {
		it("should publish modal event with correct routing key", async () => {
			// Arrange
			const event: ModalEvent = {
				custom_id: "steam_url_modal",
				user_id: "user-123",
				user_name: "testuser",
				channel_id: "ch-456",
				guild_id: "guild-789",
				message_id: "msg-123",
				correlation_id: "corr-123",
				inputs: { steam_url: "https://store.steampowered.com/app/12345" },
				context: { game_title: "Example Game" },
				interaction_id: "int-123",
				interaction_token: "token-123",
			};

			// Act
			await publisher.publishModal(event);

			// Assert
			expect(channel.publish).toHaveBeenCalledWith(
				"discord",
				"modal.steam_url_modal",
				expect.any(Buffer),
				expect.objectContaining({
					persistent: true,
					contentType: "application/json",
				}),
			);
		});
	});
});
