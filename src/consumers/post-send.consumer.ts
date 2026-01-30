import { BaseConsumer, NonRetryableError } from "@xmer/consumer-shared";
import type { ConsumeMessage } from "amqplib";
import type {
	IPostSendService,
	PostSendConsumerOptions,
	SendPostMessage,
} from "../types/index.js";

export class PostSendConsumer extends BaseConsumer {
	private readonly postSendService: IPostSendService;

	constructor(options: PostSendConsumerOptions) {
		super(options);
		this.postSendService = options.postSendService;
	}

	protected async processMessage(
		content: Record<string, unknown>,
		_message: ConsumeMessage,
	): Promise<void> {
		const sendMessage = this.validateMessage(content);
		await this.postSendService.send(sendMessage);
	}

	private validateMessage(content: Record<string, unknown>): SendPostMessage {
		if (typeof content.id !== "string" || content.id.length === 0) {
			throw new NonRetryableError(
				"Invalid or missing id field",
				"ERR_INVALID_MESSAGE",
				{ id: content.id },
			);
		}

		if (
			typeof content.channel_id !== "string" ||
			content.channel_id.length === 0
		) {
			throw new NonRetryableError(
				"Invalid or missing channel_id field",
				"ERR_INVALID_MESSAGE",
				{ channel_id: content.channel_id },
			);
		}

		if (
			!content.content &&
			!content.embed &&
			(!content.components ||
				(Array.isArray(content.components) && content.components.length === 0))
		) {
			throw new NonRetryableError(
				"Message must have content, embed, or components",
				"ERR_INVALID_MESSAGE",
				{ content },
			);
		}

		return content as unknown as SendPostMessage;
	}
}
