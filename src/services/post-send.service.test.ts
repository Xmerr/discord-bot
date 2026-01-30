import { beforeEach, describe, expect, it, mock } from "bun:test";
import type { ILogger } from "@xmer/consumer-shared";
import { ChannelNotFoundError } from "../errors/index.js";
import type {
	IDiscordClient,
	IMessageStateManager,
	MessageState,
	SendPostMessage,
} from "../types/index.js";
import { PostSendService } from "./post-send.service.js";

const mockLogger: ILogger = {
	debug: mock(() => {}),
	info: mock(() => {}),
	warn: mock(() => {}),
	error: mock(() => {}),
	child: mock(() => mockLogger),
};

describe("PostSendService", () => {
	let service: PostSendService;
	let mockDiscordClient: IDiscordClient;
	let mockStateManager: IMessageStateManager;
	let mockChannel: {
		id: string;
		guild: { id: string };
		isTextBased: () => boolean;
		isDMBased: () => boolean;
		send: ReturnType<typeof mock>;
		messages: { fetch: ReturnType<typeof mock> };
	};
	let mockClient: { channels: { fetch: ReturnType<typeof mock> } };

	beforeEach(() => {
		mockChannel = {
			id: "ch-123",
			guild: { id: "guild-456" },
			isTextBased: () => true,
			isDMBased: () => false,
			send: mock(() =>
				Promise.resolve({ id: "msg-789", edit: mock(() => Promise.resolve()) }),
			),
			messages: {
				fetch: mock(() =>
					Promise.resolve({
						id: "msg-789",
						edit: mock(() => Promise.resolve()),
					}),
				),
			},
		};

		mockClient = {
			channels: {
				fetch: mock(() => Promise.resolve(mockChannel)),
			},
		};

		mockDiscordClient = {
			login: mock(() => Promise.resolve()),
			destroy: mock(() => Promise.resolve()),
			getClient: mock(() => mockClient as unknown),
			isReady: mock(() => true),
			onReady: mock(() => {}),
		} as unknown as IDiscordClient;

		mockStateManager = {
			set: mock(() => Promise.resolve()),
			get: mock(() => Promise.resolve(null)),
			delete: mock(() => Promise.resolve(true)),
			getByMessageId: mock(() => Promise.resolve(null)),
		};

		service = new PostSendService({
			discordClient: mockDiscordClient,
			stateManager: mockStateManager,
			logger: mockLogger,
		});
	});

	describe("send", () => {
		it("should create new message when no existing state", async () => {
			// Arrange
			const message: SendPostMessage = {
				id: "corr-123",
				channel_id: "ch-123",
				content: "Hello world",
			};

			// Act
			await service.send(message);

			// Assert
			expect(mockChannel.send).toHaveBeenCalledWith({ content: "Hello world" });
			expect(mockStateManager.set).toHaveBeenCalledWith(
				"corr-123",
				expect.objectContaining({
					messageId: "msg-789",
					channelId: "ch-123",
				}),
			);
		});

		it("should update existing message when state exists", async () => {
			// Arrange
			const existingState: MessageState = {
				messageId: "msg-existing",
				channelId: "ch-123",
				createdAt: "2025-01-01T00:00:00.000Z",
			};
			(mockStateManager.get as ReturnType<typeof mock>).mockResolvedValueOnce(
				existingState,
			);

			const mockExistingMessage = {
				id: "msg-existing",
				edit: mock(() => Promise.resolve()),
			};
			mockChannel.messages.fetch.mockResolvedValueOnce(mockExistingMessage);

			const message: SendPostMessage = {
				id: "corr-123",
				channel_id: "ch-123",
				content: "Updated content",
			};

			// Act
			await service.send(message);

			// Assert
			expect(mockChannel.send).not.toHaveBeenCalled();
			expect(mockExistingMessage.edit).toHaveBeenCalled();
		});

		it("should send with reply_to when specified", async () => {
			// Arrange
			const message: SendPostMessage = {
				id: "corr-123",
				channel_id: "ch-123",
				content: "Reply message",
				reply_to: "original-msg-123",
			};

			// Act
			await service.send(message);

			// Assert
			expect(mockChannel.send).toHaveBeenCalledWith({
				content: "Reply message",
				reply: { messageReference: "original-msg-123" },
			});
		});

		it("should throw ChannelNotFoundError when channel not found", async () => {
			// Arrange
			mockClient.channels.fetch.mockResolvedValueOnce(null);

			const message: SendPostMessage = {
				id: "corr-123",
				channel_id: "invalid-ch",
				content: "Hello",
			};

			// Act & Assert
			await expect(service.send(message)).rejects.toThrow(ChannelNotFoundError);
		});

		it("should send message with embed", async () => {
			// Arrange
			const message: SendPostMessage = {
				id: "corr-123",
				channel_id: "ch-123",
				embed: {
					title: "Test Title",
					description: "Test Description",
					color: 0x00ff00,
				},
			};

			// Act
			await service.send(message);

			// Assert
			expect(mockChannel.send).toHaveBeenCalledWith(
				expect.objectContaining({
					embeds: expect.any(Array),
				}),
			);
		});

		it("should store context in state", async () => {
			// Arrange
			const message: SendPostMessage = {
				id: "corr-123",
				channel_id: "ch-123",
				content: "Hello",
				context: { key: "value" },
			};

			// Act
			await service.send(message);

			// Assert
			expect(mockStateManager.set).toHaveBeenCalledWith(
				"corr-123",
				expect.objectContaining({
					context: { key: "value" },
				}),
			);
		});

		it("should send message with button components", async () => {
			// Arrange
			const message: SendPostMessage = {
				id: "corr-123",
				channel_id: "ch-123",
				content: "Click a button",
				components: [
					{
						type: 1,
						components: [
							{
								type: 2,
								style: 1,
								label: "Click Me",
								custom_id: "btn_click",
								emoji: { name: "👍" },
								disabled: false,
							},
						],
					},
				],
			};

			// Act
			await service.send(message);

			// Assert
			expect(mockChannel.send).toHaveBeenCalledWith(
				expect.objectContaining({
					content: "Click a button",
					components: expect.any(Array),
				}),
			);
		});

		it("should send message with select menu components", async () => {
			// Arrange
			const message: SendPostMessage = {
				id: "corr-123",
				channel_id: "ch-123",
				content: "Select an option",
				components: [
					{
						type: 1,
						components: [
							{
								type: 3,
								custom_id: "select_role",
								placeholder: "Choose a role",
								min_values: 1,
								max_values: 2,
								disabled: false,
								options: [
									{
										label: "Admin",
										value: "admin",
										description: "Full access",
									},
									{ label: "User", value: "user" },
								],
							},
						],
					},
				],
			};

			// Act
			await service.send(message);

			// Assert
			expect(mockChannel.send).toHaveBeenCalledWith(
				expect.objectContaining({
					content: "Select an option",
					components: expect.any(Array),
				}),
			);
		});

		it("should send message with full embed options", async () => {
			// Arrange
			const message: SendPostMessage = {
				id: "corr-123",
				channel_id: "ch-123",
				embed: {
					title: "Full Embed",
					description: "Description",
					color: 0xff0000,
					url: "https://example.com",
					timestamp: "2025-01-01T00:00:00.000Z",
					footer: { text: "Footer text" },
					thumbnail: { url: "https://example.com/thumb.png" },
					image: { url: "https://example.com/image.png" },
					author: { name: "Author" },
					fields: [{ name: "Field 1", value: "Value 1", inline: true }],
				},
			};

			// Act
			await service.send(message);

			// Assert
			expect(mockChannel.send).toHaveBeenCalledWith(
				expect.objectContaining({
					embeds: expect.any(Array),
				}),
			);
		});

		it("should send message with link button", async () => {
			// Arrange
			const message: SendPostMessage = {
				id: "corr-123",
				channel_id: "ch-123",
				content: "Visit link",
				components: [
					{
						type: 1,
						components: [
							{
								type: 2,
								style: 5,
								label: "Visit",
								url: "https://example.com",
							},
						],
					},
				],
			};

			// Act
			await service.send(message);

			// Assert
			expect(mockChannel.send).toHaveBeenCalled();
		});
	});
});
