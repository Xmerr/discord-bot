import { beforeEach, describe, expect, it, mock } from "bun:test";
import type { IDlqHandler, ILogger } from "@xmer/consumer-shared";
import type { Channel, ConsumeMessage } from "amqplib";
import type { IPostDeleteService } from "../types/index.js";
import { PostDeleteConsumer } from "./post-delete.consumer.js";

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
				queue: "discord.post.delete",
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
				fields: { routingKey: "post.delete", deliveryTag: 1 },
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

function createMockPostDeleteService(): IPostDeleteService & {
	delete: ReturnType<typeof mock>;
} {
	return {
		delete: mock(() => Promise.resolve()),
	};
}

describe("PostDeleteConsumer", () => {
	let channel: ReturnType<typeof createMockChannel>;
	let dlqHandler: IDlqHandler;
	let postDeleteService: ReturnType<typeof createMockPostDeleteService>;
	let consumer: PostDeleteConsumer;

	beforeEach(() => {
		channel = createMockChannel();
		dlqHandler = createMockDlqHandler();
		postDeleteService = createMockPostDeleteService();

		consumer = new PostDeleteConsumer({
			channel: channel as unknown as Channel,
			exchange: "discord",
			queue: "discord.post.delete",
			routingKey: "post.delete",
			dlqHandler,
			logger: mockLogger,
			postDeleteService,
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

	it("should delete message when valid", async () => {
		// Arrange
		await consumer.start();

		// Act
		channel._simulateMessage({
			id: "corr-123",
		});

		await new Promise((resolve) => setTimeout(resolve, 50));

		// Assert
		expect(postDeleteService.delete).toHaveBeenCalledWith(
			expect.objectContaining({
				id: "corr-123",
			}),
		);
		expect(channel.ack).toHaveBeenCalled();
	});

	it("should send to DLQ when id is missing", async () => {
		// Arrange
		await consumer.start();

		// Act
		channel._simulateMessage({});

		await new Promise((resolve) => setTimeout(resolve, 50));

		// Assert
		expect(dlqHandler.handleNonRetryableError).toHaveBeenCalled();
	});

	it("should send to DLQ when id is empty string", async () => {
		// Arrange
		await consumer.start();

		// Act
		channel._simulateMessage({
			id: "",
		});

		await new Promise((resolve) => setTimeout(resolve, 50));

		// Assert
		expect(dlqHandler.handleNonRetryableError).toHaveBeenCalled();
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
