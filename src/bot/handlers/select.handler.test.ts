import { beforeEach, describe, expect, it, mock } from "bun:test";
import type { ILogger } from "@xmer/consumer-shared";
import type {
	IDiscordClient,
	IDiscordEventPublisher,
	IMessageStateManager,
	MessageState,
} from "../../types/index.js";
import { SelectHandler } from "./select.handler.js";

const mockLogger: ILogger = {
	debug: mock(() => {}),
	info: mock(() => {}),
	warn: mock(() => {}),
	error: mock(() => {}),
	child: mock(() => mockLogger),
};

describe("SelectHandler", () => {
	let handler: SelectHandler;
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
		};

		handler = new SelectHandler({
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

	describe("handleSelect", () => {
		it("should defer update and publish select event with correlation_id and context", async () => {
			// Arrange
			handler.register();

			const state: MessageState = {
				messageId: "msg-123",
				channelId: "ch-456",
				createdAt: "2025-01-01T00:00:00.000Z",
				context: { key: "value" },
			};

			(
				mockStateManager.getByMessageId as ReturnType<typeof mock>
			).mockResolvedValueOnce("corr-123");
			(mockStateManager.get as ReturnType<typeof mock>).mockResolvedValueOnce(
				state,
			);

			const mockDeferUpdate = mock(() => Promise.resolve());
			const mockInteraction = {
				isStringSelectMenu: () => true,
				customId: "role_select",
				values: ["admin", "moderator"],
				user: { id: "user-123", username: "testuser" },
				channelId: "ch-456",
				guildId: "guild-789",
				message: { id: "msg-123" },
				id: "int-123",
				token: "token-123",
				deferUpdate: mockDeferUpdate,
			};

			// Act
			await interactionHandler(mockInteraction);

			// Assert
			expect(mockDeferUpdate).toHaveBeenCalled();
			expect(mockPublisher.publishSelect).toHaveBeenCalledWith({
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
			});
		});

		it("should publish select event without correlation_id when not found", async () => {
			// Arrange
			handler.register();

			const mockInteraction = {
				isStringSelectMenu: () => true,
				customId: "role_select",
				values: ["guest"],
				user: { id: "user-123", username: "testuser" },
				channelId: "ch-456",
				guildId: null,
				message: { id: "msg-123" },
				id: "int-123",
				token: "token-123",
				deferUpdate: mock(() => Promise.resolve()),
			};

			// Act
			await interactionHandler(mockInteraction);

			// Assert
			expect(mockPublisher.publishSelect).toHaveBeenCalledWith(
				expect.objectContaining({
					correlation_id: undefined,
					context: undefined,
					guild_id: undefined,
				}),
			);
		});

		it("should ignore non-select interactions", async () => {
			// Arrange
			handler.register();

			const mockInteraction = {
				isStringSelectMenu: () => false,
			};

			// Act
			await interactionHandler(mockInteraction);

			// Assert
			expect(mockPublisher.publishSelect).not.toHaveBeenCalled();
		});
	});
});
