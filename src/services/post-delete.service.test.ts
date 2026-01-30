import { beforeEach, describe, expect, it, mock } from "bun:test";
import type { ILogger } from "@xmer/consumer-shared";
import { ChannelNotFoundError, StateNotFoundError } from "../errors/index.js";
import type {
	DeletePostMessage,
	IDiscordClient,
	IMessageStateManager,
	MessageState,
} from "../types/index.js";
import { PostDeleteService } from "./post-delete.service.js";

const mockLogger: ILogger = {
	debug: mock(() => {}),
	info: mock(() => {}),
	warn: mock(() => {}),
	error: mock(() => {}),
	child: mock(() => mockLogger),
};

describe("PostDeleteService", () => {
	let service: PostDeleteService;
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
	let mockMessage: { id: string; delete: ReturnType<typeof mock> };

	beforeEach(() => {
		mockMessage = {
			id: "msg-789",
			delete: mock(() => Promise.resolve()),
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

		service = new PostDeleteService({
			discordClient: mockDiscordClient,
			stateManager: mockStateManager,
			logger: mockLogger,
		});
	});

	describe("delete", () => {
		it("should delete message and state", async () => {
			// Arrange
			const state: MessageState = {
				messageId: "msg-789",
				channelId: "ch-123",
				createdAt: "2025-01-01T00:00:00.000Z",
			};
			(mockStateManager.get as ReturnType<typeof mock>).mockResolvedValueOnce(
				state,
			);

			const message: DeletePostMessage = { id: "corr-123" };

			// Act
			await service.delete(message);

			// Assert
			expect(mockMessage.delete).toHaveBeenCalled();
			expect(mockStateManager.delete).toHaveBeenCalledWith("corr-123");
		});

		it("should throw StateNotFoundError when no state exists", async () => {
			// Arrange
			const message: DeletePostMessage = { id: "corr-123" };

			// Act & Assert
			await expect(service.delete(message)).rejects.toThrow(StateNotFoundError);
		});

		it("should delete state when message already deleted in Discord", async () => {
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

			const message: DeletePostMessage = { id: "corr-123" };

			// Act
			await service.delete(message);

			// Assert
			expect(mockStateManager.delete).toHaveBeenCalledWith("corr-123");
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

			const message: DeletePostMessage = { id: "corr-123" };

			// Act & Assert
			await expect(service.delete(message)).rejects.toThrow(
				ChannelNotFoundError,
			);
		});
	});
});
