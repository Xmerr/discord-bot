import { beforeEach, describe, expect, it, mock } from "bun:test";
import type { IDlqHandler, ILogger } from "@xmer/consumer-shared";
import type { Channel, ConsumeMessage } from "amqplib";
import type { IPostUpdateService } from "../types/index.js";
import { PostUpdateConsumer } from "./post-update.consumer.js";

const mockLogger: ILogger = {
	debug: mock(() => {}),
	info: mock(() => {}),
	warn: mock(() => {}),
	error: mock(() => {}),
	child: mock(() => mockLogger),
};

function createMockChannel(): Channel & {
	_simulateMessage: (content: Record<string, unknown>) => ConsumeMessage;
} {
	let consumeCallback: ((msg: ConsumeMessage | null) => void) | null = null;
	return {
		prefetch: mock(() => Promise.resolve()),
		assertExchange: mock(() => Promise.resolve({ exchange: "discord" })),
		assertQueue: mock(() =>
			Promise.resolve({
				queue: "discord.post.update",
				messageCount: 0,
				consumerCount: 0,
			}),
		),
		bindQueue: mock(() => Promise.resolve()),
		consume: mock(
			(_queue: string, cb: (msg: ConsumeMessage | null) => void) => {
				consumeCallback = cb;
				return Promise.resolve({ consumerTag: "tag-1" });
			},
		),
		ack: mock(() => {}),
		nack: mock(() => {}),
		cancel: mock(() => Promise.resolve()),
		publish: mock(() => true),
		_simulateMessage: (content: Record<string, unknown>) => {
			const msg = {
				content: Buffer.from(JSON.stringify(content)),
				fields: { routingKey: "post.update", deliveryTag: 1 },
				properties: { headers: {} },
			} as unknown as ConsumeMessage;
			consumeCallback?.(msg);
			return msg;
		},
	} as unknown as Channel & {
		_simulateMessage: (content: Record<string, unknown>) => ConsumeMessage;
	};
}

function createMockDlqHandler(): IDlqHandler {
	return {
		setup: mock(() => Promise.resolve()),
		handleRetryableError: mock(() => Promise.resolve()),
		handleNonRetryableError: mock(() => Promise.resolve()),
	};
}

function createMockPostUpdateService(): IPostUpdateService & {
	update: ReturnType<typeof mock>;
} {
	return {
		update: mock(() => Promise.resolve()),
	};
}

describe("PostUpdateConsumer", () => {
	let channel: ReturnType<typeof createMockChannel>;
	let dlqHandler: IDlqHandler;
	let postUpdateService: ReturnType<typeof createMockPostUpdateService>;
	let consumer: PostUpdateConsumer;

	beforeEach(() => {
		channel = createMockChannel();
		dlqHandler = createMockDlqHandler();
		postUpdateService = createMockPostUpdateService();

		consumer = new PostUpdateConsumer({
			channel: channel as unknown as Channel,
			exchange: "discord",
			queue: "discord.post.update",
			routingKey: "post.update",
			dlqHandler,
			logger: mockLogger,
			postUpdateService,
		});
	});

	it("should start and consume messages", async () => {
		// Act
		await consumer.start();

		// Assert
		expect(channel.assertExchange).toHaveBeenCalled();
		expect(channel.assertQueue).toHaveBeenCalled();
		expect(channel.bindQueue).toHaveBeenCalled();
		expect(channel.consume).toHaveBeenCalled();
	});

	it("should update message when valid", async () => {
		// Arrange
		await consumer.start();

		// Act
		channel._simulateMessage({
			id: "corr-123",
			content: "Updated content",
		});

		await new Promise((resolve) => setTimeout(resolve, 50));

		// Assert
		expect(postUpdateService.update).toHaveBeenCalledWith(
			expect.objectContaining({
				id: "corr-123",
				content: "Updated content",
			}),
		);
		expect(channel.ack).toHaveBeenCalled();
	});

	it("should send to DLQ when id is missing", async () => {
		// Arrange
		await consumer.start();

		// Act
		channel._simulateMessage({
			content: "Updated content",
		});

		await new Promise((resolve) => setTimeout(resolve, 50));

		// Assert
		expect(dlqHandler.handleNonRetryableError).toHaveBeenCalled();
	});

	it("should send to DLQ when no update fields provided", async () => {
		// Arrange
		await consumer.start();

		// Act
		channel._simulateMessage({
			id: "corr-123",
		});

		await new Promise((resolve) => setTimeout(resolve, 50));

		// Assert
		expect(dlqHandler.handleNonRetryableError).toHaveBeenCalled();
	});

	it("should accept message with only embed", async () => {
		// Arrange
		await consumer.start();

		// Act
		channel._simulateMessage({
			id: "corr-123",
			embed: { title: "Updated Title" },
		});

		await new Promise((resolve) => setTimeout(resolve, 50));

		// Assert
		expect(postUpdateService.update).toHaveBeenCalled();
		expect(channel.ack).toHaveBeenCalled();
	});

	it("should accept message with only components", async () => {
		// Arrange
		await consumer.start();

		// Act
		channel._simulateMessage({
			id: "corr-123",
			components: [{ type: 1, components: [] }],
		});

		await new Promise((resolve) => setTimeout(resolve, 50));

		// Assert
		expect(postUpdateService.update).toHaveBeenCalled();
		expect(channel.ack).toHaveBeenCalled();
	});

	it("should stop consuming on stop", async () => {
		// Arrange
		await consumer.start();

		// Act
		await consumer.stop();

		// Assert
		expect(channel.cancel).toHaveBeenCalledWith("tag-1");
	});
});
