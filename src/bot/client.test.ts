import { beforeEach, describe, expect, it, mock } from "bun:test";
import type { ILogger } from "@xmer/consumer-shared";
import { DiscordClient } from "./client.js";

const mockLogger: ILogger = {
	debug: mock(() => {}),
	info: mock(() => {}),
	warn: mock(() => {}),
	error: mock(() => {}),
	child: mock(() => mockLogger),
};

// Mock discord.js Client
const mockDiscordClient = {
	login: mock(() => Promise.resolve("token")),
	destroy: mock(() => Promise.resolve()),
	user: { tag: "TestBot#1234" },
	guilds: { cache: { size: 5 } },
	once: mock(() => {}),
	on: mock(() => {}),
};

mock.module("discord.js", () => ({
	Client: class {
		login = mockDiscordClient.login;
		destroy = mockDiscordClient.destroy;
		user = mockDiscordClient.user;
		guilds = mockDiscordClient.guilds;
		once = mockDiscordClient.once;
		on = mockDiscordClient.on;
	},
	GatewayIntentBits: {
		Guilds: 1,
		GuildMessages: 512,
	},
}));

describe("DiscordClient", () => {
	let client: DiscordClient;

	beforeEach(() => {
		mockDiscordClient.login.mockClear();
		mockDiscordClient.destroy.mockClear();
		mockDiscordClient.once.mockClear();
		mockDiscordClient.on.mockClear();

		client = new DiscordClient({
			token: "test-token",
			clientId: "test-client-id",
			logger: mockLogger,
		});
	});

	describe("login", () => {
		it("should login to Discord", async () => {
			// Act
			await client.login();

			// Assert
			expect(mockDiscordClient.login).toHaveBeenCalledWith("test-token");
		});
	});

	describe("destroy", () => {
		it("should destroy the Discord client", async () => {
			// Arrange
			await client.login();

			// Act
			await client.destroy();

			// Assert
			expect(mockDiscordClient.destroy).toHaveBeenCalled();
		});

		it("should set ready to false", async () => {
			// Arrange
			await client.login();

			// Act
			await client.destroy();

			// Assert
			expect(client.isReady()).toBe(false);
		});
	});

	describe("getClient", () => {
		it("should return the Discord.js client", () => {
			// Act
			const discordClient = client.getClient();

			// Assert
			expect(discordClient).toBeDefined();
		});
	});

	describe("isReady", () => {
		it("should return false initially", () => {
			// Assert
			expect(client.isReady()).toBe(false);
		});
	});

	describe("onReady", () => {
		it("should register ready callback", () => {
			// Arrange
			const callback = mock(() => {});

			// Act
			client.onReady(callback);

			// Assert - callback should not be called immediately since not ready
			expect(callback).not.toHaveBeenCalled();
		});
	});

	describe("event handlers", () => {
		it("should register ready event handler", () => {
			// Assert
			expect(mockDiscordClient.once).toHaveBeenCalledWith(
				"ready",
				expect.any(Function),
			);
		});

		it("should register error event handler", () => {
			// Assert
			expect(mockDiscordClient.on).toHaveBeenCalledWith(
				"error",
				expect.any(Function),
			);
		});

		it("should register warn event handler", () => {
			// Assert
			expect(mockDiscordClient.on).toHaveBeenCalledWith(
				"warn",
				expect.any(Function),
			);
		});
	});
});
