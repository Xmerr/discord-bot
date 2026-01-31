# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

Bidirectional Discord-RabbitMQ gateway service. Consumes RabbitMQ messages to send/update/delete Discord messages, and publishes Discord interactions (slash commands, buttons, select menus) to RabbitMQ for processing by other services.

Uses [`@xmer/consumer-shared`](../consumer-shared/) for RabbitMQ connection management, base consumer/publisher abstractions, DLQ retry logic, logging, and common error classes.

## Commands

```bash
bun install              # Install dependencies
bun run build            # Compile TypeScript to dist/
bun run lint             # Run Biome linter/formatter
bun run lint:fix         # Auto-fix lint issues
bun test                 # Run all tests
bun run test:coverage    # Run tests with coverage (95% threshold)
bun run start            # Run service (requires .env file)
```

Run a single test file:
```bash
bun test src/config/index.test.ts
```

## Architecture

```
Message Flow:

Inbound (RabbitMQ -> Discord):
discord.post.send   ─────▶ PostSendConsumer   ─────▶ Discord channel
discord.post.update ─────▶ PostUpdateConsumer ─────▶ Discord message edit
discord.post.delete ─────▶ PostDeleteConsumer ─────▶ Discord message delete

Outbound (Discord -> RabbitMQ):
Slash command ─────▶ CommandHandler ─────▶ interaction.command
Button click  ─────▶ ButtonHandler  ─────▶ interaction.button
Select menu   ─────▶ SelectHandler  ─────▶ interaction.select
Modal submit  ─────▶ ModalHandler   ─────▶ interaction.modal

State (Redis):
correlation_id ↔ message_id mapping for updates and context retrieval
```

### Key Components

- **`src/index.ts`**: Service orchestration. Wires together all dependencies, initializes Discord client, connects to RabbitMQ and Redis, registers interaction handlers, starts consumers, and handles graceful shutdown.

- **`src/bot/client.ts`**: Discord.js Client wrapper. Handles login, ready state tracking, and destroy.

- **`src/state/message-state.manager.ts`**: Redis state manager. Stores correlation_id → message state mapping with reverse lookup (message_id → correlation_id). Uses Redis pipelines for atomic operations.

- **`src/consumers/`**: RabbitMQ consumers extending `BaseConsumer`. Validate messages and delegate to services.
  - `post-send.consumer.ts` - Handles `post.send` messages
  - `post-update.consumer.ts` - Handles `post.update` messages
  - `post-delete.consumer.ts` - Handles `post.delete` messages

- **`src/services/`**: Business logic for Discord operations.
  - `post-send.service.ts` - Creates or updates Discord messages, implements update-on-resend
  - `post-update.service.ts` - Updates existing Discord messages by correlation ID
  - `post-delete.service.ts` - Deletes Discord messages by correlation ID

- **`src/bot/handlers/`**: Discord interaction handlers. Listen for events and publish to RabbitMQ.
  - `command.handler.ts` - Slash command interactions
  - `button.handler.ts` - Button click interactions
  - `select.handler.ts` - Select menu interactions
  - `modal.handler.ts` - Modal submit interactions

- **`src/publishers/discord-event.publisher.ts`**: Publishes Discord events to RabbitMQ with static routing keys: `interaction.command`, `interaction.button`, `interaction.select`, `interaction.modal`.

- **`src/config/index.ts`**: Environment variable parsing with validation.

### Update-on-Resend Logic

When `PostSendService.send()` receives a message:
1. Check Redis for existing state with the given `id`
2. If exists → edit the existing Discord message instead of creating new
3. If not exists → create new message and store state

This allows services to use the same correlation ID to update a message without tracking Discord message IDs.

## RabbitMQ Topology

| Resource | Name |
|----------|------|
| Exchange | `discord` (topic, durable) |
| Queue | `discord.post.send` (durable) |
| Queue | `discord.post.update` (durable) |
| Queue | `discord.post.delete` (durable) |
| DLQ exchange | `discord.dlq` (topic, durable) |
| Delay exchange | `discord.delay` (x-delayed-message) |
| DLQ alert routing key | `notifications.dlq.discord-bot` |

## Redis Schema

```
Key:     discord-bot:messages:{correlation_id}
Value:   { messageId, channelId, guildId?, createdAt, context? }
TTL:     MESSAGE_STATE_TTL_SECONDS (default 7 days)

Reverse: discord-bot:reverse:{message_id} → correlation_id
TTL:     MESSAGE_STATE_TTL_SECONDS (default 7 days)
```

## Message Contracts

### Inbound: `post.send`

```json
{
  "id": "correlation-123",
  "channel_id": "123456789",
  "content": "Hello world",
  "embed": { "title": "...", "description": "..." },
  "components": [{ "type": 1, "components": [...] }],
  "reply_to": "message-id",
  "context": { "arbitrary": "data" }
}
```

- `id` (required): Correlation ID for state tracking
- `channel_id` (required): Discord channel ID
- `content`/`embed`/`components`: At least one required

### Outbound: `interaction.button`

```json
{
  "custom_id": "approve_btn",
  "user_id": "user-123",
  "user_name": "testuser",
  "channel_id": "ch-456",
  "guild_id": "guild-789",
  "message_id": "msg-123",
  "correlation_id": "correlation-123",
  "context": { "workflow_id": "abc" },
  "interaction_id": "int-123",
  "interaction_token": "token-for-15min"
}
```

The `interaction_token` is valid for 15 minutes and can be used for deferred responses. The interaction is automatically acknowledged via `deferUpdate()` before publishing.

### Outbound: `interaction.modal`

```json
{
  "custom_id": "steam_url_modal",
  "user_id": "user-123",
  "user_name": "testuser",
  "channel_id": "ch-456",
  "guild_id": "guild-789",
  "message_id": "msg-123",
  "correlation_id": "correlation-123",
  "inputs": {
    "steam_url": "https://store.steampowered.com/app/12345"
  },
  "context": { "game_title": "Example Game" },
  "interaction_id": "int-123",
  "interaction_token": "token-for-15min"
}
```

- `inputs`: Key-value pairs of all text input fields from the modal
- `message_id` and `correlation_id` are present only if the modal was triggered from a tracked message
- The interaction is automatically acknowledged via `deferReply({ ephemeral: true })` before publishing

## Environment Variables

Required: `RABBITMQ_URL`, `DISCORD_TOKEN`, `DISCORD_CLIENT_ID`

Optional: `DISCORD_GUILD_ID`, `REDIS_URL` (default: `redis://redis:6379`), `EXCHANGE_NAME` (default: `discord`), `MESSAGE_STATE_TTL_SECONDS` (default: `604800`), `LOKI_HOST`, `LOG_LEVEL` (default: `info`)

## Docker Setup

The container requires:
- Redis instance for state management
- Network access to RabbitMQ and Discord API
- Environment variables for credentials

Uses `microservices` external network in compose.yml.

## Testing

Tests use Bun's test runner with the arrange-act-assert pattern. All external dependencies (Discord.js, Redis, RabbitMQ) are mocked at the module level.

```typescript
import { describe, it, expect, mock, beforeEach } from "bun:test";
```

## Error Handling

Custom errors in `src/errors/index.ts`:
- `DiscordError` - General Discord API errors
- `MessageNotFoundError` - Discord message not found
- `StateNotFoundError` - Redis state not found for correlation ID
- `ChannelNotFoundError` - Discord channel not found or invalid type

Uses `NonRetryableError` from `@xmer/consumer-shared` for validation failures in consumers.
