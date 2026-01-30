import { BaseConsumer, NonRetryableError } from "@xmer/consumer-shared";
import type { ConsumeMessage } from "amqplib";
import type {
	IPostUpdateService,
	PostUpdateConsumerOptions,
	UpdatePostMessage,
} from "../types/index.js";

export class PostUpdateConsumer extends BaseConsumer {
	private readonly postUpdateService: IPostUpdateService;

	constructor(options: PostUpdateConsumerOptions) {
		super(options);
		this.postUpdateService = options.postUpdateService;
	}

	protected async processMessage(
		content: Record<string, unknown>,
		_message: ConsumeMessage,
	): Promise<void> {
		const updateMessage = this.validateMessage(content);
		await this.postUpdateService.update(updateMessage);
	}

	private validateMessage(content: Record<string, unknown>): UpdatePostMessage {
		if (typeof content.id !== "string" || content.id.length === 0) {
			throw new NonRetryableError(
				"Invalid or missing id field",
				"ERR_INVALID_MESSAGE",
				{ id: content.id },
			);
		}

		if (
			content.content === undefined &&
			content.embed === undefined &&
			content.components === undefined
		) {
			throw new NonRetryableError(
				"Update message must have at least one of: content, embed, components",
				"ERR_INVALID_MESSAGE",
				{ content },
			);
		}

		return content as unknown as UpdatePostMessage;
	}
}
