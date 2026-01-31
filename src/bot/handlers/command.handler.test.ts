import { beforeEach, describe, expect, it, mock } from "bun:test";
import type { ILogger } from "@xmer/consumer-shared";
import type {
	IDiscordClient,
	IDiscordEventPublisher,
	IMessageStateManager,
} from "../../types/index.js";
import { CommandHandler } from "./command.handler.js";

const mockLogger: ILogger = {
	debug: mock(() => {}),
	info: mock(() => {}),
	warn: mock(() => {}),
	error: mock(() => {}),
	child: mock(() => mockLogger),
};

describe("CommandHandler", () => {
	let handler: CommandHandler;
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

		handler = new CommandHandler({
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

	describe("handleCommand", () => {
		it("should defer reply and publish command event", async () => {
			// Arrange
			handler.register();

			const mockDeferReply = mock(() => Promise.resolve());
			const mockInteraction = {
				isChatInputCommand: () => true,
				commandName: "ping",
				user: { id: "user-123", username: "testuser" },
				channelId: "ch-456",
				guildId: "guild-789",
				id: "int-123",
				token: "token-123",
				options: {
					data: [{ name: "arg1", value: "value1" }],
				},
				deferReply: mockDeferReply,
			};

			// Act
			await interactionHandler(mockInteraction);

			// Assert
			expect(mockDeferReply).toHaveBeenCalled();
			expect(mockPublisher.publishCommand).toHaveBeenCalledWith({
				command_name: "ping",
				user_id: "user-123",
				user_name: "testuser",
				channel_id: "ch-456",
				guild_id: "guild-789",
				options: { arg1: "value1" },
				interaction_id: "int-123",
				interaction_token: "token-123",
			});
		});

		it("should handle command without guild_id", async () => {
			// Arrange
			handler.register();

			const mockInteraction = {
				isChatInputCommand: () => true,
				commandName: "help",
				user: { id: "user-123", username: "testuser" },
				channelId: "ch-456",
				guildId: null,
				id: "int-123",
				token: "token-123",
				options: { data: [] },
				deferReply: mock(() => Promise.resolve()),
			};

			// Act
			await interactionHandler(mockInteraction);

			// Assert
			expect(mockPublisher.publishCommand).toHaveBeenCalledWith(
				expect.objectContaining({
					guild_id: undefined,
				}),
			);
		});

		it("should ignore non-command interactions", async () => {
			// Arrange
			handler.register();

			const mockInteraction = {
				isChatInputCommand: () => false,
			};

			// Act
			await interactionHandler(mockInteraction);

			// Assert
			expect(mockPublisher.publishCommand).not.toHaveBeenCalled();
		});
	});
});
