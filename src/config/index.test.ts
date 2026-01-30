import { describe, expect, it } from "bun:test";
import { ConfigurationError } from "@xmer/consumer-shared";
import { Config } from "./index.js";

describe("Config", () => {
	const validEnv = {
		RABBITMQ_URL: "amqp://localhost:5672",
		DISCORD_TOKEN: "test-token",
		DISCORD_CLIENT_ID: "123456789",
	};

	it("should load required environment variables", () => {
		// Arrange & Act
		const config = new Config(validEnv);

		// Assert
		expect(config.rabbitmqUrl).toBe("amqp://localhost:5672");
		expect(config.discordToken).toBe("test-token");
		expect(config.discordClientId).toBe("123456789");
	});

	it("should use default values for optional variables", () => {
		// Arrange & Act
		const config = new Config(validEnv);

		// Assert
		expect(config.discordGuildId).toBeUndefined();
		expect(config.redisUrl).toBe("redis://redis:6379");
		expect(config.exchangeName).toBe("discord");
		expect(config.messageStateTtlSeconds).toBe(604800);
		expect(config.lokiHost).toBeUndefined();
		expect(config.logLevel).toBe("info");
	});

	it("should override default values with provided env vars", () => {
		// Arrange
		const env = {
			...validEnv,
			DISCORD_GUILD_ID: "guild-123",
			REDIS_URL: "redis://custom:6379",
			EXCHANGE_NAME: "custom-exchange",
			MESSAGE_STATE_TTL_SECONDS: "3600",
			LOKI_HOST: "http://loki:3100",
			LOG_LEVEL: "debug",
		};

		// Act
		const config = new Config(env);

		// Assert
		expect(config.discordGuildId).toBe("guild-123");
		expect(config.redisUrl).toBe("redis://custom:6379");
		expect(config.exchangeName).toBe("custom-exchange");
		expect(config.messageStateTtlSeconds).toBe(3600);
		expect(config.lokiHost).toBe("http://loki:3100");
		expect(config.logLevel).toBe("debug");
	});

	it("should throw ConfigurationError when RABBITMQ_URL is missing", () => {
		// Arrange
		const env = {
			DISCORD_TOKEN: "test-token",
			DISCORD_CLIENT_ID: "123456789",
		};

		// Act & Assert
		expect(() => new Config(env)).toThrow(ConfigurationError);
		expect(() => new Config(env)).toThrow(
			"Missing required environment variable: RABBITMQ_URL",
		);
	});

	it("should throw ConfigurationError when DISCORD_TOKEN is missing", () => {
		// Arrange
		const env = {
			RABBITMQ_URL: "amqp://localhost:5672",
			DISCORD_CLIENT_ID: "123456789",
		};

		// Act & Assert
		expect(() => new Config(env)).toThrow(ConfigurationError);
		expect(() => new Config(env)).toThrow(
			"Missing required environment variable: DISCORD_TOKEN",
		);
	});

	it("should throw ConfigurationError when DISCORD_CLIENT_ID is missing", () => {
		// Arrange
		const env = {
			RABBITMQ_URL: "amqp://localhost:5672",
			DISCORD_TOKEN: "test-token",
		};

		// Act & Assert
		expect(() => new Config(env)).toThrow(ConfigurationError);
		expect(() => new Config(env)).toThrow(
			"Missing required environment variable: DISCORD_CLIENT_ID",
		);
	});

	it("should use default when MESSAGE_STATE_TTL_SECONDS is invalid", () => {
		// Arrange
		const env = {
			...validEnv,
			MESSAGE_STATE_TTL_SECONDS: "invalid",
		};

		// Act
		const config = new Config(env);

		// Assert
		expect(config.messageStateTtlSeconds).toBe(604800);
	});
});
