# Discord Bot

Bidirectional Discord-RabbitMQ gateway that enables sending, updating, and deleting Discord messages via RabbitMQ, and publishes Discord interactions (commands, buttons, select menus) back to RabbitMQ for processing by other services.

## Links

- [GitHub](https://github.com/Xmerr/discord-bot)
- [Docker Hub](https://hub.docker.com/r/xmer/discord-bot)

## Features

- **Inbound**: Consume RabbitMQ messages to send/update/delete Discord messages
- **Outbound**: Publish Discord slash commands, button clicks, and select menu choices to RabbitMQ
- **State Management**: Redis-backed correlation ID mapping for message updates and context passing
- **Update-on-Resend**: Sending a message with the same ID updates the existing message

## How to Run

### Local Development

1. Copy the example environment file:
   ```bash
   cp .env.example .env
   ```

2. Fill in the required values in `.env`

3. Install dependencies and start:
   ```bash
   bun install
   bun run start
   ```

### Docker

```bash
docker run -d \
  --name discord-bot \
  -e RABBITMQ_URL=amqp://user:pass@host:5672 \
  -e DISCORD_TOKEN=your-bot-token \
  -e DISCORD_CLIENT_ID=your-client-id \
  -e REDIS_URL=redis://redis:6379 \
  xmer/discord-bot:latest
```

### Docker Compose

```yaml
services:
  discord-bot:
    image: xmer/discord-bot:latest
    container_name: discord-bot
    restart: unless-stopped
    environment:
      - RABBITMQ_URL=amqp://user:pass@host:5672
      - DISCORD_TOKEN=your-bot-token
      - DISCORD_CLIENT_ID=your-client-id
      - REDIS_URL=redis://redis:6379
    depends_on:
      - redis

  redis:
    image: redis:7-alpine
    container_name: discord-bot-redis
    restart: unless-stopped
    volumes:
      - redis-data:/data

volumes:
  redis-data:
```

## Environment Variables

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `RABBITMQ_URL` | Yes | - | AMQP connection URI |
| `DISCORD_TOKEN` | Yes | - | Discord bot token |
| `DISCORD_CLIENT_ID` | Yes | - | Discord application client ID |
| `DISCORD_GUILD_ID` | No | - | Dev guild for instant command updates |
| `REDIS_URL` | No | `redis://redis:6379` | Redis connection URI |
| `EXCHANGE_NAME` | No | `discord` | RabbitMQ exchange name |
| `MESSAGE_STATE_TTL_SECONDS` | No | `604800` | Redis TTL (7 days) |
| `LOKI_HOST` | No | - | Grafana Loki endpoint |
| `LOG_LEVEL` | No | `info` | Log level (debug, info, warn, error) |

## RabbitMQ Topology

**Exchange:** `discord` (topic, durable)

### Consumed Queues (Inbound)

| Queue | Routing Key | Purpose |
|-------|-------------|---------|
| `discord.post.send` | `post.send` | Send new messages or update existing |
| `discord.post.update` | `post.update` | Update existing messages |
| `discord.post.delete` | `post.delete` | Delete messages |

### Published Events (Outbound)

| Routing Key Pattern | Purpose |
|---------------------|---------|
| `command.{name}` | Slash command executed |
| `button.{custom_id}` | Button clicked |
| `select.{custom_id}` | Select menu choice made |

## Message Contracts

### SendPostMessage (Inbound)

```json
{
  "id": "correlation-123",
  "channel_id": "123456789",
  "content": "Hello world",
  "embed": {
    "title": "Notification",
    "description": "Something happened",
    "color": 65280
  },
  "components": [{
    "type": 1,
    "components": [{
      "type": 2,
      "style": 1,
      "label": "Approve",
      "custom_id": "approve_btn"
    }]
  }],
  "reply_to": "original-message-id",
  "context": { "workflow_id": "abc" }
}
```

- `id` (required): Correlation ID for tracking and updates
- `channel_id` (required): Discord channel ID
- `content`: Text content
- `embed`: Discord embed object
- `components`: Action rows with buttons/selects
- `reply_to`: Message ID to reply to
- `context`: Arbitrary data stored in Redis, returned with button/select events

### UpdatePostMessage (Inbound)

```json
{
  "id": "correlation-123",
  "content": "Updated content",
  "embed": { "title": "Updated" },
  "components": []
}
```

### DeletePostMessage (Inbound)

```json
{
  "id": "correlation-123"
}
```

### ButtonEvent (Outbound)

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
  "interaction_token": "token-for-deferred-response"
}
```

### SelectEvent (Outbound)

```json
{
  "custom_id": "role_select",
  "values": ["admin", "moderator"],
  "user_id": "user-123",
  "user_name": "testuser",
  "channel_id": "ch-456",
  "guild_id": "guild-789",
  "message_id": "msg-123",
  "correlation_id": "correlation-123",
  "context": { "workflow_id": "abc" },
  "interaction_id": "int-123",
  "interaction_token": "token-for-deferred-response"
}
```

### CommandEvent (Outbound)

```json
{
  "command_name": "ping",
  "user_id": "user-123",
  "user_name": "testuser",
  "channel_id": "ch-456",
  "guild_id": "guild-789",
  "options": { "target": "api" },
  "interaction_id": "int-123",
  "interaction_token": "token-for-deferred-response"
}
```

## Redis Schema

```
Key:     discord-bot:messages:{correlation_id}
Value:   { messageId, channelId, guildId?, createdAt, context? }
TTL:     7 days (configurable)

Reverse: discord-bot:reverse:{message_id} → correlation_id
```

## Development

```bash
bun install              # Install dependencies
bun run build            # Compile TypeScript
bun run lint             # Run linter
bun run lint:fix         # Fix lint issues
bun test                 # Run tests
bun run test:coverage    # Run tests with coverage
bun run start            # Start service
```

## Testing with RabbitMQ

To test sending a Discord message, publish to the `discord` exchange with routing key `post.send`:

**Simple text message:**

```json
{
  "id": "test-123",
  "channel_id": "YOUR_CHANNEL_ID",
  "content": "Hello from RabbitMQ!"
}
```

**Message with embed:**

```json
{
  "id": "test-456",
  "channel_id": "YOUR_CHANNEL_ID",
  "embed": {
    "title": "Test Notification",
    "description": "This message was sent via RabbitMQ",
    "color": 5814783
  }
}
```

**Message with button:**

```json
{
  "id": "test-789",
  "channel_id": "YOUR_CHANNEL_ID",
  "content": "Click the button below",
  "components": [{
    "type": 1,
    "components": [{
      "type": 2,
      "style": 1,
      "label": "Click Me",
      "custom_id": "test_button"
    }]
  }]
}
```

Replace `YOUR_CHANNEL_ID` with an actual Discord channel ID (right-click channel in Discord with Developer Mode enabled, then "Copy ID").
