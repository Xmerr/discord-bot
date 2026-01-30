import { beforeEach, describe, expect, it, mock } from "bun:test";
import type { IDlqHandler, ILogger } from "@xmer/consumer-shared";
import type { Channel, ConsumeMessage } from "amqplib";
import type { IPostSendService } from "../types/index.js";
import { PostSendConsumer } from "./post-send.consumer.js";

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
				queue: "discord.post.send",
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
				fields: { routingKey: "post.send", deliveryTag: 1 },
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

function createMockPostSendService(): IPostSendService & {
	send: ReturnType<typeof mock>;
} {
	return {
		send: mock(() => Promise.resolve()),
	};
}

describe("PostSendConsumer", () => {
	let channel: ReturnType<typeof createMockChannel>;
	let dlqHandler: IDlqHandler;
	let postSendService: ReturnType<typeof createMockPostSendService>;
	let consumer: PostSendConsumer;

	beforeEach(() => {
		channel = createMockChannel();
		dlqHandler = createMockDlqHandler();
		postSendService = createMockPostSendService();

		consumer = new PostSendConsumer({
			channel: channel as unknown as Channel,
			exchange: "discord",
			queue: "discord.post.send",
			routingKey: "post.send",
			dlqHandler,
			logger: mockLogger,
			postSendService,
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

	it("should send message when valid", async () => {
		// Arrange
		await consumer.start();

		// Act
		channel._simulateMessage({
			id: "corr-123",
			channel_id: "ch-456",
			content: "Hello world",
		});

		await new Promise((resolve) => setTimeout(resolve, 50));

		// Assert
		expect(postSendService.send).toHaveBeenCalledWith(
			expect.objectContaining({
				id: "corr-123",
				channel_id: "ch-456",
				content: "Hello world",
			}),
		);
		expect(channel.ack).toHaveBeenCalled();
	});

	it("should send to DLQ when id is missing", async () => {
		// Arrange
		await consumer.start();

		// Act
		channel._simulateMessage({
			channel_id: "ch-456",
			content: "Hello world",
		});

		await new Promise((resolve) => setTimeout(resolve, 50));

		// Assert
		expect(dlqHandler.handleNonRetryableError).toHaveBeenCalled();
	});

	it("should send to DLQ when channel_id is missing", async () => {
		// Arrange
		await consumer.start();

		// Act
		channel._simulateMessage({
			id: "corr-123",
			content: "Hello world",
		});

		await new Promise((resolve) => setTimeout(resolve, 50));

		// Assert
		expect(dlqHandler.handleNonRetryableError).toHaveBeenCalled();
	});

	it("should send to DLQ when no content, embed, or components", async () => {
		// Arrange
		await consumer.start();

		// Act
		channel._simulateMessage({
			id: "corr-123",
			channel_id: "ch-456",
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
			channel_id: "ch-456",
			embed: { title: "Test" },
		});

		await new Promise((resolve) => setTimeout(resolve, 50));

		// Assert
		expect(postSendService.send).toHaveBeenCalled();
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
