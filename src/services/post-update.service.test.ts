import { beforeEach, describe, expect, it, mock } from "bun:test";
import type { ILogger } from "@xmer/consumer-shared";
import {
	ChannelNotFoundError,
	MessageNotFoundError,
	StateNotFoundError,
} from "../errors/index.js";
import type {
	IDiscordClient,
	IMessageStateManager,
	MessageState,
	UpdatePostMessage,
} from "../types/index.js";
import { PostUpdateService } from "./post-update.service.js";

const mockLogger: ILogger = {
	debug: mock(() => {}),
	info: mock(() => {}),
	warn: mock(() => {}),
	error: mock(() => {}),
	child: mock(() => mockLogger),
};

describe("PostUpdateService", () => {
	let service: PostUpdateService;
	let mockDiscordClient: IDiscordClient;
	let mockStateManager: IMessageStateManager;
	let mockChannel: {
		id: string;
		guild: { id: string };
		isTextBased: () => boolean;
		isDMBased: () => boolean;
		messages: { fetch: ReturnType<typeof mock> };
	};
	let mockClient: { channels: { fetch: ReturnType<typeof mock> } };
	let mockMessage: { id: string; edit: ReturnType<typeof mock> };

	beforeEach(() => {
		mockMessage = {
			id: "msg-789",
			edit: mock(() => Promise.resolve()),
		};

		mockChannel = {
			id: "ch-123",
			guild: { id: "guild-456" },
			isTextBased: () => true,
			isDMBased: () => false,
			messages: {
				fetch: mock(() => Promise.resolve(mockMessage)),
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

		service = new PostUpdateService({
			discordClient: mockDiscordClient,
			stateManager: mockStateManager,
			logger: mockLogger,
		});
	});

	describe("update", () => {
		it("should update message content", async () => {
			// Arrange
			const state: MessageState = {
				messageId: "msg-789",
				channelId: "ch-123",
				createdAt: "2025-01-01T00:00:00.000Z",
			};
			(mockStateManager.get as ReturnType<typeof mock>).mockResolvedValueOnce(
				state,
			);

			const message: UpdatePostMessage = {
				id: "corr-123",
				content: "Updated content",
			};

			// Act
			await service.update(message);

			// Assert
			expect(mockMessage.edit).toHaveBeenCalledWith({
				content: "Updated content",
			});
		});

		it("should throw StateNotFoundError when no state exists", async () => {
			// Arrange
			const message: UpdatePostMessage = {
				id: "corr-123",
				content: "Updated content",
			};

			// Act & Assert
			await expect(service.update(message)).rejects.toThrow(StateNotFoundError);
		});

		it("should throw MessageNotFoundError when message not found in Discord", async () => {
			// Arrange
			const state: MessageState = {
				messageId: "msg-789",
				channelId: "ch-123",
				createdAt: "2025-01-01T00:00:00.000Z",
			};
			(mockStateManager.get as ReturnType<typeof mock>).mockResolvedValueOnce(
				state,
			);
			mockChannel.messages.fetch.mockRejectedValueOnce(
				new Error("Unknown Message"),
			);

			const message: UpdatePostMessage = {
				id: "corr-123",
				content: "Updated content",
			};

			// Act & Assert
			await expect(service.update(message)).rejects.toThrow(
				MessageNotFoundError,
			);
		});

		it("should throw ChannelNotFoundError when channel not found", async () => {
			// Arrange
			const state: MessageState = {
				messageId: "msg-789",
				channelId: "ch-invalid",
				createdAt: "2025-01-01T00:00:00.000Z",
			};
			(mockStateManager.get as ReturnType<typeof mock>).mockResolvedValueOnce(
				state,
			);
			mockClient.channels.fetch.mockResolvedValueOnce(null);

			const message: UpdatePostMessage = {
				id: "corr-123",
				content: "Updated content",
			};

			// Act & Assert
			await expect(service.update(message)).rejects.toThrow(
				ChannelNotFoundError,
			);
		});

		it("should update message with embed", async () => {
			// Arrange
			const state: MessageState = {
				messageId: "msg-789",
				channelId: "ch-123",
				createdAt: "2025-01-01T00:00:00.000Z",
			};
			(mockStateManager.get as ReturnType<typeof mock>).mockResolvedValueOnce(
				state,
			);

			const message: UpdatePostMessage = {
				id: "corr-123",
				embed: {
					title: "Updated Title",
					description: "Updated Description",
				},
			};

			// Act
			await service.update(message);

			// Assert
			expect(mockMessage.edit).toHaveBeenCalledWith(
				expect.objectContaining({
					embeds: expect.any(Array),
				}),
			);
		});
	});
});
