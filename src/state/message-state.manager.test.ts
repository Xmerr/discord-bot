import { beforeEach, describe, expect, it, mock } from "bun:test";
import type { ILogger } from "@xmer/consumer-shared";
import type { MessageState } from "../types/index.js";
import { MessageStateManager } from "./message-state.manager.js";

const mockLogger: ILogger = {
	debug: mock(() => {}),
	info: mock(() => {}),
	warn: mock(() => {}),
	error: mock(() => {}),
	child: mock(() => mockLogger),
};

const mockPipeline = {
	setex: mock(() => mockPipeline),
	del: mock(() => mockPipeline),
	exec: mock(() => Promise.resolve([])),
};

const mockRedis = {
	get: mock(() => Promise.resolve(null)),
	setex: mock(() => Promise.resolve("OK")),
	del: mock(() => Promise.resolve(1)),
	pipeline: mock(() => mockPipeline),
	quit: mock(() => Promise.resolve("OK")),
	on: mock(() => {}),
};

mock.module("ioredis", () => ({
	Redis: class {
		get = mockRedis.get;
		setex = mockRedis.setex;
		del = mockRedis.del;
		pipeline = mockRedis.pipeline;
		quit = mockRedis.quit;
		on = mockRedis.on;
	},
}));

describe("MessageStateManager", () => {
	let manager: MessageStateManager;
	const testState: MessageState = {
		messageId: "msg-123",
		channelId: "ch-456",
		guildId: "guild-789",
		createdAt: "2025-01-01T00:00:00.000Z",
		context: { key: "value" },
	};

	beforeEach(() => {
		mockRedis.get.mockClear();
		mockPipeline.setex.mockClear();
		mockPipeline.del.mockClear();
		mockPipeline.exec.mockClear();
		mockRedis.pipeline.mockClear();
		mockRedis.quit.mockClear();

		manager = new MessageStateManager({
			redisUrl: "redis://localhost:6379",
			ttlSeconds: 604800,
			logger: mockLogger,
		});
	});

	describe("set", () => {
		it("should save state with TTL", async () => {
			// Act
			await manager.set("corr-123", testState);

			// Assert
			expect(mockRedis.pipeline).toHaveBeenCalled();
			expect(mockPipeline.setex).toHaveBeenCalledWith(
				"discord-bot:messages:corr-123",
				604800,
				JSON.stringify(testState),
			);
			expect(mockPipeline.setex).toHaveBeenCalledWith(
				"discord-bot:reverse:msg-123",
				604800,
				"corr-123",
			);
			expect(mockPipeline.exec).toHaveBeenCalled();
		});
	});

	describe("get", () => {
		it("should return state when found", async () => {
			// Arrange
			mockRedis.get.mockResolvedValueOnce(JSON.stringify(testState));

			// Act
			const result = await manager.get("corr-123");

			// Assert
			expect(mockRedis.get).toHaveBeenCalledWith(
				"discord-bot:messages:corr-123",
			);
			expect(result).toEqual(testState);
		});

		it("should return null when not found", async () => {
			// Arrange
			mockRedis.get.mockResolvedValueOnce(null);

			// Act
			const result = await manager.get("corr-123");

			// Assert
			expect(result).toBeNull();
		});
	});

	describe("delete", () => {
		it("should delete state and reverse mapping", async () => {
			// Arrange
			mockRedis.get.mockResolvedValueOnce(JSON.stringify(testState));

			// Act
			const result = await manager.delete("corr-123");

			// Assert
			expect(result).toBe(true);
			expect(mockPipeline.del).toHaveBeenCalledWith(
				"discord-bot:messages:corr-123",
			);
			expect(mockPipeline.del).toHaveBeenCalledWith(
				"discord-bot:reverse:msg-123",
			);
		});

		it("should return false when state not found", async () => {
			// Arrange
			mockRedis.get.mockResolvedValueOnce(null);

			// Act
			const result = await manager.delete("corr-123");

			// Assert
			expect(result).toBe(false);
		});
	});

	describe("getByMessageId", () => {
		it("should return correlation ID when found", async () => {
			// Arrange
			mockRedis.get.mockResolvedValueOnce("corr-123");

			// Act
			const result = await manager.getByMessageId("msg-123");

			// Assert
			expect(mockRedis.get).toHaveBeenCalledWith("discord-bot:reverse:msg-123");
			expect(result).toBe("corr-123");
		});

		it("should return null when not found", async () => {
			// Arrange
			mockRedis.get.mockResolvedValueOnce(null);

			// Act
			const result = await manager.getByMessageId("msg-123");

			// Assert
			expect(result).toBeNull();
		});
	});

	describe("disconnect", () => {
		it("should quit Redis connection", async () => {
			// Act
			await manager.disconnect();

			// Assert
			expect(mockRedis.quit).toHaveBeenCalled();
		});
	});
});
