import {
	ConnectionManager,
	DlqHandler,
	createLogger,
} from "@xmer/consumer-shared";
import { DiscordClient } from "./bot/client.js";
import { ButtonHandler } from "./bot/handlers/button.handler.js";
import { CommandHandler } from "./bot/handlers/command.handler.js";
import { ModalHandler } from "./bot/handlers/modal.handler.js";
import { SelectHandler } from "./bot/handlers/select.handler.js";
import { Config } from "./config/index.js";
import { PostDeleteConsumer } from "./consumers/post-delete.consumer.js";
import { PostSendConsumer } from "./consumers/post-send.consumer.js";
import { PostUpdateConsumer } from "./consumers/post-update.consumer.js";
import { DiscordEventPublisher } from "./publishers/discord-event.publisher.js";
import { PostDeleteService } from "./services/post-delete.service.js";
import { PostSendService } from "./services/post-send.service.js";
import { PostUpdateService } from "./services/post-update.service.js";
import { MessageStateManager } from "./state/message-state.manager.js";

async function main(): Promise<void> {
	const config = new Config();

	const logger = createLogger({
		job: "discord-bot",
		environment: process.env.NODE_ENV ?? "production",
		level: config.logLevel as "debug" | "info" | "warn" | "error",
		loki: config.lokiHost ? { host: config.lokiHost } : undefined,
	});

	logger.info("Starting discord-bot");

	// Initialize Discord client
	const discordClient = new DiscordClient({
		token: config.discordToken,
		clientId: config.discordClientId,
		guildId: config.discordGuildId,
		logger,
	});

	// Initialize Redis state manager
	const stateManager = new MessageStateManager({
		redisUrl: config.redisUrl,
		ttlSeconds: config.messageStateTtlSeconds,
		logger,
	});

	// Connect to Discord
	await discordClient.login();

	// Wait for Discord ready
	await new Promise<void>((resolve) => {
		if (discordClient.isReady()) {
			resolve();
		} else {
			discordClient.onReady(() => resolve());
		}
	});

	// Connect to RabbitMQ
	const connectionManager = new ConnectionManager({
		url: config.rabbitmqUrl,
		logger,
	});
	await connectionManager.connect();

	const channel = connectionManager.getChannel();

	// Initialize publisher
	const discordEventPublisher = new DiscordEventPublisher({
		channel,
		exchange: config.exchangeName,
		logger,
	});

	// Register Discord interaction handlers
	const commandHandler = new CommandHandler({
		discordClient,
		stateManager,
		publisher: discordEventPublisher,
		logger,
	});
	commandHandler.register();

	const buttonHandler = new ButtonHandler({
		discordClient,
		stateManager,
		publisher: discordEventPublisher,
		logger,
	});
	buttonHandler.register();

	const selectHandler = new SelectHandler({
		discordClient,
		stateManager,
		publisher: discordEventPublisher,
		logger,
	});
	selectHandler.register();

	const modalHandler = new ModalHandler({
		discordClient,
		stateManager,
		publisher: discordEventPublisher,
		logger,
	});
	modalHandler.register();

	// Initialize services
	const postSendService = new PostSendService({
		discordClient,
		stateManager,
		logger,
	});

	const postUpdateService = new PostUpdateService({
		discordClient,
		stateManager,
		logger,
	});

	const postDeleteService = new PostDeleteService({
		discordClient,
		stateManager,
		logger,
	});

	// Initialize consumers
	const postSendDlqHandler = new DlqHandler({
		channel,
		exchange: config.exchangeName,
		queue: `${config.exchangeName}.post.send`,
		serviceName: "discord-bot",
		logger,
	});

	const postSendConsumer = new PostSendConsumer({
		channel,
		exchange: config.exchangeName,
		queue: `${config.exchangeName}.post.send`,
		routingKey: "post.send",
		dlqHandler: postSendDlqHandler,
		logger,
		postSendService,
	});

	const postUpdateDlqHandler = new DlqHandler({
		channel,
		exchange: config.exchangeName,
		queue: `${config.exchangeName}.post.update`,
		serviceName: "discord-bot",
		logger,
	});

	const postUpdateConsumer = new PostUpdateConsumer({
		channel,
		exchange: config.exchangeName,
		queue: `${config.exchangeName}.post.update`,
		routingKey: "post.update",
		dlqHandler: postUpdateDlqHandler,
		logger,
		postUpdateService,
	});

	const postDeleteDlqHandler = new DlqHandler({
		channel,
		exchange: config.exchangeName,
		queue: `${config.exchangeName}.post.delete`,
		serviceName: "discord-bot",
		logger,
	});

	const postDeleteConsumer = new PostDeleteConsumer({
		channel,
		exchange: config.exchangeName,
		queue: `${config.exchangeName}.post.delete`,
		routingKey: "post.delete",
		dlqHandler: postDeleteDlqHandler,
		logger,
		postDeleteService,
	});

	// Start consumers
	await postSendConsumer.start();
	await postUpdateConsumer.start();
	await postDeleteConsumer.start();

	logger.info("discord-bot is running");

	// Shutdown handler
	const shutdown = async (): Promise<void> => {
		logger.info("Shutting down...");

		await postSendConsumer.stop();
		await postUpdateConsumer.stop();
		await postDeleteConsumer.stop();

		await new Promise((resolve) => setTimeout(resolve, 2000));

		await connectionManager.close();
		await stateManager.disconnect();
		await discordClient.destroy();

		logger.info("Shutdown complete");
		process.exit(0);
	};

	process.on("SIGTERM", () => void shutdown());
	process.on("SIGINT", () => void shutdown());
}

main().catch((error) => {
	console.error("Fatal error:", error);
	process.exit(1);
});
