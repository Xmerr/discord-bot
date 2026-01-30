import { describe, expect, it } from "bun:test";
import {
	ChannelNotFoundError,
	DiscordError,
	MessageNotFoundError,
	StateNotFoundError,
} from "./index.js";

describe("DiscordError", () => {
	it("should create error with message and code", () => {
		// Arrange & Act
		const error = new DiscordError("Test error", "ERR_TEST");

		// Assert
		expect(error.message).toBe("Test error");
		expect(error.code).toBe("ERR_TEST");
		expect(error.name).toBe("DiscordError");
		expect(error.context).toBeUndefined();
	});

	it("should create error with context", () => {
		// Arrange & Act
		const error = new DiscordError("Test error", "ERR_TEST", { key: "value" });

		// Assert
		expect(error.context).toEqual({ key: "value" });
	});

	it("should be instance of Error", () => {
		// Arrange & Act
		const error = new DiscordError("Test error", "ERR_TEST");

		// Assert
		expect(error).toBeInstanceOf(Error);
	});
});

describe("MessageNotFoundError", () => {
	it("should create error with message and code", () => {
		// Arrange & Act
		const error = new MessageNotFoundError("Message not found", "ERR_MSG_404");

		// Assert
		expect(error.message).toBe("Message not found");
		expect(error.code).toBe("ERR_MSG_404");
		expect(error.name).toBe("MessageNotFoundError");
	});

	it("should create error with context", () => {
		// Arrange & Act
		const error = new MessageNotFoundError("Message not found", "ERR_MSG_404", {
			messageId: "123",
		});

		// Assert
		expect(error.context).toEqual({ messageId: "123" });
	});
});

describe("StateNotFoundError", () => {
	it("should create error with message and code", () => {
		// Arrange & Act
		const error = new StateNotFoundError("State not found", "ERR_STATE_404");

		// Assert
		expect(error.message).toBe("State not found");
		expect(error.code).toBe("ERR_STATE_404");
		expect(error.name).toBe("StateNotFoundError");
	});

	it("should create error with context", () => {
		// Arrange & Act
		const error = new StateNotFoundError("State not found", "ERR_STATE_404", {
			correlationId: "abc",
		});

		// Assert
		expect(error.context).toEqual({ correlationId: "abc" });
	});
});

describe("ChannelNotFoundError", () => {
	it("should create error with message and code", () => {
		// Arrange & Act
		const error = new ChannelNotFoundError("Channel not found", "ERR_CH_404");

		// Assert
		expect(error.message).toBe("Channel not found");
		expect(error.code).toBe("ERR_CH_404");
		expect(error.name).toBe("ChannelNotFoundError");
	});

	it("should create error with context", () => {
		// Arrange & Act
		const error = new ChannelNotFoundError("Channel not found", "ERR_CH_404", {
			channelId: "456",
		});

		// Assert
		expect(error.context).toEqual({ channelId: "456" });
	});
});
