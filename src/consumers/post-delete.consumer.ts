import { BaseConsumer, NonRetryableError } from "@xmer/consumer-shared";
import type { ConsumeMessage } from "amqplib";
import type {
	DeletePostMessage,
	IPostDeleteService,
	PostDeleteConsumerOptions,
} from "../types/index.js";

export class PostDeleteConsumer extends BaseConsumer {
	private readonly postDeleteService: IPostDeleteService;

	constructor(options: PostDeleteConsumerOptions) {
		super(options);
		this.postDeleteService = options.postDeleteService;
	}

	protected async processMessage(
		content: Record<string, unknown>,
		_message: ConsumeMessage,
	): Promise<void> {
		const deleteMessage = this.validateMessage(content);
		await this.postDeleteService.delete(deleteMessage);
	}

	private validateMessage(content: Record<string, unknown>): DeletePostMessage {
		if (typeof content.id !== "string" || content.id.length === 0) {
			throw new NonRetryableError(
				"Invalid or missing id field",
				"ERR_INVALID_MESSAGE",
				{ id: content.id },
			);
		}

		return content as unknown as DeletePostMessage;
	}
}
