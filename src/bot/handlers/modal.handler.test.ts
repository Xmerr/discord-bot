import { beforeEach, describe, expect, it, mock } from "bun:test";
import type { ILogger } from "@xmer/consumer-shared";
import type {
	IDiscordClient,
	IDiscordEventPublisher,
	IMessageStateManager,
	MessageState,
} from "../../types/index.js";
import { ModalHandler } from "./modal.handler.js";

const mockLogger: ILogger = {
	debug: mock(() => {}),
	info: mock(() => {}),
	warn: mock(() => {}),
	error: mock(() => {}),
	child: mock(() => mockLogger),
};

describe("ModalHandler", () => {
	let handler: ModalHandler;
	let mockDiscordClient: IDiscordClient;
	let mockStateManager: IMessageStateManager;
	let mockPublisher: IDiscordEventPublisher;
	let interactionHandler: (interaction: unknown) => Promise<void>;

	beforeEach(() => {
		const mockClient = {
			on: mock((event: string, cb: (interaction: unknown) => Promise<void>) => {
				if (event === "interactionCreate") {
					interactionHandler = cb;
				}
			}),
		};

		mockDiscordClient = {
			login: mock(() => Promise.resolve()),
			destroy: mock(() => Promise.resolve()),
			getClient: mock(() => mockClient),
			isReady: mock(() => true),
			onReady: mock(() => {}),
		} as unknown as IDiscordClient;

		mockStateManager = {
			set: mock(() => Promise.resolve()),
			get: mock(() => Promise.resolve(null)),
			delete: mock(() => Promise.resolve(true)),
			getByMessageId: mock(() => Promise.resolve(null)),
		};

		mockPublisher = {
			publishCommand: mock(() => Promise.resolve()),
			publishButton: mock(() => Promise.resolve()),
			publishSelect: mock(() => Promise.resolve()),
			publishModal: mock(() => Promise.resolve()),
		};

		handler = new ModalHandler({
			discordClient: mockDiscordClient,
			stateManager: mockStateManager,
			publisher: mockPublisher,
			logger: mockLogger,
		});
	});

	describe("register", () => {
		it("should register interactionCreate listener", () => {
			// Act
			handler.register();

			// Assert
			const client = mockDiscordClient.getClient();
			expect(client.on).toHaveBeenCalledWith(
				"interactionCreate",
				expect.any(Function),
			);
		});
	});

	describe("handleModal", () => {
		it("should defer reply ephemeral and publish modal event with correlation_id and context", async () => {
			// Arrange
			handler.register();

			const state: MessageState = {
				messageId: "msg-123",
				channelId: "ch-456",
				createdAt: "2025-01-01T00:00:00.000Z",
				context: { workflow_id: "abc" },
			};

			(
				mockStateManager.getByMessageId as ReturnType<typeof mock>
			).mockResolvedValueOnce("corr-123");
			(mockStateManager.get as ReturnType<typeof mock>).mockResolvedValueOnce(
				state,
			);

			const mockDeferReply = mock(() => Promise.resolve());
			const mockInteraction = {
				isModalSubmit: () => true,
				customId: "steam_url_modal",
				user: { id: "user-123", username: "testuser" },
				channelId: "ch-456",
				guildId: "guild-789",
				message: { id: "msg-123" },
				id: "int-123",
				token: "token-123",
				components: [
					{
						components: [
							{
								customId: "steam_url",
								value: "https://store.steampowered.com/app/12345",
							},
						],
					},
				],
				deferReply: mockDeferReply,
			};

			// Act
			await interactionHandler(mockInteraction);

			// Assert
			expect(mockDeferReply).toHaveBeenCalledWith({ flags: 64 });
			expect(mockPublisher.publishModal).toHaveBeenCalledWith({
				custom_id: "steam_url_modal",
				user_id: "user-123",
				user_name: "testuser",
				channel_id: "ch-456",
				guild_id: "guild-789",
				message_id: "msg-123",
				correlation_id: "corr-123",
				inputs: { steam_url: "https://store.steampowered.com/app/12345" },
				context: { workflow_id: "abc" },
				interaction_id: "int-123",
				interaction_token: "token-123",
			});
		});

		it("should publish modal event without correlation_id when message not found", async () => {
			// Arrange
			handler.register();

			const mockInteraction = {
				isModalSubmit: () => true,
				customId: "feedback_modal",
				user: { id: "user-123", username: "testuser" },
				channelId: "ch-456",
				guildId: "guild-789",
				message: { id: "msg-123" },
				id: "int-123",
				token: "token-123",
				components: [
					{
						components: [{ customId: "feedback", value: "Great service!" }],
					},
				],
				deferReply: mock(() => Promise.resolve()),
			};

			// Act
			await interactionHandler(mockInteraction);

			// Assert
			expect(mockPublisher.publishModal).toHaveBeenCalledWith(
				expect.objectContaining({
					correlation_id: undefined,
					context: undefined,
					inputs: { feedback: "Great service!" },
				}),
			);
		});

		it("should handle modal without message context", async () => {
			// Arrange
			handler.register();

			const mockInteraction = {
				isModalSubmit: () => true,
				customId: "quick_modal",
				user: { id: "user-123", username: "testuser" },
				channelId: "ch-456",
				guildId: "guild-789",
				message: undefined,
				id: "int-123",
				token: "token-123",
				components: [
					{
						components: [{ customId: "input_field", value: "some value" }],
					},
				],
				deferReply: mock(() => Promise.resolve()),
			};

			// Act
			await interactionHandler(mockInteraction);

			// Assert
			expect(mockPublisher.publishModal).toHaveBeenCalledWith(
				expect.objectContaining({
					message_id: undefined,
					correlation_id: undefined,
					context: undefined,
				}),
			);
			expect(mockStateManager.getByMessageId).not.toHaveBeenCalled();
		});

		it("should extract multiple inputs from modal", async () => {
			// Arrange
			handler.register();

			const mockInteraction = {
				isModalSubmit: () => true,
				customId: "multi_input_modal",
				user: { id: "user-123", username: "testuser" },
				channelId: "ch-456",
				guildId: null,
				message: undefined,
				id: "int-123",
				token: "token-123",
				components: [
					{
						components: [{ customId: "field1", value: "value1" }],
					},
					{
						components: [{ customId: "field2", value: "value2" }],
					},
					{
						components: [{ customId: "field3", value: "value3" }],
					},
				],
				deferReply: mock(() => Promise.resolve()),
			};

			// Act
			await interactionHandler(mockInteraction);

			// Assert
			expect(mockPublisher.publishModal).toHaveBeenCalledWith(
				expect.objectContaining({
					inputs: {
						field1: "value1",
						field2: "value2",
						field3: "value3",
					},
					guild_id: undefined,
				}),
			);
		});

		it("should ignore non-modal interactions", async () => {
			// Arrange
			handler.register();

			const mockInteraction = {
				isModalSubmit: () => false,
			};

			// Act
			await interactionHandler(mockInteraction);

			// Assert
			expect(mockPublisher.publishModal).not.toHaveBeenCalled();
		});

		it("should handle null channelId gracefully", async () => {
			// Arrange
			handler.register();

			const mockInteraction = {
				isModalSubmit: () => true,
				customId: "test_modal",
				user: { id: "user-123", username: "testuser" },
				channelId: null,
				guildId: null,
				message: undefined,
				id: "int-123",
				token: "token-123",
				components: [],
				deferReply: mock(() => Promise.resolve()),
			};

			// Act
			await interactionHandler(mockInteraction);

			// Assert
			expect(mockPublisher.publishModal).toHaveBeenCalledWith(
				expect.objectContaining({
					channel_id: "",
				}),
			);
		});

		it("should skip inputs with null value", async () => {
			// Arrange
			handler.register();

			const mockInteraction = {
				isModalSubmit: () => true,
				customId: "test_modal",
				user: { id: "user-123", username: "testuser" },
				channelId: "ch-456",
				guildId: null,
				message: undefined,
				id: "int-123",
				token: "token-123",
				components: [
					{
						components: [
							{ customId: "filled", value: "has value" },
							{ customId: "empty", value: null },
						],
					},
				],
				deferReply: mock(() => Promise.resolve()),
			};

			// Act
			await interactionHandler(mockInteraction);

			// Assert
			expect(mockPublisher.publishModal).toHaveBeenCalledWith(
				expect.objectContaining({
					inputs: { filled: "has value" },
				}),
			);
		});

		it("should log error when publisher fails", async () => {
			// Arrange
			handler.register();

			(
				mockPublisher.publishModal as ReturnType<typeof mock>
			).mockRejectedValueOnce(new Error("Publish failed"));

			const mockInteraction = {
				isModalSubmit: () => true,
				customId: "test_modal",
				user: { id: "user-123", username: "testuser" },
				channelId: "ch-456",
				guildId: null,
				message: undefined,
				id: "int-123",
				token: "token-123",
				components: [],
				deferReply: mock(() => Promise.resolve()),
			};

			// Act
			await interactionHandler(mockInteraction);

			// Assert
			expect(mockLogger.error).toHaveBeenCalledWith("Failed to handle modal", {
				customId: "test_modal",
				error: "Publish failed",
			});
		});
	});
});
